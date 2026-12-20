import React, { useMemo, useState } from 'react';
import { CalendarCheck2, Check, Plus, X } from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';

const LEAVE_REQUEST_TYPE = 'Staff Leave';

interface LeavePayload {
  leaveType: string;
  fromDate: string;
  toDate: string;
  reason: string;
}

function parseLeavePayload(desc: string): LeavePayload {
  try {
    const parsed = JSON.parse(desc) as Partial<LeavePayload>;
    return {
      leaveType: parsed.leaveType || 'Personal',
      fromDate: parsed.fromDate || '',
      toDate: parsed.toDate || '',
      reason: parsed.reason || desc,
    };
  } catch {
    return { leaveType: 'Personal', fromDate: '', toDate: '', reason: desc };
  }
}

export function StaffLeavePanel() {
  const { user, userProfile, effectiveRole, language } = useAuth();
  const { supportRequests } = useSchoolData();
  const isOm = language === 'om';
  const isAdminRole = effectiveRole === 'admin';
  const canRequest = effectiveRole === 'teacher' || effectiveRole === 'finance' || isAdminRole;

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [replyNotes, setReplyNotes] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [form, setForm] = useState({
    leaveType: 'Sick Leave',
    fromDate: new Date().toISOString().slice(0, 10),
    toDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });

  const leaveRequests = useMemo(() => {
    return supportRequests
      .filter((r) => r.requestType === LEAVE_REQUEST_TYPE)
      .filter((r) => (isAdminRole ? true : r.createdBy === user?.uid))
      .map((r) => ({
        ...r,
        payload: parseLeavePayload(r.description),
      }));
  }, [supportRequests, isAdminRole, user?.uid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canRequest || !form.reason.trim()) return;
    setSaving(true);
    setBanner(null);
    try {
      const description = JSON.stringify({
        leaveType: form.leaveType,
        fromDate: form.fromDate,
        toDate: form.toDate,
        reason: form.reason.trim().slice(0, 500),
      }).slice(0, 1500);

      await setDoc(doc(db, 'support_requests', generateDocId('slv')), {
        name: (userProfile?.displayName || 'Staff Member').slice(0, 120),
        email: (userProfile?.email || user.email || 'staff@gefersa.edu').slice(0, 200),
        requestType: LEAVE_REQUEST_TYPE,
        description,
        status: 'open',
        senderRole:
          effectiveRole === 'finance' ? 'finance' : effectiveRole === 'admin' ? 'admin' : 'teacher',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setModalOpen(false);
      setForm({
        leaveType: 'Sick Leave',
        fromDate: new Date().toISOString().slice(0, 10),
        toDate: new Date().toISOString().slice(0, 10),
        reason: '',
      });
      setBanner(
        isOm
          ? 'Gaaffiin boqonnaa kee Adminf ergameera.'
          : 'Your leave request has been submitted for Admin review.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'support_requests/staff_leave');
    } finally {
      setSaving(false);
    }
  };

  const handleDecision = async (reqId: string, decision: 'Approved' | 'Rejected') => {
    if (!isAdminRole) return;
    const note = (replyNotes[reqId] || '').trim();
    try {
      await updateDoc(doc(db, 'support_requests', reqId), {
        status: 'reviewed',
        adminReply: `${decision}${note ? `: ${note}` : ''}`.slice(0, 1000),
      });
      setBanner(
        isOm ? `Gaaffiin boqonnaa "${decision}" ta’eera.` : `Leave request marked ${decision}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `support_requests/${reqId}`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#dce4e0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-slate-700">
          <CalendarCheck2 className="w-4 h-4 text-[#0d7c66]" />
          <span className="font-semibold text-[#0b3936]">
            {isOm ? 'Gaaffii Boqonnaa Hojjettootaa' : 'Staff Leave Requests'}
          </span>
          <span className="text-xs text-slate-500 tabular-nums">({leaveRequests.length})</span>
        </div>
        {canRequest && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0b6855] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {isOm ? 'Gaaffii Boqonnaa Ergi' : 'Request Leave'}
          </button>
        )}
      </div>

      {banner && (
        <div className="p-3 rounded-lg bg-[#e8f5f1] border border-[#b6dfd2] text-xs font-medium text-[#0b3936]">
          {banner}
        </div>
      )}

      <div className="bg-white border border-[#dce4e0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#dce4e0] bg-[#f8fbf9] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">{isOm ? 'Hojjetaa' : 'Staff Member'}</th>
                <th className="py-3 px-4">{isOm ? 'Gosa & Guyyaa' : 'Type & Dates'}</th>
                <th className="py-3 px-4">{isOm ? 'Sababa' : 'Reason'}</th>
                <th className="py-3 px-4">{isOm ? 'Haala / Murtii' : 'Status / Decision'}</th>
                {isAdminRole && <th className="py-3 px-4 text-right">{isOm ? 'Gocha' : 'Actions'}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {leaveRequests.length === 0 ? (
                <tr>
                  <td colSpan={isAdminRole ? 5 : 4} className="py-10 text-center text-slate-500">
                    {isOm ? 'Gaaffiin boqonnaa ammaaf hin jiru.' : 'No staff leave requests yet.'}
                  </td>
                </tr>
              ) : (
                leaveRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-[#f8fbf9]">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0f2422]">{req.name}</div>
                      <div className="text-[11px] text-slate-500 capitalize">{req.senderRole || 'staff'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#0b3936]">{req.payload.leaveType}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {req.payload.fromDate} → {req.payload.toDate}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-xs">{req.payload.reason}</td>
                    <td className="py-3 px-4">
                      {req.status === 'reviewed' ? (
                        <span
                          className={`font-semibold ${
                            (req.adminReply || '').startsWith('Rejected')
                              ? 'text-rose-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {req.adminReply || 'Reviewed'}
                        </span>
                      ) : (
                        <span className="font-semibold text-amber-700">
                          {isOm ? 'Eegamaa Jira' : 'Pending Review'}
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
                              placeholder={isOm ? 'Yaada...' : 'Note...'}
                              className="px-2 py-1 text-[11px] border border-slate-200 rounded-md w-28"
                            />
                            <button
                              type="button"
                              onClick={() => handleDecision(req.id, 'Approved')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              {isOm ? 'Mirkaneessi' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDecision(req.id, 'Rejected')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold hover:bg-rose-100 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                              {isOm ? 'Didi' : 'Reject'}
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0f2422] font-heading">
                {isOm ? 'Gaaffii Boqonnaa Haaraa' : 'Submit Leave Request'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Gosa Boqonnaa' : 'Leave Type'}
                </label>
                <select
                  value={form.leaveType}
                  onChange={(e) => setForm({ ...form, leaveType: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Sick Leave">{isOm ? 'Boqonnaa Dhukkubaa' : 'Sick Leave'}</option>
                  <option value="Personal Leave">{isOm ? 'Dhimma Dhuunfaa' : 'Personal Leave'}</option>
                  <option value="Family Emergency">{isOm ? 'Balaa/Rakkina Maatii' : 'Family Emergency'}</option>
                  <option value="Official Duty">{isOm ? 'Hojii Mootummaa/Alaa' : 'Official Duty'}</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {isOm ? 'Irraa' : 'From'}
                  </label>
                  <input
                    type="date"
                    required
                    value={form.fromDate}
                    onChange={(e) => setForm({ ...form, fromDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {isOm ? 'Hanga' : 'To'}
                  </label>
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
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Sababa *' : 'Reason *'}
                </label>
                <textarea
                  required
                  rows={3}
                  maxLength={500}
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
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
                  {saving ? '...' : isOm ? 'Ergi' : 'Submit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
