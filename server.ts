import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const BOOTSTRAPPED_ADMIN_EMAIL = 'samsondadi3@gmail.com';
const PHONE_REGEX = /^\+?[0-9]{7,15}$/;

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

interface VerifiedCaller {
  uid: string;
  email: string;
  isAuthorizedStaff: boolean;
}

async function verifyStaffCaller(authHeader?: string): Promise<VerifiedCaller | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || !firebaseConfig.apiKey || !firebaseConfig.projectId) return null;

  // Verify the Firebase ID token using Google Identity Toolkit public endpoint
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

function normalizeEthiopiaPhone(raw: string): string | null {
  const cleaned = raw.replace(/[^\d+]/g, '').trim();
  if (!PHONE_REGEX.test(cleaned)) return null;
  return cleaned;
}

async function sendSingleSms(
  cfg: ReturnType<typeof getSmsGatewayConfig>,
  to: string,
  message: string
): Promise<{ ok: boolean; error?: string }> {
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
      return { ok: false, error: `Gateway HTTP ${response.status}` };
    }
    const body = (await response.json().catch(() => ({}))) as { acknowledge?: string };
    if (body.acknowledge && body.acknowledge.toLowerCase() === 'error') {
      return { ok: false, error: 'Gateway rejected message' };
    }
    return { ok: true };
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
      return { ok: false, error: `Gateway HTTP ${response.status}` };
    }
    const body = (await response.json().catch(() => ({}))) as { error?: boolean };
    if (body.error === true) {
      return { ok: false, error: 'Gateway rejected message' };
    }
    return { ok: true };
  }

  return { ok: false, error: 'No SMS gateway provider configured' };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/sms/status', (_req, res) => {
    const cfg = getSmsGatewayConfig();
    res.json({
      configured: cfg.configured,
      provider: cfg.provider,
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

      const rawRecipients = Array.isArray(req.body?.recipients) ? req.body.recipients : [];
      const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

      if (!rawMessage || rawMessage.length > 1500) {
        res.status(400).json({ error: 'Message must be between 1 and 1500 characters.' });
        return;
      }

      const uniquePhones: string[] = [];
      const seen = new Set<string>();
      for (const item of rawRecipients) {
        if (typeof item !== 'string') continue;
        const phone = normalizeEthiopiaPhone(item);
        if (phone && !seen.has(phone)) {
          seen.add(phone);
          uniquePhones.push(phone);
        }
        if (uniquePhones.length >= 100) break;
      }

      if (uniquePhones.length === 0) {
        res.status(400).json({ error: 'Provide at least one valid recipient phone number.' });
        return;
      }

      let sent = 0;
      let failed = 0;
      for (const phone of uniquePhones) {
        const result = await sendSingleSms(cfg, phone, rawMessage);
        if (result.ok) sent += 1;
        else failed += 1;
      }

      res.json({
        provider: cfg.provider,
        total: uniquePhones.length,
        sent,
        failed,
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
