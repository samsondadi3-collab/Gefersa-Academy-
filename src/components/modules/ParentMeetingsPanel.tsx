import React, { useMemo, useState } from 'react';
import { CalendarClock, Check, Plus, X } from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';

export const PTM_PREFIX = '[PTM] ';
const PTM_REQUEST_TYPE = 'PT Meeting';

interface MeetingPayload {
  teacherName: string;
  studentName: string;
  preferredDate: string;
  preferredTime: string;
  topic: string;
}

function parseMeetingPayload(desc: string): MeetingPayload {
  try {
    const parsed = JSON.parse(desc) as Partial<MeetingPayload>;
    return {
      teacherName: parsed.teacherName || 'Homeroom Teacher',
      studentName: parsed.studentName || '',
      preferredDate: parsed.preferredDate || '',
      preferredTime: parsed.preferredTime || '',
      topic: parsed.topic || desc,
    };
  } catch {
    return {
      teacherName: 'Homeroom Teacher',
      studentName: '',
      preferredDate: '',
      preferredTime: '',
      topic: desc,
    };
  }
}

export function ParentMeetingsPanel() {
  const { user, userProfile, effectiveRole, language } = useAuth();
  const { supportRequests, documents, teachers, students } = useSchoolData();
  const isOm = language === 'om';
  const isAdminRole = effectiveRole === 'admin';
  const isParentRole = effectiveRole === 'parent';
  const isTeacherRole = effectiveRole === 'teacher';

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [replyNotes, setReplyNotes] = useState<Record<string, string>>({});
  const [form, setForm] = useState({
    teacherName: teachers[0]?.fullName || 'Homeroom Teacher',
    studentName: '',
    preferredDate: new Date().toISOString().slice(0, 10),
    preferredTime: '10:00',
    topic: '',
  });

  const parentChildren = useMemo(() => {
    if (!user?.uid) return [];
    const email = (userProfile?.email || user.email || '').toLowerCase();
    return students.filter(
      (s) => s.parentUid === user.uid || (email && (s.parentEmail || '').toLowerCase() === email)
    );
  }, [students, user?.uid, userProfile?.email, user?.email]);

  const meetingRequests = useMemo(() => {
    return supportRequests
      .filter((r) => r.requestType === PTM_REQUEST_TYPE)
      .filter((r) => (isAdminRole ? true : r.createdBy === user?.uid))
      .map((r) => ({ ...r, payload: parseMeetingPayload(r.description) }));
  }, [supportRequests, isAdminRole, user?.uid]);

  // Teachers see confirmed meeting schedule entries (without parent private phone/email)
  const confirmedMeetings = useMemo(() => {
    return documents
      .filter((d) => d.title.startsWith(PTM_PREFIX))
      .map((d) => {
        let p: Partial<MeetingPayload & { parentName: string; decision: string }> = {};
        try {
          p = d.contentBody ? JSON.parse(d.contentBody) : {};
        } catch {
          p = {};
        }
        return {
          id: d.id,
          parentName: p.parentName || 'Parent',
          teacherName: p.teacherName || 'Teacher',
          studentName: p.studentName || '',
          preferredDate: p.preferredDate || '',
          preferredTime: p.preferredTime || '',
          topic: p.topic || d.description || '',
        };
      });
  }, [documents]);

  const handleBookMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !form.topic.trim()) return;
    setSaving(true);
    setBanner(null);
    const chosenStudent = form.studentName || parentChildren[0]?.fullName || 'Student';
    try {
      const description = JSON.stringify({
        teacherName: form.teacherName.slice(0, 100),
        studentName: chosenStudent.slice(0, 120),
        preferredDate: form.preferredDate,
        preferredTime: form.preferredTime,
        topic: form.topic.trim().slice(0, 400),
      }).slice(0, 1500);

      await setDoc(doc(db, 'support_requests', generateDocId('ptm')), {
        name: (userProfile?.displayName || 'Parent').slice(0, 120),
        email: (userProfile?.email || user.email || 'parent@gefersa.edu').slice(0, 200),
        requestType: PTM_REQUEST_TYPE,
        studentName: chosenStudent.slice(0, 180),
        description,
        status: 'open',
        senderRole: isAdminRole ? 'admin' : 'parent',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setModalOpen(false);
      setForm({
        teacherName: teachers[0]?.fullName || 'Homeroom Teacher',
        studentName: '',
        preferredDate: new Date().toISOString().slice(0, 10),
        preferredTime: '10:00',
        topic: '',
      });
      setBanner(
        isOm
          ? 'Gaaffiin beellama maatii fi barsiisaa ergameera.'
          : 'Meeting request submitted. You will be notified once confirmed.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'support_requests/pt_meeting');
    } finally {
      setSaving(false);
    }
  };

  const handleDecision = async (
    req: (typeof meetingRequests)[number],
    decision: 'Confirmed' | 'Reschedule'
  ) => {
    if (!user || !isAdminRole) return;
    const note = (replyNotes[req.id] || '').trim();
    try {
      await updateDoc(doc(db, 'support_requests', req.id), {
        status: 'reviewed',
        adminReply: `${decision}${note ? `: ${note}` : ''}`.slice(0, 1000),
      });
      if (decision === 'Confirmed') {
        // Post non-sensitive schedule summary so assigned teacher sees confirmed slot
        await setDoc(doc(db, 'documents', generateDocId('ptm')), {
          title: `${PTM_PREFIX}${req.payload.teacherName} · ${req.payload.preferredDate}`.slice(0, 140),
          category: 'Form',
          description: `Meeting confirmed for ${req.payload.studentName} (${req.payload.preferredDate} ${req.payload.preferredTime})`.slice(0, 600),
          contentBody: JSON.stringify({
            parentName: req.name,
            teacherName: req.payload.teacherName,
            studentName: req.payload.studentName,
            preferredDate: req.payload.preferredDate,
            preferredTime: req.payload.preferredTime,
            topic: req.payload.topic,
            decision,
          }),
          authorName: (userProfile?.displayName || 'Admin').slice(0, 120),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setBanner(
        isOm ? `Beellamni "${decision}" jedhamee galmaa’eera.` : `Meeting marked ${decision}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `support_requests/${req.id}`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#dce4e0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <CalendarClock className="w-4 h-4 text-[#0d7c66]" />
          <span className="font-semibold text-[#0b3936]">
            {isOm ? 'Beellama Maatii fi Barsiisaa' : 'Parent–Teacher Meetings'}
          </span>
        </div>
        {(isParentRole || isAdminRole) && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0b6855] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {isOm ? 'Beellama Qabadhu' : 'Book Meeting'}
          </button>
        )}
      </div>

      {banner && (
        <div className="p-3 rounded-lg bg-[#e8f5f1] border border-[#b6dfd2] text-xs font-medium text-[#0b3936]">
          {banner}
        </div>
      )}

      {!isTeacherRole && (
        <div className="bg-white border border-[#dce4e0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#dce4e0] bg-[#f8fbf9] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">{isOm ? 'Maatii & Barataa' : 'Parent & Student'}</th>
                  <th className="py-3 px-4">{isOm ? 'Barsiisaa' : 'Teacher'}</th>
                  <th className="py-3 px-4">{isOm ? 'Guyyaa & Sa’aatii' : 'Date & Time'}</th>
                  <th className="py-3 px-4">{isOm ? 'Mata-duree' : 'Topic'}</th>
                  <th className="py-3 px-4">{isOm ? 'Haala' : 'Status'}</th>
                  {isAdminRole && <th className="py-3 px-4 text-right">{isOm ? 'Gocha' : 'Actions'}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {meetingRequests.length === 0 ? (
                  <tr>
                    <td colSpan={isAdminRole ? 6 : 5} className="py-8 text-center text-slate-500">
                      {isOm ? 'Gaaffiin beellamaa ammaaf hin jiru.' : 'No meeting requests yet.'}
                    </td>
                  </tr>
                ) : (
                  meetingRequests.map((req) => (
                    <tr key={req.id}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0f2422]">{req.name}</div>
                        <div className="text-[11px] text-slate-500">{req.payload.studentName}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{req.payload.teacherName}</td>
                      <td className="py-3 px-4 tabular-nums text-slate-700">
                        {req.payload.preferredDate} · {req.payload.preferredTime}
                      </td>
                      <td className="py-3 px-4 text-slate-700 max-w-xs">{req.payload.topic}</td>
                      <td className="py-3 px-4">
                        {req.status === 'reviewed' ? (
                          <span className="font-semibold text-emerald-700">
                            {req.adminReply || 'Confirmed'}
                          </span>
                        ) : (
                          <span className="font-semibold text-amber-700">
                            {isOm ? 'Eegamaa Jira' : 'Pending'}
                          </span>
                        )}
                      </td>
                      {isAdminRole && (
                        <td className="py-3 px-4 text-right">
                          {req.status === 'open' ? (
                            <div className="flex flex-col sm:flex-row items-end sm:items-center justify-end gap-1.5">
                              <input
                                type="text"
                                value={replyNotes[req.id] || ''}
                                onChange={(e) =>
                                  setReplyNotes({ ...replyNotes, [req.id]: e.target.value })
                                }
                                placeholder={isOm ? 'Kutaa/yaada...' : 'Room/note...'}
                                className="px-2 py-1 text-[11px] border border-slate-200 rounded-md w-28"
                              />
                              <button
                                type="button"
                                onClick={() => handleDecision(req, 'Confirmed')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                {isOm ? 'Mirkaneessi' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDecision(req, 'Reschedule')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold hover:bg-amber-100 cursor-pointer"
                              >
                                {isOm ? 'Yeroo Jijjiiri' : 'Reschedule'}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isTeacherRole && (
        <div className="bg-white border border-[#dce4e0] rounded-xl p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#0f2422] font-heading">
            {isOm ? 'Beellamaalee Mirkanaa’an' : 'Confirmed Meeting Schedule'}
          </h4>
          {confirmedMeetings.length === 0 ? (
            <p className="text-xs text-slate-500">
              {isOm ? 'Beellamni mirkanaa’e hin jiru.' : 'No confirmed parent-teacher meetings yet.'}
            </p>
          ) : (
            <div className="space-y-2">
              {confirmedMeetings.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-lg bg-[#f8fbf9] border border-[#dce4e0] flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#0b3936]">
                      {m.parentName} — {m.studentName}
                    </div>
                    <div className="text-slate-600 mt-0.5">{m.topic}</div>
                  </div>
                  <div className="text-right tabular-nums text-slate-600">
                    <div className="font-semibold text-[#0d7c66]">
                      {m.preferredDate} · {m.preferredTime}
                    </div>
                    <div>{m.teacherName}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0f2422] font-heading">
                {isOm ? 'Beellama Maatii fi Barsiisaa Qabadhu' : 'Book Parent–Teacher Meeting'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleBookMeeting} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Barsiisaa' : 'Teacher'}
                </label>
                <select
                  value={form.teacherName}
                  onChange={(e) => setForm({ ...form, teacherName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Homeroom Teacher">
                    {isOm ? 'Barsiisaa Kutaa (Homeroom)' : 'Homeroom Teacher'}
                  </option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.fullName}>
                      {t.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Maqaa Barataa' : 'Student Name'}
                </label>
                {parentChildren.length > 0 ? (
                  <select
                    value={form.studentName || parentChildren[0].fullName}
                    onChange={(e) => setForm({ ...form, studentName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {parentChildren.map((c) => (
                      <option key={c.id} value={c.fullName}>
                        {c.fullName} ({c.className || c.classId})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={form.studentName}
                    onChange={(e) => setForm({ ...form, studentName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {isOm ? 'Guyyaa Filatame' : 'Preferred Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={form.preferredDate}
                    onChange={(e) => setForm({ ...form, preferredDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {isOm ? 'Sa’aatii' : 'Preferred Time'}
                  </label>
                  <input
                    type="time"
                    required
                    value={form.preferredTime}
                    onChange={(e) => setForm({ ...form, preferredTime: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Mata-duree Marii *' : 'Discussion Topic *'}
                </label>
                <textarea
                  required
                  rows={3}
                  maxLength={400}
                  value={form.topic}
                  onChange={(e) => setForm({ ...form, topic: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  {isOm ? 'Dhiisi' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0d7c66] rounded-lg hover:bg-[#0b6855] disabled:opacity-50"
                >
                  {saving ? '...' : isOm ? 'Beellama Ergi' : 'Request Meeting'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
