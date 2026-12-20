import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { downloadExcelWorkbook } from '../../lib/excelTemplates';
import { maskPhone } from '../../lib/privacyUtils';

export function FeeOverduePanel() {
  const { user, effectiveRole, language, settings } = useAuth();
  const { payments, students, classes } = useSchoolData();
  const isOm = language === 'om';
  const canManage = effectiveRole === 'admin' || effectiveRole === 'finance';

  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'partial' | 'rejected'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [customNote, setCustomNote] = useState('');

  const overdueRows = useMemo(() => {
    const studentMap = new Map(students.map((s) => [s.id, s]));
    return payments
      .filter((p) => p.status === 'unpaid' || p.status === 'partial' || p.status === 'rejected')
      .filter((p) => (classFilter === 'all' ? true : p.classId === classFilter))
      .filter((p) => (statusFilter === 'all' ? true : p.status === statusFilter))
      .map((p) => {
        const st = studentMap.get(p.studentId);
        return {
          id: p.id,
          studentId: p.studentId,
          studentName: p.studentName || st?.fullName || 'Student',
          rollNo: p.rollNo || st?.rollNo || '',
          className: p.className || st?.className || p.classId,
          parentName: p.parentName || st?.parentName || 'Parent',
          parentPhone: st?.parentPhone || st?.phone || '',
          title: p.title,
          period: [p.billingMonth, p.semester, p.academicYear].filter(Boolean).join(' · '),
          amount: Number(p.amount) || 0,
          status: p.status,
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [payments, students, classFilter, statusFilter]);

  const totals = useMemo(() => {
    const totalDue = overdueRows.reduce((s, r) => s + r.amount, 0);
    const uniqueStudents = new Set(overdueRows.map((r) => r.studentId)).size;
    const partialCount = overdueRows.filter((r) => r.status === 'partial').length;
    const rejectedCount = overdueRows.filter((r) => r.status === 'rejected').length;
    return { totalDue, uniqueStudents, partialCount, rejectedCount };
  }, [overdueRows]);

  const toggleAll = () => {
    if (selectedIds.length === overdueRows.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(overdueRows.map((r) => r.id));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSendReminders = async () => {
    if (!user || !canManage || selectedIds.length === 0) return;
    const chosen = overdueRows.filter((r) => selectedIds.includes(r.id));
    const phones = Array.from(new Set(chosen.map((r) => r.parentPhone.trim()).filter(Boolean)));
    if (phones.length === 0) {
      setFeedback({
        type: 'error',
        text: isOm
          ? 'Barattoota filataman keessaa lakkoofsi bilbilaa maatii hin argamne.'
          : 'No parent phone numbers found for the selected overdue records.',
      });
      return;
    }

    const schoolName = settings?.schoolName || 'Gefersa Academy';
    const messageText = customNote.trim()
      ? customNote.trim()
      : isOm
        ? `Maatii kabajamoo, kaffaltiin barumsaa ${schoolName} yeroon isaa gahe/darbe akka jiru yaadachiisna. Maaloo waajjira faayinaansii qunnamaa ykn nagahee portal irratti ergaa. Galatoomaa.`
        : `Dear Parent, this is a friendly reminder from ${schoolName} that a tuition fee balance is pending. Please settle at the finance office or upload your transfer slip on the portal. Thank you.`;

    setSending(true);
    setFeedback(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/sms/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          recipients: phones,
          message: messageText,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        sent?: number;
        failed?: number;
        skippedCooldown?: number;
        skippedDuplicate?: number;
        skippedInvalid?: number;
        dailyRemaining?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setFeedback({
          type: 'error',
          text: data.error || (isOm ? 'SMS erguun hin milkoofne.' : 'Failed to send SMS reminders.'),
        });
      } else {
        setFeedback({
          type: 'success',
          text: isOm
            ? `SMS ergame: ${data.sent ?? 0} · Kufaa: ${data.failed ?? 0} · Cooldown/Dedupe: ${(data.skippedCooldown ?? 0) + (data.skippedDuplicate ?? 0)} · Kan guyyaa hafe: ${data.dailyRemaining ?? '—'}`
            : `Sent: ${data.sent ?? 0} · Failed: ${data.failed ?? 0} · Skipped (cooldown/dup/invalid): ${(data.skippedCooldown ?? 0) + (data.skippedDuplicate ?? 0) + (data.skippedInvalid ?? 0)} · Daily quota left: ${data.dailyRemaining ?? '—'}`,
        });
        setSelectedIds([]);
      }
    } catch {
      setFeedback({
        type: 'error',
        text: isOm ? 'Walqunnamtiin sarvara SMS addaan cite.' : 'Could not reach SMS server.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleExportExcel = () => {
    downloadExcelWorkbook({
      filename: 'gefersa_overdue_fees.xls',
      sheetName: 'Overdue Fees',
      title: `${settings?.schoolName || 'Gefersa Academy'} — Overdue & Unpaid Tuition Report`,
      headers: ['Roll No', 'Student', 'Class', 'Parent', 'Phone', 'Fee Title', 'Period', 'Amount (ETB)', 'Status'],
      rows: overdueRows.map((r) => [
        r.rollNo,
        r.studentName,
        r.className,
        r.parentName,
        r.parentPhone,
        r.title,
        r.period,
        r.amount,
        r.status,
      ]),
    });
  };

  if (!canManage) return null;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {isOm ? 'Barattoota Hin Kaffalin' : 'Overdue Students'}
          </div>
          <div className="text-2xl font-bold text-[#0f2422] font-heading tabular-nums mt-1">
            {totals.uniqueStudents}
          </div>
        </div>
        <div className="bg-white border border-rose-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
            {isOm ? 'Hanga Hafe (ETB)' : 'Total Pending (ETB)'}
          </div>
          <div className="text-2xl font-bold text-rose-700 font-heading tabular-nums mt-1">
            {totals.totalDue.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-amber-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
            {isOm ? 'Kaffaltii Hir’uu' : 'Partial Payments'}
          </div>
          <div className="text-2xl font-bold text-amber-700 font-heading tabular-nums mt-1">
            {totals.partialCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {isOm ? 'Nagahee Deebi’e' : 'Rejected Slips'}
          </div>
          <div className="text-2xl font-bold text-slate-800 font-heading tabular-nums mt-1">
            {totals.rejectedCount}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="bg-white border border-[#dce4e0] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
            >
              <option value="all">{isOm ? 'Kutaa Hunda' : 'All Grades'}</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'unpaid' | 'partial' | 'rejected')
              }
              className="px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
            >
              <option value="all">{isOm ? 'Haala Hunda' : 'All Overdue'}</option>
              <option value="unpaid">{isOm ? 'Hin Kaffalamne' : 'Unpaid'}</option>
              <option value="partial">{isOm ? 'Hir’uu' : 'Partial'}</option>
              <option value="rejected">{isOm ? 'Deebi’e' : 'Rejected'}</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dce4e0] text-xs font-semibold text-[#0b3936] hover:bg-[#f4f9f6] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              disabled={sending || selectedIds.length === 0}
              onClick={handleSendReminders}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0d7c66] text-white text-xs font-semibold hover:bg-[#0b6855] disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {sending
                ? isOm ? 'Ergaa jira...' : 'Sending...'
                : isOm
                  ? `SMS Ergi (${selectedIds.length})`
                  : `Send SMS (${selectedIds.length})`}
            </button>
          </div>
        </div>

        <input
          type="text"
          maxLength={320}
          value={customNote}
          onChange={(e) => setCustomNote(e.target.value)}
          placeholder={
            isOm
              ? 'Ergaa SMS dabalataa (duwwaa yoo dhiifte ergaa yaadachiisaa ofumaa fayyadama)...'
              : 'Optional custom SMS reminder text (leave blank for standard bilingual reminder)...'
          }
          className="w-full px-3 py-2 text-xs border border-[#dce4e0] rounded-lg focus:outline-none focus:border-[#0d7c66]"
        />
      </div>

      <div className="bg-white border border-[#dce4e0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#dce4e0] bg-[#f8fbf9] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={overdueRows.length > 0 && selectedIds.length === overdueRows.length}
                    onChange={toggleAll}
                    className="rounded border-slate-300 text-[#0d7c66]"
                  />
                </th>
                <th className="py-3 px-4">{isOm ? 'Barataa & Maatii' : 'Student & Parent'}</th>
                <th className="py-3 px-4">{isOm ? 'Kutaa' : 'Grade'}</th>
                <th className="py-3 px-4">{isOm ? 'Yeroo & Kaffaltii' : 'Fee & Period'}</th>
                <th className="py-3 px-4">{isOm ? 'Hanga (ETB)' : 'Amount (ETB)'}</th>
                <th className="py-3 px-4">{isOm ? 'Bilbila' : 'Phone'}</th>
                <th className="py-3 px-4">{isOm ? 'Haala' : 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {overdueRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 text-sm">
                    {isOm ? 'Kaffaltiin hafe hin jiru.' : 'No overdue tuition records found.'}
                  </td>
                </tr>
              ) : (
                overdueRows.map((r) => (
                  <tr key={r.id} className="hover:bg-[#f8fbf9]">
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(r.id)}
                        onChange={() => toggleOne(r.id)}
                        className="rounded border-slate-300 text-[#0d7c66]"
                      />
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0f2422]">{r.studentName}</div>
                      <div className="text-[11px] text-slate-500">{r.parentName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-[#0b3936]">{r.className}</td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-medium text-slate-800">{r.title}</div>
                      <div className="text-[11px] text-slate-500">{r.period || '—'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-bold text-rose-700 tabular-nums">
                      {r.amount.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                      {maskPhone(r.parentPhone)}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold capitalize">
                      <span
                        className={
                          r.status === 'rejected'
                            ? 'text-rose-700'
                            : r.status === 'partial'
                              ? 'text-amber-700'
                              : 'text-slate-700'
                        }
                      >
                        {r.status === 'unpaid'
                          ? isOm ? 'Hin Kaffalamne' : 'Unpaid'
                          : r.status === 'partial'
                            ? isOm ? 'Hir’uu' : 'Partial'
                            : isOm ? 'Deebi’e' : 'Rejected'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
