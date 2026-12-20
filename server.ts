import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const BOOTSTRAPPED_ADMIN_EMAIL = 'samsondadi3@gmail.com';

// Server-side SMS rate limits & cooldowns (configurable via env, zero hardcoded secrets)
const SMS_BURST_REQUESTS_PER_MIN = Math.max(1, Number(process.env.SMS_BURST_PER_MIN) || 5);
const SMS_BURST_MESSAGES_PER_10MIN = Math.max(1, Number(process.env.SMS_BURST_MSGS_10MIN) || 30);
const SMS_DAILY_QUOTA_PER_USER = Math.max(1, Number(process.env.SMS_DAILY_QUOTA_PER_USER) || 200);
const SMS_RECIPIENT_COOLDOWN_MS = Math.max(10_000, Number(process.env.SMS_RECIPIENT_COOLDOWN_MS) || 120_000);
const SMS_DEDUP_WINDOW_MS = Math.max(30_000, Number(process.env.SMS_DEDUP_WINDOW_MS) || 600_000);
const SMS_MAX_RECIPIENTS_PER_BATCH = 100;
const SMS_MAX_AUDIT_LOGS = 100;

type SmsProvider = 'afromessage' | 'geezesms';

interface FirebaseConfigFile {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseConfigFile {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    return JSON.parse(raw) as FirebaseConfigFile;
  } catch {
    return {};
  }
}

const firebaseConfig = loadFirebaseConfig();

function getSmsGatewayConfig() {
  const rawProvider = (process.env.SMS_GATEWAY_PROVIDER || '').trim().toLowerCase();
  const afroKey = (process.env.AFROMESSAGE_API_KEY || '').trim();
  const afroSender = (process.env.AFROMESSAGE_SENDER_ID || '').trim();
  const afroIdentifier = (process.env.AFROMESSAGE_IDENTIFIER_ID || '').trim();
  const geezToken = (process.env.GEEZESMS_TOKEN || '').trim();
  const geezShortcode = (process.env.GEEZESMS_SHORTCODE_ID || '').trim();

  let provider: SmsProvider | null = null;
  if (rawProvider === 'afromessage' && afroKey) provider = 'afromessage';
  else if (rawProvider === 'geezesms' && geezToken) provider = 'geezesms';
  else if (!rawProvider && afroKey) provider = 'afromessage';
  else if (!rawProvider && geezToken) provider = 'geezesms';

  return {
    configured: Boolean(provider),
    provider,
    afroKey,
    afroSender,
    afroIdentifier,
    geezToken,
    geezShortcode,
  };
}

// ---------------------------------------------------------------------------
// In-memory rate-limit, cooldown, deduplication & audit log stores
// ---------------------------------------------------------------------------
interface UserSmsUsage {
  requestTimestamps: number[];
  messageTimestamps: number[];
  dayKey: string;
  dailyCount: number;
}

interface SmsAuditEntry {
  timestamp: string;
  actorUid: string;
  provider: SmsProvider;
  recipientMasked: string;
  status: 'sent' | 'failed' | 'skipped_cooldown' | 'skipped_duplicate' | 'rate_limited';
  providerMessageId: string | null;
  errorCode: string | null;
}

const userUsageMap = new Map<string, UserSmsUsage>();
const recipientCooldownMap = new Map<string, number>();
const dedupMap = new Map<string, number>();
const smsAuditLogs: SmsAuditEntry[] = [];

function getDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function getOrCreateUserUsage(uid: string, nowMs: number): UserSmsUsage {
  const dayKey = getDayKey(nowMs);
  let usage = userUsageMap.get(uid);
  if (!usage) {
    usage = { requestTimestamps: [], messageTimestamps: [], dayKey, dailyCount: 0 };
    userUsageMap.set(uid, usage);
  }
  if (usage.dayKey !== dayKey) {
    usage.dayKey = dayKey;
    usage.dailyCount = 0;
  }
  usage.requestTimestamps = usage.requestTimestamps.filter((t) => nowMs - t < 60_000);
  usage.messageTimestamps = usage.messageTimestamps.filter((t) => nowMs - t < 600_000);
  return usage;
}

function pruneTransientMaps(nowMs: number): void {
  if (recipientCooldownMap.size > 5000) {
    for (const [k, ts] of recipientCooldownMap.entries()) {
      if (nowMs - ts > SMS_RECIPIENT_COOLDOWN_MS) recipientCooldownMap.delete(k);
    }
  }
  if (dedupMap.size > 5000) {
    for (const [k, ts] of dedupMap.entries()) {
      if (nowMs - ts > SMS_DEDUP_WINDOW_MS) dedupMap.delete(k);
    }
  }
}

