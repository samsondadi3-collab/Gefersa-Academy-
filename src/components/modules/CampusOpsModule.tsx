import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Bus,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  Database,
  Download,
  Eye,
  EyeOff,
  GraduationCap,
  MessageSquare,
  Pencil,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatEthiopianDate } from '../../lib/ethiopianCalendar';
import { compressImageToDataUrl, isSafeImageDataUrl } from '../../lib/imageUtils';
import { maskEmail, maskPhone, maskText } from '../../lib/privacyUtils';
import { loadStarterSchoolData, syncPrimaryClassesAndMaterials } from '../../lib/seedData';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { ROLE_LABELS, UI_COPY } from '../../i18n/translations';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_GRADING_SCALE,
  parseGradingScale,
  VALIDATION_LIMITS,
  type GradeBand,
  type LeavePeriod,
  type NavSection,
  type SchoolEvent,
  type TransportRoute,
} from '../../types/school';
import { SchoolBackupPanel } from './SchoolBackupPanel';
import { ParentMeetingsPanel } from './ParentMeetingsPanel';
import { StaffLeavePanel } from './StaffLeavePanel';

export function EventsModule({ globalSearch }: { globalSearch: string }) {
  const { user, effectiveRole, language } = useAuth();
  const { events } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';

  const [modalOpen, setModalOpen] = useState(false);
  const [eventsTab, setEventsTab] = useState<'events' | 'ptm'>('events');
  const [editing, setEditing] = useState<SchoolEvent | null>(null);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    startTime: '09:00',
    endTime: '12:00',
    color: '#0D9488',
    imageDataUrl: '',
  });

  const handleEventPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    setPhotoBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 960, 320000);
      setForm((prev) => ({ ...prev, imageDataUrl: dataUrl }));
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to upload photo.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const filteredEvents = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return events;
    return events.filter(
      (ev) =>
        ev.title.toLowerCase().includes(q) ||
        (ev.description || '').toLowerCase().includes(q)
    );
  }, [events, globalSearch]);

  const openAdd = () => {
    setEditing(null);
    setPhotoError(null);
    const today = new Date().toISOString().slice(0, 10);
    setForm({
      title: '',
      description: '',
      startDate: today,
      endDate: today,
      startTime: '09:00',
      endTime: '12:00',
      color: '#0D9488',
      imageDataUrl: '',
    });
    setModalOpen(true);
  };

  const openEdit = (ev: SchoolEvent) => {
    setEditing(ev);
    setPhotoError(null);
    setForm({
      title: ev.title,
      description: ev.description || '',
      startDate: ev.startDate,
      endDate: ev.endDate || ev.startDate,
      startTime: ev.startTime || '',
      endTime: ev.endTime || '',
      color: ev.color || '#0D9488',
      imageDataUrl: ev.imageDataUrl || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const payload = {
      title: form.title.trim().slice(0, VALIDATION_LIMITS.eventTitleMax),
      description: form.description.trim().slice(0, VALIDATION_LIMITS.eventDescMax),
      startDate: form.startDate,
      endDate: form.endDate || form.startDate,
      startTime: form.startTime.trim().slice(0, 20),
      endTime: form.endTime.trim().slice(0, 20),
      color: form.color.trim().slice(0, 30),
      imageDataUrl: form.imageDataUrl || '',
    };
    setSaving(true);
    try {
      if (editing) {
        await updateDoc(doc(db, 'events', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'events', generateDocId('evt')), {
          ...payload,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(
        err,
        editing ? OperationType.UPDATE : OperationType.CREATE,
        editing ? `events/${editing.id}` : 'events'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'events', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `events/${id}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#dce4e0] rounded-xl p-2 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setEventsTab('events')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            eventsTab === 'events' ? 'bg-[#0b3936] text-white' : 'text-slate-700 hover:bg-[#f4f9f6]'
          }`}
        >
          {language === 'om' ? 'Qophiiwwan Mana Barumsaa' : 'School Events'}
        </button>
        <button
          type="button"
          onClick={() => setEventsTab('ptm')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            eventsTab === 'ptm' ? 'bg-[#0b3936] text-white' : 'text-slate-700 hover:bg-[#f4f9f6]'
          }`}
        >
          {language === 'om' ? 'Beellama Maatii & Barsiisaa' : 'Parent–Teacher Meetings'}
        </button>
      </div>

      {eventsTab === 'ptm' ? (
        <ParentMeetingsPanel />
      ) : (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
            <div className="text-sm text-slate-600 tabular-nums">{filteredEvents.length} school events</div>
            {canEdit && (
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-lg hover:bg-teal-700"
              >
                <Plus className="w-4 h-4" />
                Add Event
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredEvents.length === 0 ? (
          <div className="col-span-full bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            No events scheduled yet.
          </div>
        ) : (
          filteredEvents.map((ev) => (
            <div key={ev.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between">
              <div>
                {isSafeImageDataUrl(ev.imageDataUrl) && (
                  <img
                    src={ev.imageDataUrl}
                    alt={ev.title}
                    className="w-full h-40 object-cover border-b border-slate-100"
                  />
                )}
                <div className="p-5">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 tabular-nums">
                        <Calendar className="w-3.5 h-3.5" />
                        {ev.startDate}
                        {ev.endDate && ev.endDate !== ev.startDate ? ` → ${ev.endDate}` : ''}
                      </span>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        {formatEthiopianDate(ev.startDate, language, false)}
                      </div>
                    </div>
                    {ev.startTime && (
                      <span className="text-xs text-slate-400 tabular-nums">
                        {ev.startTime}{ev.endTime ? `–${ev.endTime}` : ''}
                      </span>
                    )}
                  </div>
                  <h4 className="text-base font-bold text-slate-900 font-heading">{ev.title}</h4>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    {ev.description || 'No description provided.'}
                  </p>
                </div>
              </div>

              {canEdit && (
                <div className="flex justify-end gap-1 px-5 pb-4 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => openEdit(ev)}
                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(ev.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))
        )}
          </div>
        </>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 font-heading">
                {editing ? 'Edit Event' : 'Add School Event'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Event Title *</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">End Date</label>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Start Time</label>
                  <input
                    type="time"
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">End Time</label>
                  <input
                    type="time"
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Event Photo / Banner (Optional)
                </label>
                {photoError && (
                  <p className="text-xs text-rose-600 mb-1.5">{photoError}</p>
                )}
                {isSafeImageDataUrl(form.imageDataUrl) ? (
                  <div className="relative rounded-xl overflow-hidden border border-slate-200 mb-2">
                    <img
                      src={form.imageDataUrl}
                      alt="Event banner preview"
                      className="w-full h-36 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, imageDataUrl: '' }))}
                      className="absolute top-2 right-2 px-2 py-1 bg-slate-900/75 text-white text-xs rounded-lg"
                    >
                      Remove Photo
                    </button>
                  </div>
                ) : (
                  <label className="inline-flex items-center gap-2 px-3 py-2 bg-[#f6f8f7] border border-dashed border-[#dce4e0] rounded-lg text-xs font-medium text-[#0f2422] cursor-pointer hover:bg-white">
                    <Camera className="w-4 h-4 text-[#0d7c66]" />
                    <span>{photoBusy ? 'Processing image...' : 'Upload Event Photo'}</span>
                    <input type="file" accept="image/*" onChange={handleEventPhotoUpload} className="hidden" />
                  </label>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700"
                >
                  {saving ? 'Saving...' : editing ? 'Update Event' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function sanitizeSmsPhone(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/[^\d+]/g, '').trim();
}

function getSmsMetrics(text: string) {
  // Standard GSM-7 basic character set check (Ethiopic / smart quotes / emojis trigger Unicode UCS-2)
  const isGsm = /^[\n\r\x20-\x7E£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¤ÄÖÑÜ§¿äöñüà]*$/.test(text);
  const length = text.length;
  const singleLimit = isGsm ? 160 : 70;
  const multiLimit = isGsm ? 153 : 67;
  const segments = length === 0 ? 0 : length <= singleLimit ? 1 : Math.ceil(length / multiLimit);
  return { isGsm, length, singleLimit, multiLimit, segments };
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export function NotifyModule({ globalSearch }: { globalSearch: string }) {
  const { user, userProfile, effectiveRole, language, settings } = useAuth();
  const { notifications, classes, students, payments } = useSchoolData();
  const canSend = effectiveRole === 'admin' || effectiveRole === 'teacher';
  const schoolName = settings?.schoolName || 'Gefersa Academy';

  const [activeTab, setActiveTab] = useState<'notices' | 'sms'>('notices');
  const [audienceFilter, setAudienceFilter] = useState<'all_audiences' | 'all' | 'teacher' | 'student' | 'parent' | 'class'>('all_audiences');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    subject: '',
    message: '',
    receiverType: 'all' as 'all' | 'teacher' | 'student' | 'parent' | 'class',
    classId: '',
    type: 'notice' as 'notice' | 'email' | 'sms',
  });

  // Parent SMS Console state
  const [smsAudience, setSmsAudience] = useState<'all_parents' | 'class' | 'unpaid_fees' | 'single'>('all_parents');
  const [smsClassId, setSmsClassId] = useState('');
  const [smsStudentId, setSmsStudentId] = useState('');
  const [smsSubject, setSmsSubject] = useState('');
  const [smsBody, setSmsBody] = useState('');
  const [smsSaving, setSmsSaving] = useState(false);
  const [smsFeedback, setSmsFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showRecipients, setShowRecipients] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'numbers' | 'message' | null>(null);
  const [gatewayStatus, setGatewayStatus] = useState<{
    checked: boolean;
    configured: boolean;
    provider: string | null;
  }>({ checked: false, configured: false, provider: null });
  const [gatewaySending, setGatewaySending] = useState(false);

  useEffect(() => {
    if (!canSend || activeTab !== 'sms') return;
    let active = true;
    fetch('/api/sms/status')
      .then((res) => (res.ok ? res.json() : { configured: false, provider: null }))
      .then((data: { configured?: boolean; provider?: string | null }) => {
        if (active) {
          setGatewayStatus({
            checked: true,
            configured: Boolean(data.configured),
            provider: data.provider || null,
          });
        }
      })
      .catch(() => {
        if (active) {
          setGatewayStatus({ checked: true, configured: false, provider: null });
        }
      });
    return () => {
      active = false;
    };
  }, [canSend, activeTab]);

  const handleSendDirectGateway = async () => {
    if (!user) return;
    if (smsRecipients.length === 0 || !smsBody.trim()) {
      setSmsFeedback({
        type: 'err',
        text:
          language === 'om'
            ? 'Jalqaba lakkoofsa bilbilaa maatii fi ergaa SMS guutaa.'
            : 'Select recipients with phone numbers and enter a message first.',
      });
      return;
    }
    setGatewaySending(true);
    setSmsFeedback(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/sms/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          recipients: smsRecipients.map((r) => r.phone),
          message: smsBody.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        sent?: number;
        failed?: number;
        skippedInvalid?: number;
        skippedCooldown?: number;
        skippedDuplicate?: number;
        skippedQuota?: number;
        dailyRemaining?: number;
        provider?: string;
      };
      if (!res.ok) {
        setSmsFeedback({
          type: 'err',
          text:
            data.error ||
            (language === 'om'
              ? 'SMS kallattiin erguun hin danda’amne.'
              : 'Direct SMS dispatch failed.'),
        });
        return;
      }
      const skipCount =
        (data.skippedInvalid ?? 0) +
        (data.skippedCooldown ?? 0) +
        (data.skippedDuplicate ?? 0) +
        (data.skippedQuota ?? 0);
      const skipNoteOm = skipCount > 0 ? `, irra darbame ${skipCount}` : '';
      const skipNoteEn = skipCount > 0 ? `, ${skipCount} skipped (cooldown/dedup/invalid)` : '';
      const quotaNote =
        typeof data.dailyRemaining === 'number'
          ? language === 'om'
            ? ` · Kootaa guyyaa hafe: ${data.dailyRemaining}`
            : ` · Daily remaining: ${data.dailyRemaining}`
          : '';
      setSmsFeedback({
        type: 'ok',
        text:
          language === 'om'
            ? `Karaa ${data.provider || 'SMS Gateway'}: ergame ${data.sent ?? 0}, kufe ${data.failed ?? 0}${skipNoteOm}${quotaNote}.`
            : `Sent via ${data.provider || 'SMS Gateway'}: ${data.sent ?? 0} delivered, ${data.failed ?? 0} failed${skipNoteEn}${quotaNote}.`,
      });
      // Save dispatch log to Firestore notifications
      await setDoc(doc(db, 'notifications', generateDocId('sms')), {
        subject: (smsSubject.trim() || 'Direct Gateway SMS').slice(0, VALIDATION_LIMITS.notifySubjectMax),
        message: smsBody.trim().slice(0, VALIDATION_LIMITS.notifyMessageMax),
        receiverType: smsAudience === 'class' ? 'class' : 'parent',
        classId: smsAudience === 'class' ? smsClassId : '',
        type: 'sms',
        senderName: (userProfile?.displayName || schoolName).slice(0, 120),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
    } catch {
      setSmsFeedback({
        type: 'err',
        text:
          language === 'om'
            ? 'Tajaajila SMS Gateway waliin wal-qunnamuun hin danda’amne.'
            : 'Unable to reach SMS gateway server.',
      });
    } finally {
      setGatewaySending(false);
    }
  };

  const filteredNotices = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return notifications.filter((n) => {
      if (effectiveRole === 'admin' && audienceFilter !== 'all_audiences' && n.receiverType !== audienceFilter) {
        return false;
      }
      if (!q) return true;
      return (
        n.subject.toLowerCase().includes(q) ||
        n.message.toLowerCase().includes(q)
      );
    });
  }, [notifications, effectiveRole, audienceFilter, globalSearch]);

  const smsHistory = useMemo(
    () => notifications.filter((n) => n.type === 'sms'),
    [notifications]
  );

  const unpaidStudentIds = useMemo(() => {
    const ids = new Set<string>();
    for (const p of payments) {
      if (p.status !== 'paid' && p.studentId) {
        ids.add(p.studentId);
      }
    }
    return ids;
  }, [payments]);

  const smsRecipients = useMemo(() => {
    const matched = students.filter((s) => {
      if (smsAudience === 'class') return Boolean(smsClassId) && s.classId === smsClassId;
      if (smsAudience === 'unpaid_fees') return unpaidStudentIds.has(s.id);
      if (smsAudience === 'single') return Boolean(smsStudentId) && s.id === smsStudentId;
      return true;
    });

    const seenPhones = new Set<string>();
    const list: Array<{
      studentId: string;
      studentName: string;
      admNo: string;
      className: string;
      parentName: string;
      phone: string;
    }> = [];

    for (const s of matched) {
      const phone = sanitizeSmsPhone(s.parentPhone || s.phone);
      if (!phone || seenPhones.has(phone)) continue;
      seenPhones.add(phone);
      const clsName = classes.find((c) => c.id === s.classId)?.name || s.className || s.classId || '';
      list.push({
        studentId: s.id,
        studentName: s.fullName || s.id,
        admNo: s.rollNo || '',
        className: clsName,
        parentName: s.parentName || (language === 'om' ? 'Maatii Barataa' : 'Parent/Guardian'),
        phone,
      });
    }
    return list;
  }, [students, classes, smsAudience, smsClassId, smsStudentId, unpaidStudentIds, language]);

  const smsTemplates = useMemo(
    () => [
      {
        id: 'exam',
        label: language === 'om' ? 'Yaadachiisa Qormaataa' : 'Exam Reminder',
        subject: language === 'om' ? 'Yaadachiisa Qormaataa' : 'Exam Schedule Reminder',
        body:
          language === 'om'
            ? `Maatii kabajamoo, qormaatni itti aanu ${schoolName} keessatti dhiyootti jalqaba. Maaloo barataa keessan qopheessaa, yeroon akka dhufan godhaa. Galatoomaa.`
            : `Dear Parent, upcoming exams at ${schoolName} begin soon. Please ensure your child revises and arrives on time. Thank you.`,
      },
      {
        id: 'meeting',
        label: language === 'om' ? 'Walgahii Maatii' : 'Parent Meeting',
        subject: language === 'om' ? 'Waamicha Walgahii Maatii' : 'Parent-Teacher Meeting',
        body:
          language === 'om'
            ? `Maatii kabajamoo, walgahiin maatii fi barsiisotaa ${schoolName} keessatti geggeeffama. Argamuun keessan barnoota barataa keessaniif murteessaadha. Galatoomaa.`
            : `Dear Parent, you are invited to a Parent-Teacher meeting at ${schoolName}. Your attendance is important for your child's progress. Thank you.`,
      },
      {
        id: 'fee',
        label: language === 'om' ? 'Yaadachiisa Kaffaltii' : 'Fee Reminder',
        subject: language === 'om' ? 'Yaadachiisa Kaffaltii Mana Barumsaa' : 'School Fee Reminder',
        body:
          language === 'om'
            ? `Maatii kabajamoo, kaffaltiin mana barumsaa ji'aa kan ${schoolName} hin xumuramne akka jiru isin yaadachiisna. Maaloo karaa baankii keenyaa kaffaltanii nagahee upload godhaa.`
            : `Dear Parent, this is a polite reminder from ${schoolName} regarding pending school fees. Please settle via our bank accounts and upload the receipt slip.`,
      },
      {
        id: 'absence',
        label: language === 'om' ? 'Hordoffii Hafuu' : 'Absence Alert',
        subject: language === 'om' ? 'Beeksisa Hafuu Barataa' : 'Student Absence Notice',
        body:
          language === 'om'
            ? `Maatii kabajamoo, barataan keessan har'a ${schoolName} irraa hafaniiru. Nagaa isaanii nuuf mirkaneessaa ykn waajjira mana barumsaa nu qunnamaa.`
            : `Dear Parent, your child was recorded absent today at ${schoolName}. Please confirm their wellbeing or contact the school office.`,
      },
      {
        id: 'result',
        label: language === 'om' ? 'Qabxii & Sertifikettii' : 'Results & Certificate',
        subject: language === 'om' ? 'Qabxii fi Sertifiketti Qophaa’eera' : 'Results & Certificate Ready',
        body:
          language === 'om'
            ? `Baga gammaddan! Qabxiin (Ida'ama, Aveerejjii, Sadarkaa) fi sertifikettiin barataa keessanii ${schoolName} keessatti qophaa'eera. Maaloo poortaalii irratti ilaalaa.`
            : `Congratulations! Your child's term results (Total, Average, Rank) and certificate are ready at ${schoolName}. Please check the school portal.`,
      },
      {
        id: 'holiday',
        label: language === 'om' ? 'Ayyaana / Boqonnaa' : 'School Holiday',
        subject: language === 'om' ? 'Beeksisa Boqonnaa / Ayyaanaa' : 'School Holiday Notice',
        body:
          language === 'om'
            ? `Maatii kabajamoo, sababa ayyaanaa/boqonnaa tiin manni barumsaa ${schoolName} ni cufama. Guyyaa itti deebi'amu isin beeksifna. Ayyaana gaarii!`
            : `Dear Parent, ${schoolName} will be closed for the upcoming holiday. We will share the reopening reminder shortly. Wishing you a pleasant break!`,
      },
    ],
    [language, schoolName]
  );

  const smsMetrics = useMemo(() => getSmsMetrics(smsBody), [smsBody]);

  const smsHref = useMemo(() => {
    const phones = smsRecipients.map((r) => r.phone).join(',');
    const body = encodeURIComponent(smsBody.trim());
    if (!phones) return '#';
    return `sms:${phones}${body ? `?body=${body}` : ''}`;
  }, [smsRecipients, smsBody]);

  const copyText = async (text: string, key: 'numbers' | 'message') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2200);
  };

  const handleExportSmsCsv = () => {
    if (smsRecipients.length === 0) {
      setSmsFeedback({
        type: 'err',
        text:
          language === 'om'
            ? 'Lakkoofsi bilbilaa maatii garee filatame keessatti hin argamne.'
            : 'No parent phone numbers found for the selected audience.',
      });
      return;
    }
    const header = 'Parent Name,Student Name,Adm No,Grade,Phone,Message\n';
    const rows = smsRecipients
      .map((r) =>
        [
          escapeCsvCell(r.parentName),
          escapeCsvCell(r.studentName),
          escapeCsvCell(r.admNo),
          escapeCsvCell(r.className),
          escapeCsvCell(r.phone),
          escapeCsvCell(smsBody.trim()),
        ].join(',')
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Gefersa_Parent_SMS_Batch_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setSmsFeedback({
      type: 'ok',
      text:
        language === 'om'
          ? `CSV maatii ${smsRecipients.length} AfroMessage / GeezeSMS / Twilio irratti ol-fe'uuf qophaa'eera.`
          : `Exported Bulk SMS CSV for ${smsRecipients.length} parent numbers (ready for AfroMessage / GeezeSMS / Twilio).`,
    });
  };

  const handleLogSmsDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanSubject = smsSubject.trim().slice(0, VALIDATION_LIMITS.notifySubjectMax);
    const cleanMessage = smsBody.trim().slice(0, VALIDATION_LIMITS.notifyMessageMax);
    if (!cleanSubject || !cleanMessage) {
      setSmsFeedback({
        type: 'err',
        text:
          language === 'om'
            ? 'Maaloo mata-duree fi ergaa SMS guutaa.'
            : 'Please enter both an SMS subject and message body.',
      });
      return;
    }
    setSmsSaving(true);
    setSmsFeedback(null);
    try {
      await setDoc(doc(db, 'notifications', generateDocId('sms')), {
        subject: cleanSubject,
        message: cleanMessage,
        receiverType: smsAudience === 'class' ? 'class' : 'parent',
        classId: smsAudience === 'class' ? smsClassId : '',
        type: 'sms',
        senderName: (userProfile?.displayName || schoolName).slice(0, 120),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setSmsFeedback({
        type: 'ok',
        text:
          language === 'om'
            ? `Galmeen SMS maatii ${smsRecipients.length} Firestore keessatti olkaa'ameera.`
            : `SMS dispatch logged to history (${smsRecipients.length} matched parent phones).`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notifications');
    } finally {
      setSmsSaving(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await setDoc(doc(db, 'notifications', generateDocId('ntf')), {
        subject: form.subject.trim().slice(0, VALIDATION_LIMITS.notifySubjectMax),
        message: form.message.trim().slice(0, VALIDATION_LIMITS.notifyMessageMax),
        receiverType: form.receiverType,
        classId: form.receiverType === 'class' ? form.classId : '',
        type: form.type,
        senderName: (userProfile?.displayName || schoolName).slice(0, 120),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setModalOpen(false);
      setForm({ subject: '', message: '', receiverType: 'all', classId: '', type: 'notice' });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notifications');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'notifications', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `notifications/${id}`);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Mode Switcher */}
      <div className="bg-white border border-[#e2e8e5] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {canSend ? (
            <div className="inline-flex items-center p-1 bg-[#f6f8f7] border border-[#dce4e0] rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab('notices')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'notices'
                    ? 'bg-[#0b3936] text-white'
                    : 'text-slate-600 hover:text-[#0f2422]'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                {language === 'om'
                  ? `Beeksisawwan (${filteredNotices.length})`
                  : `Announcements (${filteredNotices.length})`}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sms')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'sms'
                    ? 'bg-[#0b3936] text-white'
                    : 'text-slate-600 hover:text-[#0f2422]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                {language === 'om'
                  ? `SMS Maatii (${smsHistory.length})`
                  : `Parent SMS (${smsHistory.length})`}
              </button>
            </div>
          ) : (
            <div className="text-sm font-medium text-[#0f2422] tabular-nums">
              {language === 'om'
                ? `Beeksisawwan mana barumsaa ${filteredNotices.length}`
                : `${filteredNotices.length} school announcements`}
            </div>
          )}

          {activeTab === 'notices' && effectiveRole === 'admin' && (
            <select
              value={audienceFilter}
              onChange={(e) =>
                setAudienceFilter(
                  e.target.value as 'all_audiences' | 'all' | 'teacher' | 'student' | 'parent' | 'class'
                )
              }
              className="px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white text-slate-700"
            >
              <option value="all_audiences">{language === 'om' ? 'Hunda' : 'All Audiences'}</option>
              <option value="all">{language === 'om' ? 'Miseensota Hunda' : 'All School Members'}</option>
              <option value="teacher">{language === 'om' ? 'Barsiisota Qofa' : 'Teachers Only'}</option>
              <option value="student">{language === 'om' ? 'Barattoota Qofa' : 'Students Only'}</option>
              <option value="parent">{language === 'om' ? 'Maatii Qofa' : 'Parents Only'}</option>
              <option value="class">{language === 'om' ? 'Kutaa Tokko' : 'Specific Class'}</option>
            </select>
          )}
        </div>

        {canSend && activeTab === 'notices' && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#0a6351] whitespace-nowrap shrink-0"
          >
            <Bell className="w-4 h-4" />
            {language === 'om' ? 'Beeksisa Ergi' : 'Send Announcement'}
          </button>
        )}
      </div>

      {/* TAB 1: Announcements List */}
      {activeTab === 'notices' && (
        <div className="space-y-3">
          {filteredNotices.length === 0 ? (
            <div className="bg-white border border-[#e2e8e5] rounded-xl p-10 text-center text-sm text-slate-500">
              {language === 'om'
                ? 'Beeksisni kanaan dura maxxanfame hin jiru.'
                : 'No announcements published yet.'}
            </div>
          ) : (
            filteredNotices.map((n) => (
              <div
                key={n.id}
                className="bg-white border border-[#e2e8e5] rounded-xl p-5 flex items-start justify-between gap-4"
              >
                <div>
                  <div className="text-xs text-slate-500 mb-1">
                    <span
                      className={`font-semibold uppercase ${
                        n.type === 'sms' ? 'text-amber-700' : 'text-[#0d7c66]'
                      }`}
                    >
                      {n.type}
                    </span>{' '}
                    · {language === 'om' ? 'Gara:' : 'To:'}{' '}
                    <span className="capitalize">{n.receiverType}</span>
                    {n.classId
                      ? ` (${classes.find((c) => c.id === n.classId)?.name || n.classId})`
                      : ''}
                    {' · '}
                    {n.senderName || (language === 'om' ? 'Bulchiinsa Mana Barumsaa' : 'Administration')}
                  </div>
                  <h4 className="text-base font-bold text-[#0f2422] font-heading">{n.subject}</h4>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed whitespace-pre-line">
                    {n.message}
                  </p>
                </div>
                {canSend && (
                  <button
                    type="button"
                    onClick={() => handleDelete(n.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg shrink-0"
                    title={language === 'om' ? 'Beeksisa haqi' : 'Delete notice'}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2: Parent SMS Messaging Console */}
      {canSend && activeTab === 'sms' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form
            onSubmit={handleLogSmsDispatch}
            className="lg:col-span-2 bg-white border border-[#e2e8e5] rounded-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#e2e8e5] bg-[#0b3936] text-white flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold font-heading flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#6ee7b7]" />
                  {language === 'om'
                    ? 'Ergaa Guutuu Karaa SMS Maatii Barattootaaf'
                    : 'Parent Bulk & Direct SMS Console'}
                </h3>
                <p className="text-xs text-emerald-100/90 mt-0.5">
                  {language === 'om'
                    ? 'Yeroo barbaadameetti ergaa guutuu bilbila maatii irratti erguuf, CSV baasuuf fi galmee olkaa’uuf.'
                    : 'Compose messages anytime, open native SMS app, export gateway CSV, and log dispatches.'}
                </p>
              </div>
              <div className="text-xs font-semibold tabular-nums bg-white/10 border border-white/20 px-2.5 py-1 rounded-lg">
                {smsRecipients.length}{' '}
                {language === 'om' ? 'lakkoofsa maatii' : 'parent numbers'}
              </div>
            </div>

            <div className="p-5 space-y-4">
              {smsFeedback && (
                <div
                  className={`p-3 rounded-lg text-xs font-medium border flex items-center justify-between gap-2 ${
                    smsFeedback.type === 'ok'
                      ? 'bg-[#e8f5f1] border-[#b9ddd2] text-[#0b5546]'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  <span>{smsFeedback.text}</span>
                  <button
                    type="button"
                    onClick={() => setSmsFeedback(null)}
                    className="font-bold px-1"
                  >
                    ×
                  </button>
                </div>
              )}

              {/* Audience Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Garee Maatii Filadhu' : 'Recipient Audience'}
                  </label>
                  <select
                    value={smsAudience}
                    onChange={(e) =>
                      setSmsAudience(
                        e.target.value as 'all_parents' | 'class' | 'unpaid_fees' | 'single'
                      )
                    }
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="all_parents">
                      {language === 'om' ? 'Maatii Barattootaa Hunda' : 'All Parents (with phone)'}
                    </option>
                    <option value="class">
                      {language === 'om' ? 'Maatii Kutaa Tokkoo' : 'Specific Grade / Class'}
                    </option>
                    <option value="unpaid_fees">
                      {language === 'om'
                        ? `Maatii Kaffaltii Hin Xumurre (${unpaidStudentIds.size})`
                        : `Parents with Unpaid/Pending Fees (${unpaidStudentIds.size})`}
                    </option>
                    <option value="single">
                      {language === 'om' ? 'Maatii / Barataa Tokko' : 'Single Student / Parent'}
                    </option>
                  </select>
                </div>

                {smsAudience === 'class' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {language === 'om' ? 'Kutaa Filadhu' : 'Select Class'}
                    </label>
                    <select
                      value={smsClassId}
                      onChange={(e) => setSmsClassId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                    >
                      <option value="">{language === 'om' ? 'Kutaa filadhu...' : 'Choose class...'}</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {smsAudience === 'single' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {language === 'om' ? 'Barataa Filadhu' : 'Select Student'}
                    </label>
                    <select
                      value={smsStudentId}
                      onChange={(e) => setSmsStudentId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                    >
                      <option value="">{language === 'om' ? 'Barataa filadhu...' : 'Choose student...'}</option>
                      {students.map((s) => {
                        const phone = sanitizeSmsPhone(s.parentPhone || s.phone);
                        return (
                          <option key={s.id} value={s.id}>
                            {(s.fullName || s.id)} {phone ? `(${phone})` : '— No phone'}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}
              </div>

              {/* Matched Recipients Preview Toggle */}
              <div className="border border-[#dce4e0] rounded-lg bg-[#f6f8f7]">
                <button
                  type="button"
                  onClick={() => setShowRecipients((v) => !v)}
                  className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-semibold text-[#0b3936]"
                >
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Users className="w-3.5 h-3.5 text-[#0d7c66]" />
                    {language === 'om'
                      ? `Maatii lakkoofsi bilbilaa isaaniitti argame: ${smsRecipients.length}`
                      : `Matched unique parent phone numbers: ${smsRecipients.length}`}
                  </span>
                  {showRecipients ? (
                    <ChevronUp className="w-4 h-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  )}
                </button>
                {showRecipients && (
                  <div className="border-t border-[#dce4e0] max-h-44 overflow-y-auto bg-white divide-y divide-slate-100">
                    {smsRecipients.length === 0 ? (
                      <p className="p-3 text-xs text-slate-500">
                        {language === 'om'
                          ? 'Lakkoofsi bilbilaa galmaa’e hin jiru. Jalqaba galmee barataa keessatti bilbila maatii dabali.'
                          : 'No matching parent phone numbers found. Add parent phone numbers to student records first.'}
                      </p>
                    ) : (
                      smsRecipients.map((r) => (
                        <div
                          key={r.studentId}
                          className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-semibold text-[#0f2422]">{r.parentName}</span>
                            <span className="text-slate-500"> · {r.studentName}</span>
                            {r.className && (
                              <span className="text-slate-400"> ({r.className})</span>
                            )}
                          </div>
                          <span className="font-mono text-[#0d7c66] tabular-nums shrink-0">
                            {r.phone}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Quick Bilingual Templates */}
              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1.5">
                  {language === 'om' ? 'Moodeela Ergaa Ariifachiisaa (Templates)' : 'Quick Message Templates'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {smsTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setSmsSubject(tpl.subject);
                        setSmsBody(tpl.body);
                        setSmsFeedback(null);
                      }}
                      className="px-2.5 py-1 text-xs font-medium bg-[#f6f8f7] border border-[#dce4e0] text-[#0b3936] rounded-lg hover:bg-[#e8f5f1] hover:border-[#0d7c66]/40 transition-colors whitespace-nowrap"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Subject */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {language === 'om' ? 'Mata-duree Ergaa (Galmeef) *' : 'SMS Title / Subject *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.notifySubjectMax}
                  value={smsSubject}
                  onChange={(e) => setSmsSubject(e.target.value)}
                  placeholder={
                    language === 'om'
                      ? 'fkn: Yaadachiisa Qormaata Semisteera 1ffaa'
                      : 'e.g., Semester 1 Exam Schedule Reminder'
                  }
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              {/* Message Body with Live Segment Counter */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    {language === 'om' ? 'Ergaa Guutuu SMS *' : 'Full SMS Message *'}
                  </label>
                  <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                    {smsMetrics.length}/{VALIDATION_LIMITS.notifyMessageMax} ·{' '}
                    <span className={smsMetrics.segments > 1 ? 'text-amber-700 font-semibold' : 'text-[#0d7c66] font-semibold'}>
                      {smsMetrics.segments} {language === 'om' ? 'kutaa SMS' : 'SMS seg'}
                    </span>{' '}
                    ({smsMetrics.isGsm ? 'GSM-7 · 160/153' : 'Unicode · 70/67'})
                  </span>
                </div>
                <textarea
                  rows={4}
                  required
                  maxLength={VALIDATION_LIMITS.notifyMessageMax}
                  value={smsBody}
                  onChange={(e) => setSmsBody(e.target.value)}
                  placeholder={
                    language === 'om'
                      ? 'Ergaa guutuu maatiif ergamu asitti barreessi...'
                      : 'Write the full SMS message for parents here...'
                  }
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg leading-relaxed"
                />
              </div>

              {/* Honest SMS Gateway Status & Delivery Notice */}
              <div
                className={`p-3 rounded-lg text-xs leading-relaxed border ${
                  gatewayStatus.configured
                    ? 'bg-[#e8f5f1] border-[#b9ddd2] text-[#0b5546]'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {gatewayStatus.configured
                  ? language === 'om'
                    ? `Gateway SMS (${gatewayStatus.provider?.toUpperCase()}) qophaa’eera! "Kallattiin Ergi (API)" cuqaasuun ergaa battalumatti erguu dandeessa.`
                    : `Direct SMS gateway (${gatewayStatus.provider?.toUpperCase()}) is configured on the server. Click "Send Direct SMS" to dispatch immediately.`
                  : language === 'om'
                    ? 'AfroMessage / GeezeSMS API key ammaaf server irratti hin kaa’amne (Settings → Secrets keessatti dabali). Hamma sanaatti "Bani SMS App" ykn "Bulk SMS CSV" fayyadami.'
                    : 'AfroMessage / GeezeSMS API credentials are not set in server Secrets yet. Use "Open SMS App" or "Export Bulk SMS CSV" in the meantime.'}
              </div>

              {/* Real Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {gatewayStatus.configured && (
                  <button
                    type="button"
                    disabled={gatewaySending || smsRecipients.length === 0 || !smsBody.trim()}
                    onClick={handleSendDirectGateway}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0b3936] text-white rounded-lg hover:bg-[#0d7c66] disabled:opacity-50 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5 text-[#6ee7b7]" />
                    {gatewaySending
                      ? language === 'om'
                        ? 'Ergamaa Jira...'
                        : 'Sending...'
                      : language === 'om'
                        ? 'Kallattiin Ergi (API)'
                        : 'Send Direct SMS'}
                  </button>
                )}

                <a
                  href={smsHref}
                  onClick={(e) => {
                    if (smsRecipients.length === 0 || !smsBody.trim()) {
                      e.preventDefault();
                      setSmsFeedback({
                        type: 'err',
                        text:
                          language === 'om'
                            ? 'Jalqaba lakkoofsa maatii fi ergaa SMS guutaa.'
                            : 'Select recipients with phone numbers and enter a message first.',
                      });
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap ${
                    smsRecipients.length > 0 && smsBody.trim()
                      ? 'bg-[#0d7c66] text-white hover:bg-[#0a6351]'
                      : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  {language === 'om' ? 'Bani SMS App' : 'Open SMS App'}
                </a>

                <button
                  type="button"
                  onClick={handleExportSmsCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#0b3936] text-[#0b3936] bg-white rounded-lg hover:bg-[#f6f8f7] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  {language === 'om' ? 'Bulk SMS CSV Buufadhu' : 'Export Bulk SMS CSV'}
                </button>

                <button
                  type="button"
                  onClick={() => copyText(smsRecipients.map((r) => r.phone).join(', '), 'numbers')}
                  disabled={smsRecipients.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#dce4e0] text-slate-700 bg-white rounded-lg hover:bg-[#f6f8f7] disabled:opacity-50 whitespace-nowrap"
                >
                  {copiedKey === 'numbers' ? (
                    <Check className="w-3.5 h-3.5 text-[#0d7c66]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'numbers'
                    ? language === 'om'
                      ? 'Koppii Ta’e'
                      : 'Copied'
                    : language === 'om'
                      ? 'Lakkoofsota Koppii'
                      : 'Copy Numbers'}
                </button>

                <button
                  type="button"
                  onClick={() => copyText(smsBody.trim(), 'message')}
                  disabled={!smsBody.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#dce4e0] text-slate-700 bg-white rounded-lg hover:bg-[#f6f8f7] disabled:opacity-50 whitespace-nowrap"
                >
                  {copiedKey === 'message' ? (
                    <Check className="w-3.5 h-3.5 text-[#0d7c66]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'message'
                    ? language === 'om'
                      ? 'Koppii Ta’e'
                      : 'Copied'
                    : language === 'om'
                      ? 'Ergaa Koppii'
                      : 'Copy Message'}
                </button>

                <button
                  type="submit"
                  disabled={smsSaving}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0b3936] text-white rounded-lg hover:bg-[#0d7c66] disabled:opacity-60 whitespace-nowrap ml-auto"
                >
                  <Save className="w-3.5 h-3.5" />
                  {smsSaving
                    ? language === 'om'
                      ? 'Olkaa’amaa...'
                      : 'Saving...'
                    : language === 'om'
                      ? 'Galmee SMS Olkaa’i'
                      : 'Log SMS History'}
                </button>
              </div>
            </div>
          </form>

          {/* SMS History Sidebar */}
          <aside className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden flex flex-col">
            <div className="px-4 py-3.5 border-b border-[#e2e8e5] bg-[#f6f8f7] flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#0b3936] font-heading">
                {language === 'om' ? 'Seenaa Ergaa SMS' : 'SMS Dispatch Log'}
              </h4>
              <span className="text-xs font-semibold text-[#0d7c66] tabular-nums">
                {smsHistory.length}
              </span>
            </div>
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {smsHistory.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  {language === 'om'
                    ? 'Galmeen SMS kanaan dura olkaa’ame hin jiru.'
                    : 'No SMS dispatches logged yet.'}
                </div>
              ) : (
                smsHistory.map((item) => (
                  <div key={item.id} className="p-4 space-y-1.5 hover:bg-[#f6f8f7]/60">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#0f2422] truncate">
                          {item.subject}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          <span className="capitalize">{item.receiverType}</span>
                          {item.classId
                            ? ` (${classes.find((c) => c.id === item.classId)?.name || item.classId})`
                            : ''}
                          {' · '}
                          {item.senderName || schoolName}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded"
                        title={language === 'om' ? 'Haqi' : 'Delete log'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                      {item.message}
                    </p>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Existing Announcement Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-lg w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0b3936] font-heading">
                {language === 'om' ? 'Beeksisa Haaraa Maxxansi' : 'Publish Announcement'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSend} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Garee' : 'Audience'}
                  </label>
                  <select
                    value={form.receiverType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        receiverType: e.target.value as 'all' | 'teacher' | 'student' | 'parent' | 'class',
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="all">{language === 'om' ? 'Miseensota Hunda' : 'All School Members'}</option>
                    <option value="teacher">{language === 'om' ? 'Barsiisota Qofa' : 'Teachers Only'}</option>
                    <option value="student">{language === 'om' ? 'Barattoota Qofa' : 'Students Only'}</option>
                    <option value="parent">{language === 'om' ? 'Maatii Qofa' : 'Parents Only'}</option>
                    <option value="class">{language === 'om' ? 'Kutaa Tokko' : 'Specific Class'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Karaa' : 'Channel'}
                  </label>
                  <select
                    value={form.type}
                    onChange={(e) =>
                      setForm({ ...form, type: e.target.value as 'notice' | 'email' | 'sms' })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="notice">{language === 'om' ? 'Beeksisa Poortaalii' : 'Portal Notice'}</option>
                    <option value="email">{language === 'om' ? 'Ergaa Imeelii' : 'Email Bulletin'}</option>
                    <option value="sms">{language === 'om' ? 'Akeekkachiisa SMS' : 'SMS Alert'}</option>
                  </select>
                </div>
              </div>

              {form.receiverType === 'class' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Kutaa Filadhu' : 'Select Class'}
                  </label>
                  <select
                    required
                    value={form.classId}
                    onChange={(e) => setForm({ ...form, classId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="">{language === 'om' ? 'Kutaa filadhu' : 'Choose class'}</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {language === 'om' ? 'Mata-duree *' : 'Subject *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {language === 'om' ? 'Ergaa *' : 'Message *'}
                </label>
                <textarea
                  rows={4}
                  required
                  maxLength={1500}
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  {language === 'om' ? 'Haqi' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0d7c66] rounded-lg hover:bg-[#0a6351]"
                >
                  {saving
                    ? language === 'om'
                      ? 'Ergamaa...'
                      : 'Sending...'
                    : language === 'om'
                      ? 'Beeksisa Maxxansi'
                      : 'Publish Notice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function TransportModule({ globalSearch }: { globalSearch: string }) {
  const { effectiveRole } = useAuth();
  const { transport } = useSchoolData();
  const isAdminRole = effectiveRole === 'admin';

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TransportRoute | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    vehicleNumber: '',
    busNumber: '',
    routeName: '',
    driverName: '',
    driverPhone: '',
    routeFees: '',
    notes: '',
  });

  const filteredRoutes = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return transport;
    return transport.filter(
      (r) =>
        r.routeName.toLowerCase().includes(q) ||
        r.vehicleNumber.toLowerCase().includes(q) ||
        r.driverName.toLowerCase().includes(q)
    );
  }, [transport, globalSearch]);

  const openAdd = () => {
    setEditing(null);
    setErrorMsg(null);
    setForm({
      vehicleNumber: '',
      busNumber: '',
      routeName: '',
      driverName: '',
      driverPhone: '',
      routeFees: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (route: TransportRoute) => {
    setEditing(route);
    setErrorMsg(null);
    setForm({
      vehicleNumber: route.vehicleNumber,
      busNumber: route.busNumber || '',
      routeName: route.routeName,
      driverName: route.driverName,
      driverPhone: route.driverPhone,
      routeFees: route.routeFees || '',
      notes: route.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const driverNameTrimmed = form.driverName.trim();
    const driverPhoneTrimmed = form.driverPhone.trim();

    if (!VALIDATION_LIMITS.driverNamePattern.test(driverNameTrimmed)) {
      setErrorMsg('Driver name should contain letters only (spaces, hyphens, and periods allowed).');
      return;
    }
    if (!VALIDATION_LIMITS.driverPhonePattern.test(driverPhoneTrimmed)) {
      setErrorMsg('Driver phone must be between 7 and 20 valid phone characters.');
      return;
    }

    const payload = {
      vehicleNumber: form.vehicleNumber.trim().slice(0, VALIDATION_LIMITS.vehicleNumberMax),
      busNumber: form.busNumber.trim().slice(0, 40),
      routeName: form.routeName.trim().slice(0, VALIDATION_LIMITS.routeNameMax),
      driverName: driverNameTrimmed.slice(0, VALIDATION_LIMITS.driverNameMax),
      driverPhone: driverPhoneTrimmed.slice(0, 20),
      routeFees: form.routeFees.trim().slice(0, 30),
      notes: form.notes.trim().slice(0, 300),
    };

    setSaving(true);
    try {
      if (editing) {
        await updateDoc(doc(db, 'transport', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'transport', generateDocId('trn')), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(
        err,
        editing ? OperationType.UPDATE : OperationType.CREATE,
        editing ? `transport/${editing.id}` : 'transport'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'transport', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `transport/${id}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
        <div className="text-sm text-slate-600 tabular-nums">{filteredRoutes.length} transport routes</div>
        {isAdminRole && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-lg hover:bg-teal-700"
          >
            <Bus className="w-4 h-4" />
            Add Bus Route
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Vehicle / Bus</th>
                <th className="py-3 px-4">Route Name</th>
                <th className="py-3 px-4">Driver</th>
                <th className="py-3 px-4">Driver Phone</th>
                <th className="py-3 px-4">Route Fee</th>
                {isAdminRole && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredRoutes.length === 0 ? (
                <tr>
                  <td colSpan={isAdminRole ? 6 : 5} className="py-10 text-center text-slate-500">
                    No transport routes configured.
                  </td>
                </tr>
              ) : (
                filteredRoutes.map((route) => (
                  <tr key={route.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {route.vehicleNumber}
                      </div>
                      <div className="text-xs text-slate-500">{route.busNumber || ''}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{route.routeName}</div>
                      {route.notes && <div className="text-xs text-slate-500">{route.notes}</div>}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{route.driverName}</td>
                    <td className="py-3 px-4 text-slate-600 tabular-nums">{route.driverPhone}</td>
                    <td className="py-3 px-4 text-slate-700 tabular-nums">{route.routeFees || '—'}</td>
                    {isAdminRole && (
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(route)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                            title="Edit route"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(route.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                            title="Delete route"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 font-heading">
                {editing ? 'Update Transport Route' : 'Add Transport Route'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Vehicle Number *</label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={form.vehicleNumber}
                    onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Bus Number</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.busNumber}
                    onChange={(e) => setForm({ ...form, busNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Route Name *</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={form.routeName}
                  onChange={(e) => setForm({ ...form, routeName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Driver Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={form.driverName}
                    onChange={(e) => setForm({ ...form, driverName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Driver Phone *</label>
                  <input
                    type="tel"
                    required
                    maxLength={20}
                    value={form.driverPhone}
                    onChange={(e) => setForm({ ...form, driverPhone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Route Fee</label>
                  <input
                    type="text"
                    maxLength={30}
                    value={form.routeFees}
                    onChange={(e) => setForm({ ...form, routeFees: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Schedule Notes</label>
                  <input
                    type="text"
                    maxLength={300}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700"
                >
                  {saving ? 'Saving...' : editing ? 'Update Route' : 'Create Route'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function LeavesModule() {
  const { user, effectiveRole, language } = useAuth();
  const { leaves, classes } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';

  const [leavesTab, setLeavesTab] = useState<'holidays' | 'staff'>('holidays');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LeavePeriod | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    classId: '',
    fromDate: new Date().toISOString().slice(0, 10),
    toDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });

  const openAdd = () => {
    setEditing(null);
    const today = new Date().toISOString().slice(0, 10);
    setForm({
      classId: classes[0]?.id || 'all_classes',
      fromDate: today,
      toDate: today,
      reason: '',
    });
    setModalOpen(true);
  };

  const openEdit = (lv: LeavePeriod) => {
    setEditing(lv);
    setForm({
      classId: lv.classId,
      fromDate: lv.fromDate,
      toDate: lv.toDate,
      reason: lv.reason || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cls = classes.find((c) => c.id === form.classId);
    const payload = {
      classId: form.classId || 'all_classes',
      className: cls?.name || 'All Classes',
      fromDate: form.fromDate,
      toDate: form.toDate,
      reason: form.reason.trim().slice(0, VALIDATION_LIMITS.leaveReasonMax),
    };
    setSaving(true);
    try {
      if (editing) {
        await updateDoc(doc(db, 'leaves', editing.id), {
          fromDate: payload.fromDate,
          toDate: payload.toDate,
          reason: payload.reason,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'leaves', generateDocId('lv')), {
          ...payload,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(
        err,
        editing ? OperationType.UPDATE : OperationType.CREATE,
        editing ? `leaves/${editing.id}` : 'leaves'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'leaves', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `leaves/${id}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#dce4e0] rounded-xl p-2 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setLeavesTab('holidays')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            leavesTab === 'holidays' ? 'bg-[#0b3936] text-white' : 'text-slate-700 hover:bg-[#f4f9f6]'
          }`}
        >
          {language === 'om' ? 'Ayyaanota & Boqonnaa Kutaa' : 'School Holidays'}
        </button>
        <button
          type="button"
          onClick={() => setLeavesTab('staff')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            leavesTab === 'staff' ? 'bg-[#0b3936] text-white' : 'text-slate-700 hover:bg-[#f4f9f6]'
          }`}
        >
          {language === 'om' ? 'Gaaffii Boqonnaa Hojjettootaa' : 'Staff Leave Requests'}
        </button>
      </div>

      {leavesTab === 'staff' ? (
        <StaffLeavePanel />
      ) : (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
            <div className="text-sm text-slate-600 tabular-nums">{leaves.length} scheduled holidays & leaves</div>
            {canEdit && (
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-lg hover:bg-teal-700"
              >
                <Plus className="w-4 h-4" />
                Add Leave / Holiday
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-3 px-4">Class Scope</th>
              <th className="py-3 px-4">From</th>
              <th className="py-3 px-4">To</th>
              <th className="py-3 px-4">Reason</th>
              {canEdit && <th className="py-3 px-4 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {leaves.length === 0 ? (
              <tr>
                <td colSpan={canEdit ? 5 : 4} className="py-10 text-center text-slate-500">
                  No holidays or leave periods recorded.
                </td>
              </tr>
            ) : (
              leaves.map((lv) => (
                <tr key={lv.id}>
                  <td className="py-3 px-4 font-medium text-slate-900">{lv.className || lv.classId}</td>
                  <td className="py-3 px-4 tabular-nums text-slate-600">{lv.fromDate}</td>
                  <td className="py-3 px-4 tabular-nums text-slate-600">{lv.toDate}</td>
                  <td className="py-3 px-4 text-slate-700">{lv.reason || '—'}</td>
                  {canEdit && (
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(lv)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(lv.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
          </div>
        </>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 font-heading">
                {editing ? 'Edit Leave Period' : 'Add Leave / Holiday'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              {!editing && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Class</label>
                  <select
                    value={form.classId}
                    onChange={(e) => setForm({ ...form, classId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="all_classes">All Classes</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">From Date *</label>
                  <input
                    type="date"
                    required
                    value={form.fromDate}
                    onChange={(e) => setForm({ ...form, fromDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">To Date *</label>
                  <input
                    type="date"
                    required
                    value={form.toDate}
                    onChange={(e) => setForm({ ...form, toDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Reason</label>
                <input
                  type="text"
                  maxLength={240}
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700"
                >
                  {saving ? 'Saving...' : 'Save Leave'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function SettingsModule() {
  const { user, settings } = useAuth();
  const { workingHours, subjects } = useSchoolData();

  const [activeTab, setActiveTab] = useState<'general' | 'hours' | 'markFields'>('general');
  const [form, setForm] = useState({
    schoolName: settings?.schoolName || 'Gefersa Academy',
    academicYear: settings?.academicYear || '2025–2026',
    motto: settings?.motto || 'Beekumsaa fi Amala Gaarii — Excellence in Knowledge & Character',
    address: settings?.address || 'Gefersa Campus, Burayu / Oromia',
    phone: settings?.phone || '+251 11 264 4800',
    email: settings?.email || 'info@gefersaacademy.edu.et',
    workingHoursStart: settings?.workingHoursStart || '08:00',
    workingHoursEnd: settings?.workingHoursEnd || '15:30',
    dateFormat: settings?.dateFormat || 'YYYY-MM-DD',
  });
  const [scale, setScale] = useState<GradeBand[]>(() =>
    parseGradingScale(settings?.gradingScaleJson)
  );
  const [hourForm, setHourForm] = useState({
    hourName: '',
    beginTime: '08:00',
    endTime: '08:45',
    type: 'teaching' as 'teaching' | 'break',
  });
  const [selectedSubjectId, setSelectedSubjectId] = useState(subjects[0]?.id || '');
  const [markFieldsInput, setMarkFieldsInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setForm({
        schoolName: settings.schoolName,
        academicYear: settings.academicYear,
        motto: settings.motto,
        address: settings.address || '',
        phone: settings.phone || '',
        email: settings.email || '',
        workingHoursStart: settings.workingHoursStart || '08:00',
        workingHoursEnd: settings.workingHoursEnd || '15:30',
        dateFormat: settings.dateFormat || 'YYYY-MM-DD',
      });
      setScale(parseGradingScale(settings.gradingScaleJson));
    }
  }, [settings]);

  useEffect(() => {
    if (!selectedSubjectId && subjects.length > 0) {
      setSelectedSubjectId(subjects[0].id);
    }
  }, [subjects, selectedSubjectId]);

  useEffect(() => {
    const sub = subjects.find((s) => s.id === selectedSubjectId);
    setMarkFieldsInput((sub?.markFields || []).join(', '));
  }, [subjects, selectedSubjectId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    const scaleJson = JSON.stringify(scale).slice(0, 600);
    try {
      await setDoc(
        doc(db, 'settings', 'school'),
        {
          schoolName: form.schoolName.trim().slice(0, 120) || 'Gefersa Academy',
          academicYear: form.academicYear.trim().slice(0, 30) || '2025–2026',
          motto: form.motto.trim().slice(0, 240),
          address: form.address.trim().slice(0, 250),
          phone: form.phone.trim().slice(0, 40),
          email: form.email.trim().slice(0, 150),
          workingHoursStart: form.workingHoursStart.trim().slice(0, 20),
          workingHoursEnd: form.workingHoursEnd.trim().slice(0, 20),
          dateFormat: form.dateFormat.trim().slice(0, 20),
          gradingScaleJson: scaleJson,
          seeded: settings?.seeded || false,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setBanner('School settings updated cleanly.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/school');
    } finally {
      setSaving(false);
    }
  };

  const handleAddWorkingHour = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hourForm.hourName.trim()) return;
    setSaving(true);
    setBanner(null);
    try {
      await setDoc(doc(db, 'working_hours', generateDocId('wh')), {
        hourName: hourForm.hourName.trim().slice(0, VALIDATION_LIMITS.hourNameMax),
        beginTime: hourForm.beginTime.trim().slice(0, 20),
        endTime: hourForm.endTime.trim().slice(0, 20),
        type: hourForm.type,
        createdAt: serverTimestamp(),
      });
      setHourForm({ hourName: '', beginTime: '08:00', endTime: '08:45', type: 'teaching' });
      setBanner('Class hour added and synced with timetable periods.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'working_hours');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWorkingHour = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'working_hours', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `working_hours/${id}`);
    }
  };

  const handleSaveMarkFields = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubjectId) return;
    const fields = markFieldsInput
      .split(',')
      .map((s) => s.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 10);
    setSaving(true);
    setBanner(null);
    try {
      await updateDoc(doc(db, 'subjects', selectedSubjectId), {
        markFields: fields,
        updatedAt: serverTimestamp(),
      });
      setBanner('Subject mark breakdown fields updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `subjects/${selectedSubjectId}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSeed = async () => {
    if (!user || seeding) return;
    setSeeding(true);
    try {
      const ok = await loadStarterSchoolData(user.uid);
      setBanner(ok ? 'KG-1 to Grade 8 starter school data loaded.' : 'Starter data was already loaded.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSyncPrimary = async () => {
    if (!user || seeding) return;
    setSeeding(true);
    setBanner(null);
    try {
      const added = await syncPrimaryClassesAndMaterials(user.uid);
      setBanner(
        added > 0
          ? `Added ${added} missing KG-1 to Grade 8 classes, subjects, and reading materials.`
          : 'All KG-1 through Grade 8 classes, subjects, and starter materials are already synced.'
      );
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white border border-[#e2e8e5] rounded-xl p-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('general')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'general'
              ? 'bg-[#0d7c66] text-white'
              : 'text-slate-600 hover:bg-[#f6f8f7]'
          }`}
        >
          General Info & Grading
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('hours')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'hours'
              ? 'bg-[#0d7c66] text-white'
              : 'text-slate-600 hover:bg-[#f6f8f7]'
          }`}
        >
          Class Hours ({workingHours.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('markFields')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'markFields'
              ? 'bg-[#0d7c66] text-white'
              : 'text-slate-600 hover:bg-[#f6f8f7]'
          }`}
        >
          Subject Mark Fields
        </button>
      </div>

      {banner && (
        <div className="p-3 rounded-lg bg-[#e8f5f1] border border-[#b9ddd2] text-xs text-[#0b5546]">
          {banner}
        </div>
      )}

      {activeTab === 'general' && (
        <form onSubmit={handleSave} className="bg-white border border-[#e2e8e5] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-[#0f2422] font-heading">
                General School Information
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Appears on dashboards, timetables, and printable report cards.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!settings?.seeded && (
                <button
                  type="button"
                  onClick={handleSeed}
                  disabled={seeding}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0b3936] text-white text-xs font-semibold rounded-lg hover:bg-[#0d7c66]"
                >
                  <Database className="w-3.5 h-3.5" />
                  {seeding ? 'Loading...' : 'Load Starter Data'}
                </button>
              )}
              <button
                type="button"
                onClick={handleSyncPrimary}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#e8f5f1] text-[#0b5546] text-xs font-semibold rounded-lg hover:bg-[#d5ece5]"
              >
                <Database className="w-3.5 h-3.5" />
                {seeding ? 'Syncing...' : 'Sync KG-1 – Grade 8 Materials'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">School Name *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={form.schoolName}
                onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Academic Year *</label>
              <input
                type="text"
                required
                maxLength={30}
                value={form.academicYear}
                onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Motto</label>
            <input
              type="text"
              maxLength={240}
              value={form.motto}
              onChange={(e) => setForm({ ...form, motto: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Campus Address</label>
              <input
                type="text"
                maxLength={250}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                maxLength={40}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                maxLength={150}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">School Start Time</label>
              <input
                type="time"
                value={form.workingHoursStart}
                onChange={(e) => setForm({ ...form, workingHoursStart: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">School End Time</label>
              <input
                type="time"
                value={form.workingHoursEnd}
                onChange={(e) => setForm({ ...form, workingHoursEnd: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date Format</label>
              <select
                value={form.dateFormat}
                onChange={(e) => setForm({ ...form, dateFormat: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-slate-900">Grading Scale Thresholds</h4>
              <button
                type="button"
                onClick={() => setScale(DEFAULT_GRADING_SCALE)}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Reset Defaults
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {scale.map((band, idx) => (
                <div
                  key={band.grade}
                  className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-lg text-xs"
                >
                  <span className="font-bold text-slate-900 w-7">{band.grade}</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={band.minPercent}
                    onChange={(e) => {
                      const next = [...scale];
                      next[idx] = { ...band, minPercent: Number(e.target.value) };
                      setScale(next);
                    }}
                    className="w-16 px-2 py-1 border border-slate-200 rounded tabular-nums"
                  />
                  <span className="text-slate-400">–</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={band.maxPercent}
                    onChange={(e) => {
                      const next = [...scale];
                      next[idx] = { ...band, maxPercent: Number(e.target.value) };
                      setScale(next);
                    }}
                    className="w-16 px-2 py-1 border border-slate-200 rounded tabular-nums"
                  />
                  <span className="text-slate-500 truncate">{band.remark}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#0d7c66] text-white text-sm font-semibold rounded-xl hover:bg-[#0a6351]"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save School Settings'}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'hours' && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddWorkingHour}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-slate-900 font-heading">
                Add School Class Hour / Break
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Periods added here automatically populate rows in the Timetable module (up to 13 periods).
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Period Name *</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  placeholder="e.g. Period 1 or Lunch Break"
                  value={hourForm.hourName}
                  onChange={(e) => setHourForm({ ...hourForm, hourName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Begin Time *</label>
                <input
                  type="time"
                  required
                  value={hourForm.beginTime}
                  onChange={(e) => setHourForm({ ...hourForm, beginTime: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">End Time *</label>
                <input
                  type="time"
                  required
                  value={hourForm.endTime}
                  onChange={(e) => setHourForm({ ...hourForm, endTime: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                <select
                  value={hourForm.type}
                  onChange={(e) =>
                    setHourForm({ ...hourForm, type: e.target.value as 'teaching' | 'break' })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="teaching">Teaching Period</option>
                  <option value="break">Break / Recess</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving || workingHours.length >= 13}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-lg hover:bg-teal-700 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                Add Class Hour
              </button>
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Period Name</th>
                  <th className="py-3 px-4">Time Range</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {workingHours.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500">
                      No custom class hours saved yet (Timetable uses default 8-period schedule).
                    </td>
                  </tr>
                ) : (
                  workingHours.map((wh) => (
                    <tr key={wh.id}>
                      <td className="py-3 px-4 font-semibold text-slate-900">{wh.hourName}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">
                        {wh.beginTime} – {wh.endTime}
                      </td>
                      <td className="py-3 px-4 capitalize text-xs font-medium text-slate-700">
                        {wh.type}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteWorkingHour(wh.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                          title="Delete period"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'markFields' && (
        <form
          onSubmit={handleSaveMarkFields}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div>
            <h3 className="text-base font-bold text-slate-900 font-heading">
              Subject Mark Breakdown Fields
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Define assessment components (e.g. Midterm, Assignment, Lab, Final Exam) per subject.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Select Subject</label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.className || s.classId})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Assessment Components (comma-separated, max 10)
            </label>
            <input
              type="text"
              value={markFieldsInput}
              onChange={(e) => setMarkFieldsInput(e.target.value)}
              placeholder="Quiz (20), Midterm (30), Final Exam (50)"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || !selectedSubjectId}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-teal-600 text-white text-sm font-semibold rounded-xl hover:bg-teal-700 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Update Mark Fields'}
            </button>
          </div>
        </form>
      )}

      <SchoolBackupPanel />
    </div>
  );
}

export function ProfileModule({
  onNavigate,
}: {
  onNavigate?: (section: NavSection) => void;
}) {
  const {
    user,
    userProfile,
    isAdmin,
    effectiveRole,
    previewRole,
    setPreviewRole,
    language,
  } = useAuth();
  const {
    admins,
    registrationRequests,
    teacherSubmissions,
    payments,
    teachers,
    students,
    classes,
    subjects,
  } = useSchoolData();

  const copy = UI_COPY[language];
  const roleLabels = ROLE_LABELS[language];
  const isOm = language === 'om';
  const isAdminProfile = effectiveRole === 'admin';
  const isPreviewingUser = isAdmin && Boolean(previewRole) && previewRole !== 'admin';

  const [form, setForm] = useState({
    displayName: userProfile?.displayName || '',
    phone: userProfile?.phone || '',
    address: userProfile?.address || '',
  });
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [showPrivateContact, setShowPrivateContact] = useState(false);

  useEffect(() => {
    if (userProfile) {
      setForm({
        displayName: userProfile.displayName,
        phone: userProfile.phone || '',
        address: userProfile.address || '',
      });
    }
  }, [userProfile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isPreviewingUser) return;
    setSaving(true);
    setBanner(null);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: form.displayName.trim().slice(0, 120) || 'User',
        phone: form.phone.trim().slice(0, 30),
        address: form.address.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      setBanner(
        isOm ? 'Odeeffannoon eenyummaa keessanii haaromfameera.' : 'Profile updated successfully.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setSaving(false);
    }
  };

  const userEmailLower = (userProfile?.email || user?.email || '').toLowerCase();
  const isSuperAdmin = userEmailLower === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  // Admin governance counts
  const pendingAdmissionsCount = useMemo(
    () => registrationRequests.filter((r) => r.status === 'pending').length,
    [registrationRequests]
  );
  const pendingTeacherReportsCount = useMemo(
    () => teacherSubmissions.filter((s) => s.status === 'submitted').length,
    [teacherSubmissions]
  );
  const pendingPaymentReviewsCount = useMemo(
    () => payments.filter((p) => p.status === 'pending_verification').length,
    [payments]
  );

  // Linked institutional records for Campus Users (never expose real records in preview mode)
  const linkedTeacher = useMemo(() => {
    if (isPreviewingUser) return null;
    return (
      teachers.find(
        (t) =>
          (user?.uid && t.userUid === user.uid) ||
          (userEmailLower && t.email.toLowerCase() === userEmailLower)
      ) || null
    );
  }, [teachers, user?.uid, userEmailLower, isPreviewingUser]);

  const teacherClasses = useMemo(() => {
    if (!linkedTeacher) return [];
    return classes.filter(
      (c) =>
        c.teacherId === linkedTeacher.id ||
        subjects.some((s) => s.classId === c.id && s.teacherId === linkedTeacher.id)
    );
  }, [linkedTeacher, classes, subjects]);

  const teacherSubjects = useMemo(() => {
    if (!linkedTeacher) return [];
    return subjects.filter((s) => s.teacherId === linkedTeacher.id);
  }, [linkedTeacher, subjects]);

  const linkedStudent = useMemo(() => {
    if (isPreviewingUser) return null;
    return (
      students.find(
        (s) =>
          (user?.uid && s.userUid === user.uid) ||
          (userEmailLower && (s.email || '').toLowerCase() === userEmailLower)
      ) || null
    );
  }, [students, user?.uid, userEmailLower, isPreviewingUser]);

  const linkedChildren = useMemo(() => {
    if (isPreviewingUser) return [];
    return students.filter(
      (s) =>
        (user?.uid && s.parentUid === user.uid) ||
        (userEmailLower && (s.parentEmail || '').toLowerCase() === userEmailLower)
    );
  }, [students, user?.uid, userEmailLower, isPreviewingUser]);

  const mySubmittedReportsCount = useMemo(() => {
    if (!user?.uid) return 0;
    return teacherSubmissions.filter((s) => s.submittedBy === user.uid).length;
  }, [teacherSubmissions, user?.uid]);

  const displayInitials = (userProfile?.displayName || userProfile?.email || 'G')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  if (isAdminProfile) {
    return (
      <div className="max-w-4xl space-y-6">
        {/* Distinct Dark Emerald Administrator Identity & Governance Card */}
        <div className="bg-[#0b3936] text-white rounded-xl border border-[#082c29] p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {isSafeImageDataUrl(userProfile?.photoUrl) ? (
                <img
                  src={userProfile?.photoUrl}
                  alt={userProfile?.displayName || 'Administrator'}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-xl object-cover border border-white/20 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-[#0d7c66] border border-white/20 flex items-center justify-center text-lg font-bold text-white shrink-0">
                  {displayInitials || 'AD'}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {isSuperAdmin
                      ? isOm
                        ? 'Bulchaa Mana Barumsaa'
                        : 'School Administrator'
                      : isOm
                        ? 'Bulchaa Eeyyamame'
                        : 'Authorized Administrator'}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-white font-heading truncate mt-0.5">
                  {userProfile?.displayName || 'School Administrator'}
                </h2>
                <div className="flex items-center gap-2 text-xs text-emerald-100/80 truncate mt-0.5">
                  <span>{showPrivateContact ? userProfile?.email : maskEmail(userProfile?.email)}</span>
                  <button
                    type="button"
                    onClick={() => setShowPrivateContact((v) => !v)}
                    className="p-0.5 text-emerald-200/80 hover:text-white rounded cursor-pointer"
                    title={showPrivateContact ? (isOm ? 'Dhoksi' : 'Hide private info') : (isOm ? 'Mul’isi' : 'Show private info')}
                    aria-label={showPrivateContact ? 'Hide private info' : 'Show private info'}
                  >
                    {showPrivateContact ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            {onNavigate && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('admin_reports')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0d7c66] text-white text-xs font-semibold hover:bg-[#0f8c73] transition-colors whitespace-nowrap"
                >
                  <span>{isOm ? 'Gabaasaalee Adimiinii' : 'Admin Reports Hub'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('registration_requests')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 text-white text-xs font-semibold hover:bg-white/15 transition-colors whitespace-nowrap"
                >
                  <span>{isOm ? 'Eeyyama Admin & Galmee' : 'Roles & Admissions'}</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-white/10">
            <div>
              <div className="text-[11px] font-medium text-emerald-200/75">
                {isOm ? 'Baay’ina Adimiinotaa' : 'Authorized Admins'}
              </div>
              <div className="text-2xl font-bold text-white font-heading tabular-nums mt-0.5">
                {admins.length || 1}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-emerald-200/75">
                {isOm ? 'Galmee Eegaa Jiran' : 'Pending Admissions'}
              </div>
              <div className="text-2xl font-bold text-amber-300 font-heading tabular-nums mt-0.5">
                {pendingAdmissionsCount}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-emerald-200/75">
                {isOm ? 'Gabaasa & Kaffaltii Ilaalamuu' : 'Reports & Fees Pending'}
              </div>
              <div className="text-2xl font-bold text-white font-heading tabular-nums mt-0.5">
                {pendingTeacherReportsCount + pendingPaymentReviewsCount}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Admin Contact Editor */}
          <div className="lg:col-span-3 bg-white border border-[#dce4e0] rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#0b3936]">{copy.adminProfileLabel}</div>
                <h3 className="text-base font-bold text-[#0f2422] font-heading mt-0.5">
                  {isOm ? 'Odeeffannoo Quunnamtii Adimiinii' : 'Administrator Contact Details'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPrivateContact((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#dce4e0] text-xs font-semibold text-[#0b3936] hover:bg-[#f4f9f6] shrink-0 cursor-pointer"
              >
                {showPrivateContact ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>
                  {showPrivateContact
                    ? isOm ? 'Dhoksi' : 'Hide'
                    : isOm ? 'Mul’isi / Sirreessi' : 'Show / Edit'}
                </span>
              </button>
            </div>

            {banner && (
              <div className="p-3 rounded-lg bg-[#e8f5f1] border border-[#b6dfd2] text-xs text-[#0b3936] font-medium">
                {banner}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Maqaa Guutuu *' : 'Display Name *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg focus:outline-none focus:border-[#0d7c66]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Lakkoofsa Bilbilaa' : 'Phone Number'}
                </label>
                {showPrivateContact ? (
                  <input
                    type="tel"
                    maxLength={30}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg focus:outline-none focus:border-[#0d7c66]"
                  />
                ) : (
                  <div className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-[#f6f8f7] text-slate-500 tabular-nums">
                    {maskPhone(form.phone)}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Teessoo / Waajjira' : 'Office / Address'}
                </label>
                {showPrivateContact ? (
                  <input
                    type="text"
                    maxLength={300}
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg focus:outline-none focus:border-[#0d7c66]"
                  />
                ) : (
                  <div className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-[#f6f8f7] text-slate-500">
                    {maskText(form.address)}
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#0b3936] text-white text-sm font-semibold rounded-xl hover:bg-[#082c29] disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {saving
                    ? isOm
                      ? 'Olkaa’aa jira...'
                      : 'Saving...'
                    : isOm
                      ? 'Odeeffannoo Admin Olkaa’i'
                      : 'Save Admin Profile'}
                </button>
              </div>
            </form>
          </div>

          {/* Admin Governance Scope & Security */}
          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white border border-[#dce4e0] rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-bold text-[#0f2422] font-heading">
                {isOm ? 'Aangoo fi Hojiilee Bulchiinsaa' : 'Governance Permissions'}
              </h4>
              <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
                <li>
                  •{' '}
                  {isOm
                    ? 'Gabaasa qabxii fi baay’ina barattootaa barsiisotaa fi faayinaansii irraa dhufu mirkaneessuu.'
                    : 'Review & approve teacher mark/count submissions and finance reports.'}
                </li>
                <li>
                  •{' '}
                  {isOm
                    ? 'Galmee barattootaa (KG-1 – Kutaa 8), barsiisotaa fi maatiif eeyyama kennuu.'
                    : 'Approve KG-1 – Grade 8 registrations and grant/revoke user or admin roles.'}
                </li>
                <li>
                  •{' '}
                  {isOm
                    ? 'Suuraalee mana barumsaa, maatiriyaalii dubbisaa fi qindaa’ina to’achuu.'
                    : 'Publish campus photos, grade learning materials, and school-wide settings.'}
                </li>
              </ul>
            </div>

            <div className="bg-white border border-[#dce4e0] rounded-xl p-5 space-y-2.5">
              <h4 className="text-sm font-bold text-[#0f2422] font-heading">
                {isOm ? 'Nageenya Eenyummaa Admin' : 'Admin Account Security'}
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                {isOm
                  ? 'Seensi Adimiinii mirkaneessa Google dhaan eegama. Namoota barbaachisoo ta’aniif aangoo Admin kennuu ykn kaasuu Kutaa Galmee fi Eeyyamaa keessatti raawwachuu dandeessu.'
                  : 'Administrator access is enforced by verified Google Authentication and Firestore role rules. Use Roles & Admissions to grant or revoke co-admin access.'}
              </p>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('policy')}
                  className="text-xs font-semibold text-[#0d7c66] hover:underline"
                >
                  {copy.policyLink} →
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Distinct Campus User Profile (Teacher, Finance Head, Parent, Student)
  return (
    <div className="max-w-4xl space-y-6">
      {isPreviewingUser && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-amber-900 leading-relaxed">
            <span className="font-semibold">
              {isOm
                ? `Ilaalcha Eenyummaa Fayyadamaa (${roleLabels[effectiveRole]})`
                : `Previewing ${roleLabels[effectiveRole]} User Profile`}
            </span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>
              {isOm
                ? 'Akkaawuntiin keessan Bulchaa ta’ee eegama.'
                : 'Your real account remains Administrator.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPreviewRole(null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b3936] text-white text-xs font-semibold hover:bg-[#082c29] transition-colors whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
            <span>{copy.backToAdmin}</span>
          </button>
        </div>
      )}

      {/* Light Campus User Identity Banner */}
      <div className="bg-white border border-[#dce4e0] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {isSafeImageDataUrl(linkedStudent?.photoDataUrl) ? (
            <img
              src={linkedStudent?.photoDataUrl}
              alt={linkedStudent?.fullName || 'Student'}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-xl object-cover border border-[#dce4e0] shrink-0"
            />
          ) : isSafeImageDataUrl(linkedTeacher?.photoDataUrl) ? (
            <img
              src={linkedTeacher?.photoDataUrl}
              alt={linkedTeacher?.fullName || 'Teacher'}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-xl object-cover border border-[#dce4e0] shrink-0"
            />
          ) : isSafeImageDataUrl(userProfile?.photoUrl) && !isPreviewingUser ? (
            <img
              src={userProfile?.photoUrl}
              alt={userProfile?.displayName || 'User'}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-xl object-cover border border-[#dce4e0] shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-xl bg-[#e8f5f1] border border-[#c3e6da] flex items-center justify-center text-lg font-bold text-[#0b3936] shrink-0">
              {displayInitials || 'GA'}
            </div>
          )}

          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#0d7c66] flex items-center gap-1.5">
              {effectiveRole === 'student' && <GraduationCap className="w-3.5 h-3.5 shrink-0" />}
              {effectiveRole === 'teacher' && <Users className="w-3.5 h-3.5 shrink-0" />}
              {effectiveRole === 'parent' && <UserCheck className="w-3.5 h-3.5 shrink-0" />}
              {effectiveRole === 'finance' && <CreditCard className="w-3.5 h-3.5 shrink-0" />}
              <span>
                {copy.userProfileLabel} · {roleLabels[effectiveRole]}
              </span>
            </div>
            <h2 className="text-xl font-bold text-[#0f2422] font-heading truncate mt-0.5">
              {isPreviewingUser
                ? effectiveRole === 'teacher' && linkedTeacher
                  ? linkedTeacher.fullName
                  : effectiveRole === 'student' && linkedStudent
                    ? linkedStudent.fullName
                    : `${roleLabels[effectiveRole]} Account`
                : userProfile?.displayName || 'Campus Member'}
            </h2>
            <div className="flex items-center gap-2 text-xs text-slate-500 truncate mt-0.5">
              <span>
                {isPreviewingUser
                  ? `${effectiveRole}.preview@gefersa.edu`
                  : showPrivateContact
                    ? userProfile?.email
                    : maskEmail(userProfile?.email)}
              </span>
              {!isPreviewingUser && (
                <button
                  type="button"
                  onClick={() => setShowPrivateContact((v) => !v)}
                  className="p-0.5 text-slate-400 hover:text-[#0b3936] rounded cursor-pointer"
                  title={showPrivateContact ? (isOm ? 'Dhoksi' : 'Hide private info') : (isOm ? 'Mul’isi' : 'Show private info')}
                  aria-label={showPrivateContact ? 'Hide private info' : 'Show private info'}
                >
                  {showPrivateContact ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
          </div>
        </div>

        {onNavigate && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(effectiveRole === 'teacher' || effectiveRole === 'finance') && (
              <button
                type="button"
                onClick={() => onNavigate('submit_report')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0d7c66] text-white text-xs font-semibold hover:bg-[#0b6855] transition-colors whitespace-nowrap"
              >
                <span>{isOm ? 'Gabaasa Adimiiniif Ergi' : 'Send Report to Admin'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {(effectiveRole === 'student' || effectiveRole === 'parent') && (
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0d7c66] text-white text-xs font-semibold hover:bg-[#0b6855] transition-colors whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{isOm ? 'Maatiriyaalii Dubbisi' : 'Learning Materials'}</span>
              </button>
            )}
            {(effectiveRole === 'finance' ||
              effectiveRole === 'parent' ||
              effectiveRole === 'student') && (
              <button
                type="button"
                onClick={() => onNavigate('payments')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#f6f8f7] border border-[#dce4e0] text-[#0f2422] text-xs font-semibold hover:bg-[#eef3f1] transition-colors whitespace-nowrap"
              >
                <CreditCard className="w-3.5 h-3.5 text-[#0d7c66]" />
                <span>{isOm ? 'Kaffaltii Manaa' : 'Fees & Payments'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Role-Linked School Record Card */}
        <div className="lg:col-span-2 bg-white border border-[#dce4e0] rounded-xl p-5 space-y-4">
          <div>
            <div className="text-[11px] font-semibold text-[#0d7c66]">
              {roleLabels[effectiveRole]}
            </div>
            <h3 className="text-sm font-bold text-[#0f2422] font-heading mt-0.5">
              {isOm ? 'Galmee Mana Barumsaa Kee' : 'School Membership Record'}
            </h3>
          </div>

          {effectiveRole === 'teacher' && (
            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-[#f0f4f2]">
                <span className="text-slate-500">{isOm ? 'Ogummaa' : 'Qualification'}</span>
                <span className="font-semibold text-[#0f2422] text-right">
                  {linkedTeacher?.qualification || (isOm ? 'Barsiisaa Sad. 1ffaa' : 'Primary Educator')}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#f0f4f2]">
                <span className="text-slate-500">{isOm ? 'Gahee' : 'Position'}</span>
                <span className="font-semibold text-[#0f2422] text-right">
                  {linkedTeacher?.position || roleLabels.teacher}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#f0f4f2]">
                <span className="text-slate-500">{isOm ? 'Kutaawwan' : 'Assigned Classes'}</span>
                <span className="font-semibold text-[#0f2422] text-right tabular-nums">
                  {teacherClasses.length > 0
                    ? teacherClasses.map((c) => c.name).join(', ')
                    : isOm
                      ? 'Kutaawwan hundaa'
                      : 'KG-1 – Grade 8'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#f0f4f2]">
                <span className="text-slate-500">{isOm ? 'Gosa Barnootaa' : 'Subjects'}</span>
                <span className="font-semibold text-[#0f2422] text-right tabular-nums">
                  {teacherSubjects.length}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-slate-500">
                  {isOm ? 'Gabaasa Ergaman' : 'Reports Sent to Admin'}
                </span>
                <span className="font-semibold text-[#0d7c66] tabular-nums">
                  {mySubmittedReportsCount}
                </span>
              </div>
            </div>
          )}

          {effectiveRole === 'student' && (
            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-[#f0f4f2]">
                <span className="text-slate-500">{isOm ? 'Lakkoofsa Eenyummaa' : 'Roll No'}</span>
                <span className="font-semibold text-[#0f2422] tabular-nums">
                  {linkedStudent?.rollNo || '—'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#f0f4f2]">
                <span className="text-slate-500">{isOm ? 'Kutaa' : 'Grade / Class'}</span>
                <span className="font-semibold text-[#0d7c66]">
                  {linkedStudent?.className || 'KG-1 – Grade 8'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#f0f4f2]">
                <span className="text-slate-500">{isOm ? 'Saala' : 'Gender'}</span>
                <span className="font-semibold text-[#0f2422]">
                  {linkedStudent?.gender || '—'}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-slate-500">{isOm ? 'Maatii / Waardiyyaa' : 'Guardian'}</span>
                <span className="font-semibold text-[#0f2422] text-right">
                  {linkedStudent?.parentName || '—'}
                </span>
              </div>
            </div>
          )}

          {effectiveRole === 'parent' && (
            <div className="space-y-3 text-xs">
              <div className="text-slate-600">
                {isOm
                  ? 'Barattoota mana barumsaa kana keessatti isiniin walqabatan:'
                  : 'Students linked to your parent account:'}
              </div>
              {linkedChildren.length === 0 ? (
                <div className="text-slate-500 py-2">
                  {isOm
                    ? 'Barataan ammaaf isiniin walqabate hin argamne.'
                    : 'No linked student profile matched yet.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {linkedChildren.map((child) => (
                    <div
                      key={child.id}
                      className="p-2.5 rounded-lg bg-[#f6f8f7] border border-[#e2e8e5]"
                    >
                      <div className="font-semibold text-[#0f2422]">{child.fullName}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        {child.className || child.classId} · Roll #{child.rollNo}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {effectiveRole === 'finance' && (
            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-[#f0f4f2]">
                <span className="text-slate-500">{isOm ? 'Gahee' : 'Office Scope'}</span>
                <span className="font-semibold text-[#0f2422] text-right">
                  {isOm ? 'Mirkaneessa Kaffaltii' : 'Fee Verification'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#f0f4f2]">
                <span className="text-slate-500">
                  {isOm ? 'Kaffaltii Mirkaneessa Eegaa' : 'Pending Verification'}
                </span>
                <span className="font-semibold text-amber-700 tabular-nums">
                  {pendingPaymentReviewsCount}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-slate-500">
                  {isOm ? 'Karaalee Kaffaltii' : 'Supported Channels'}
                </span>
                <span className="font-semibold text-[#0f2422] text-right">
                  Telebirr · CBE Birr
                </span>
              </div>
            </div>
          )}
        </div>

        {/* User Personal Contact Settings & Security */}
        <div className="lg:col-span-3 space-y-5">
          <div className="bg-white border border-[#dce4e0] rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#0d7c66]">{copy.userProfileLabel}</div>
                <h3 className="text-base font-bold text-[#0f2422] font-heading mt-0.5">
                  {isOm ? 'Odeeffannoo Dhuunfaa Koo' : 'Personal Contact Information'}
                </h3>
              </div>
              {!isPreviewingUser && (
                <button
                  type="button"
                  onClick={() => setShowPrivateContact((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#dce4e0] text-xs font-semibold text-[#0b3936] hover:bg-[#f4f9f6] shrink-0 cursor-pointer"
                >
                  {showPrivateContact ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>
                    {showPrivateContact
                      ? isOm ? 'Dhoksi' : 'Hide'
                      : isOm ? 'Mul’isi / Sirreessi' : 'Show / Edit'}
                  </span>
                </button>
              )}
            </div>

            {banner && (
              <div className="p-3 rounded-lg bg-[#e8f5f1] border border-[#b6dfd2] text-xs text-[#0b3936] font-medium">
                {banner}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Maqaa Guutuu *' : 'Display Name *'}
                </label>
                <input
                  type="text"
                  required
                  disabled={isPreviewingUser}
                  maxLength={120}
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Lakkoofsa Bilbilaa' : 'Phone Number'}
                </label>
                {showPrivateContact && !isPreviewingUser ? (
                  <input
                    type="tel"
                    maxLength={30}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                ) : (
                  <div className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-slate-50 text-slate-500 tabular-nums">
                    {isPreviewingUser ? '••••••' : maskPhone(form.phone)}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Teessoo' : 'Address'}
                </label>
                {showPrivateContact && !isPreviewingUser ? (
                  <input
                    type="text"
                    maxLength={300}
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                ) : (
                  <div className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-slate-50 text-slate-500">
                    {isPreviewingUser ? '••••••••••' : maskText(form.address)}
                  </div>
                )}
              </div>

              {!isPreviewingUser ? (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#0d7c66] text-white text-sm font-semibold rounded-xl hover:bg-[#0b6855] disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {saving
                      ? isOm
                        ? 'Olkaa’aa jira...'
                        : 'Saving...'
                      : isOm
                        ? 'Eenyummaa Olkaa’i'
                        : 'Save User Profile'}
                  </button>
                </div>
              ) : (
                <div className="text-xs text-slate-500">
                  {isOm
                    ? 'Yeroo ilaalcha fayyadamaa keessa jirtanitti odeeffannoon admin akka hin jijjiiramne cufameera.'
                    : 'Profile editing is disabled while previewing a campus user role so your Admin details stay separate.'}
                </div>
              )}
            </form>
          </div>

          <div className="bg-white border border-[#dce4e0] rounded-xl p-5 space-y-2.5">
            <h4 className="text-sm font-bold text-[#0f2422] font-heading">
              {isOm ? 'Nageenya Akkaawuntii' : 'Member Account Security'}
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              {isOm
                ? 'Seensi keessan Google Authentication mirkanaa’aa ta’een eegama. Gahee ykn kutaa jijjiiruuf bulchiinsa mana barumsaa qunnamaa.'
                : 'Your Gefersa Academy member sign-in is protected by verified Google Authentication. Contact school administration if your assigned grade or role needs updating.'}
            </p>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('policy')}
                className="text-xs font-semibold text-[#0d7c66] hover:underline"
              >
                {copy.policyLink} →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