function maskPhone(e164: string): string {
  if (e164.length < 8) return '***';
  return `${e164.slice(0, 5)}****${e164.slice(-3)}`;
}

function recordAudit(entry: SmsAuditEntry): void {
  smsAuditLogs.unshift(entry);
  if (smsAuditLogs.length > SMS_MAX_AUDIT_LOGS) {
    smsAuditLogs.length = SMS_MAX_AUDIT_LOGS;
  }
  // Structured log intentionally excludes API keys, tokens, and full message content
  console.log(
    JSON.stringify({
      event: 'sms_dispatch',
      timestamp: entry.timestamp,
      actorUid: entry.actorUid,
      provider: entry.provider,
      recipientMasked: entry.recipientMasked,
      status: entry.status,
      providerMessageId: entry.providerMessageId,
      errorCode: entry.errorCode,
    })
  );
}

// ---------------------------------------------------------------------------
// Strict Ethiopian Mobile Phone Normalization (+2519XXXXXXXX / +2517XXXXXXXX)
// ---------------------------------------------------------------------------
function normalizeEthiopiaPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, '').trim();
  let subscriber = '';

  if (/^\+251[79]\d{8}$/.test(digits)) {
    return digits;
  }
  if (/^251[79]\d{8}$/.test(digits)) {
    return `+${digits}`;
  }
  if (/^0[79]\d{8}$/.test(digits)) {
    subscriber = digits.slice(1);
    return `+251${subscriber}`;
  }
  if (/^[79]\d{8}$/.test(digits)) {
    return `+251${digits}`;
  }
  return null;
}

function messageDigest(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);
}

interface VerifiedCaller {
  uid: string;
  email: string;
  isAuthorizedStaff: boolean;
}

async function verifyStaffCaller(authHeader?: string): Promise<VerifiedCaller | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || !firebaseConfig.apiKey || !firebaseConfig.projectId) return null;

  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!lookupRes.ok) return null;
  const lookupData = (await lookupRes.json()) as {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  };
  const account = lookupData.users?.[0];
  if (!account?.localId || !account?.email) return null;

  const emailLower = account.email.toLowerCase();
  if (emailLower === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return { uid: account.localId, email: emailLower, isAuthorizedStaff: true };
  }

  // Enforce role-based access check via Firestore REST using the caller's own ID token
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const userDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/users/${encodeURIComponent(account.localId)}`;
  const profileRes = await fetch(userDocUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!profileRes.ok) {
    return { uid: account.localId, email: emailLower, isAuthorizedStaff: false };
  }
  const profileData = (await profileRes.json()) as {
    fields?: {
      role?: { stringValue?: string };
      status?: { stringValue?: string };
    };
  };
  const role = profileData.fields?.role?.stringValue || '';
  const status = profileData.fields?.status?.stringValue || '';
  const isAuthorizedStaff = status === 'active' && (role === 'admin' || role === 'teacher');

  return { uid: account.localId, email: emailLower, isAuthorizedStaff };
}

interface SingleSendResult {
  ok: boolean;
  providerMessageId: string | null;
  errorCode: string | null;
}

async function sendSingleSms(
  cfg: ReturnType<typeof getSmsGatewayConfig>,
  to: string,
  message: string
): Promise<SingleSendResult> {
  if (cfg.provider === 'afromessage') {
    const payload: Record<string, string> = { to, message };
    if (cfg.afroSender) payload.sender = cfg.afroSender;
    if (cfg.afroIdentifier) payload.from = cfg.afroIdentifier;

    const response = await fetch('https://api.afromessage.com/api/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.afroKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      return { ok: false, providerMessageId: null, errorCode: `HTTP_${response.status}` };
    }
    const body = (await response.json().catch(() => ({}))) as {
      acknowledge?: string;
      response?: { message_id?: string };
      message_id?: string;
      messageId?: string;
    };
    if (body.acknowledge && body.acknowledge.toLowerCase() === 'error') {
      return { ok: false, providerMessageId: null, errorCode: 'PROVIDER_REJECTED' };
    }
    const msgId = body.response?.message_id || body.message_id || body.messageId || null;
    return {
      ok: true,
      providerMessageId: msgId ? String(msgId).slice(0, 120) : null,
      errorCode: null,
    };
  }

  if (cfg.provider === 'geezesms') {
    const form = new URLSearchParams();
    form.set('token', cfg.geezToken);
    form.set('phone', to);
    form.set('msg', message);
    if (cfg.geezShortcode) form.set('shortcode_id', cfg.geezShortcode);

    const response = await fetch('https://api.geezsms.com/api/v1/sms/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    if (!response.ok) {
      return { ok: false, providerMessageId: null, errorCode: `HTTP_${response.status}` };
    }
    const body = (await response.json().catch(() => ({}))) as {
      error?: boolean;
      data?: { api_log_id?: string | number; message_id?: string };
      api_log_id?: string | number;
      message_id?: string;
    };
    if (body.error === true) {
      return { ok: false, providerMessageId: null, errorCode: 'PROVIDER_REJECTED' };
    }
    const msgId =
      body.data?.api_log_id || body.data?.message_id || body.api_log_id || body.message_id || null;
    return {
      ok: true,
      providerMessageId: msgId ? String(msgId).slice(0, 120) : null,
      errorCode: null,
    };
  }

  return { ok: false, providerMessageId: null, errorCode: 'NOT_CONFIGURED' };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/sms/status', (_req, res) => {
    const cfg = getSmsGatewayConfig();
    res.json({
      configured: cfg.configured,
      provider: cfg.provider,
      limits: {
        burstRequestsPerMin: SMS_BURST_REQUESTS_PER_MIN,
        burstMessagesPer10Min: SMS_BURST_MESSAGES_PER_10MIN,
        dailyQuotaPerUser: SMS_DAILY_QUOTA_PER_USER,
        recipientCooldownSec: Math.round(SMS_RECIPIENT_COOLDOWN_MS / 1000),
      },
    });
  });

  app.get('/api/sms/logs', async (req, res) => {
    const caller = await verifyStaffCaller(req.headers.authorization);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!caller.isAuthorizedStaff) {
      res.status(403).json({ error: 'Only active Admin or Teacher accounts can view SMS logs.' });
      return;
    }
    const usage = getOrCreateUserUsage(caller.uid, Date.now());
    res.json({
      dailyUsed: usage.dailyCount,
      dailyQuota: SMS_DAILY_QUOTA_PER_USER,
      dailyRemaining: Math.max(0, SMS_DAILY_QUOTA_PER_USER - usage.dailyCount),
      logs: smsAuditLogs.slice(0, 50),
    });
  });

  app.post('/api/sms/send', async (req, res) => {
    try {
      const caller = await verifyStaffCaller(req.headers.authorization);
      if (!caller) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      if (!caller.isAuthorizedStaff) {
        res.status(403).json({ error: 'Only active Admin or Teacher accounts can dispatch SMS.' });
        return;
      }

      const cfg = getSmsGatewayConfig();
      if (!cfg.configured || !cfg.provider) {
        res.status(503).json({
          error:
            'SMS gateway credentials are not configured on the server yet. Set AFROMESSAGE_API_KEY or GEEZESMS_TOKEN in Secrets.',
        });
        return;
      }

      const nowMs = Date.now();
      pruneTransientMaps(nowMs);
      const usage = getOrCreateUserUsage(caller.uid, nowMs);

      // Burst request limit check
      if (usage.requestTimestamps.length >= SMS_BURST_REQUESTS_PER_MIN) {
        const oldest = usage.requestTimestamps[0] || nowMs;
        const retryAfter = Math.max(1, Math.ceil((60_000 - (nowMs - oldest)) / 1000));
        res.setHeader('Retry-After', String(retryAfter));
        recordAudit({
          timestamp: new Date(nowMs).toISOString(),
          actorUid: caller.uid,
          provider: cfg.provider,
          recipientMasked: 'batch',
          status: 'rate_limited',
          providerMessageId: null,
          errorCode: 'BURST_REQUEST_LIMIT',
        });
        res.status(429).json({
          error: `Rate limit reached (${SMS_BURST_REQUESTS_PER_MIN} requests/min). Retry in ${retryAfter}s.`,
        });
        return;
      }

      // Daily quota check
      const dailyRemaining = SMS_DAILY_QUOTA_PER_USER - usage.dailyCount;
      if (dailyRemaining <= 0) {
        res.status(429).json({
          error: `Daily SMS quota reached (${SMS_DAILY_QUOTA_PER_USER} messages/day). Try again tomorrow.`,
        });
        return;
      }

      const rawRecipients = Array.isArray(req.body?.recipients) ? req.body.recipients : [];
      const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

      if (!rawMessage || rawMessage.length > 1500) {
        res.status(400).json({ error: 'Message must be between 1 and 1500 characters.' });
        return;
      }

      const uniquePhones: string[] = [];
      const seen = new Set<string>();
      let skippedInvalid = 0;

      for (const item of rawRecipients) {
        if (typeof item !== 'string') {
          skippedInvalid += 1;
          continue;
        }
        const phone = normalizeEthiopiaPhone(item);
        if (!phone) {
          skippedInvalid += 1;
          continue;
        }
        if (!seen.has(phone)) {
          seen.add(phone);
          uniquePhones.push(phone);
        }
        if (uniquePhones.length >= SMS_MAX_RECIPIENTS_PER_BATCH) break;
      }

      if (uniquePhones.length === 0) {
        res.status(400).json({
          error:
            'Provide at least one valid Ethiopian mobile number (+2519XXXXXXXX or +2517XXXXXXXX).',
          skippedInvalid,
        });
        return;
      }

      // Sliding 10-minute message burst limit check
      const burstRemaining = SMS_BURST_MESSAGES_PER_10MIN - usage.messageTimestamps.length;
      if (burstRemaining <= 0) {
        res.setHeader('Retry-After', '60');
        res.status(429).json({
          error: `Burst message limit reached (${SMS_BURST_MESSAGES_PER_10MIN} SMS / 10 min). Please wait briefly.`,
        });
        return;
      }

      // Record request attempt against burst counter
      usage.requestTimestamps.push(nowMs);

      const maxSendThisCall = Math.min(dailyRemaining, burstRemaining);
      const digest = messageDigest(rawMessage);
      let sent = 0;
      let failed = 0;
      let skippedCooldown = 0;
      let skippedDuplicate = 0;
      let skippedQuota = 0;
      const results: Array<{
        recipientMasked: string;
        status: SmsAuditEntry['status'];
        providerMessageId: string | null;
      }> = [];

      for (const phone of uniquePhones) {
        const dedupKey = `${phone}:${digest}`;
        const lastSameMs = dedupMap.get(dedupKey);
        if (lastSameMs && nowMs - lastSameMs < SMS_DEDUP_WINDOW_MS) {
          skippedDuplicate += 1;
          recordAudit({
            timestamp: new Date().toISOString(),
            actorUid: caller.uid,
            provider: cfg.provider,
            recipientMasked: maskPhone(phone),
            status: 'skipped_duplicate',
            providerMessageId: null,
            errorCode: null,
          });
          continue;
        }

        const lastAnyMs = recipientCooldownMap.get(phone);
        if (lastAnyMs && nowMs - lastAnyMs < SMS_RECIPIENT_COOLDOWN_MS) {
          skippedCooldown += 1;
          recordAudit({
            timestamp: new Date().toISOString(),
            actorUid: caller.uid,
            provider: cfg.provider,
            recipientMasked: maskPhone(phone),
            status: 'skipped_cooldown',
            providerMessageId: null,
            errorCode: null,
          });
          continue;
        }

        if (sent + failed >= maxSendThisCall) {
          skippedQuota += 1;
          continue;
        }

        const result = await sendSingleSms(cfg, phone, rawMessage);
        const ts = Date.now();
        if (result.ok) {
          sent += 1;
          usage.dailyCount += 1;
          usage.messageTimestamps.push(ts);
          recipientCooldownMap.set(phone, ts);
          dedupMap.set(dedupKey, ts);
          recordAudit({
            timestamp: new Date(ts).toISOString(),
            actorUid: caller.uid,
            provider: cfg.provider,
            recipientMasked: maskPhone(phone),
            status: 'sent',
            providerMessageId: result.providerMessageId,
            errorCode: null,
          });
          results.push({
            recipientMasked: maskPhone(phone),
            status: 'sent',
            providerMessageId: result.providerMessageId,
          });
        } else {
          failed += 1;
          recordAudit({
            timestamp: new Date(ts).toISOString(),
            actorUid: caller.uid,
            provider: cfg.provider,
            recipientMasked: maskPhone(phone),
            status: 'failed',
            providerMessageId: null,
            errorCode: result.errorCode,
          });
          results.push({
            recipientMasked: maskPhone(phone),
            status: 'failed',
            providerMessageId: null,
          });
        }
      }

      res.json({
        provider: cfg.provider,
        actorUid: caller.uid,
        total: uniquePhones.length,
        sent,
        failed,
        skippedInvalid,
        skippedCooldown,
        skippedDuplicate,
        skippedQuota,
        dailyRemaining: Math.max(0, SMS_DAILY_QUOTA_PER_USER - usage.dailyCount),
        results,
      });
    } catch {
      res.status(500).json({ error: 'Failed to process SMS dispatch request.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Gefersa Academy server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
