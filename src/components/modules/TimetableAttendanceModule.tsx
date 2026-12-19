import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Download, MessageSquare, Printer, Save, X } from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { downloadExcelWorkbook } from '../../lib/excelTemplates';
import { ensurePrimaryClassInFirestore } from '../../lib/seedData';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import type { DayOfWeek, TimetableSlot } from '../../types/school';

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DEFAULT_SESSIONS = [
  { index: 0, name: 'Period 1', label: '08:00 - 08:45', isBreak: false },
  { index: 1, name: 'Period 2', label: '08:50 - 09:35', isBreak: false },
  { index: 2, name: 'Morning Break', label: '09:35 - 10:00', isBreak: true },
  { index: 3, name: 'Period 3', label: '10:00 - 10:45', isBreak: false },
  { index: 4, name: 'Period 4', label: '10:50 - 11:35', isBreak: false },
  { index: 5, name: 'Period 5', label: '11:40 - 12:25', isBreak: false },
  { index: 6, name: 'Period 6', label: '13:30 - 14:15', isBreak: false },
  { index: 7, name: 'Period 7', label: '14:20 - 15:05', isBreak: false },
];

export function TimetableModule() {
  const { effectiveRole } = useAuth();
  const { classes, subjects, teachers, timetable, workingHours } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';

  const sessions = useMemo(() => {
    if (workingHours.length === 0) return DEFAULT_SESSIONS;
    return workingHours.slice(0, 13).map((wh, idx) => ({
      index: idx,
      name: wh.hourName,
      label: `${wh.beginTime} - ${wh.endTime}`,
      isBreak: wh.type === 'break',
    }));
  }, [workingHours]);

  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || '');
  const [editingCell, setEditingCell] = useState<{ day: DayOfWeek; sessionIndex: number } | null>(null);
  const [cellForm, setCellForm] = useState({
    isBreak: false,
    sessionLabel: '',
    subjectId: '',
    teacherId: '',
  });
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!selectedClassId && classes.length > 0) {
      setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId]);

  const classSlots = useMemo(
    () => timetable.filter((t) => t.classId === selectedClassId),
    [timetable, selectedClassId]
  );

  const classSubjects = useMemo(
    () => subjects.filter((s) => s.classId === selectedClassId),
    [subjects, selectedClassId]
  );

  const openCellEditor = (day: DayOfWeek, sessionIndex: number) => {
    if (!canEdit || !selectedClassId) return;
    const existing = classSlots.find((s) => s.day === day && s.sessionIndex === sessionIndex);
    const sessionRow = sessions[sessionIndex];
    setConflictWarning(null);
    setCellForm({
      isBreak: existing?.isBreak ?? sessionRow?.isBreak ?? false,
      sessionLabel: existing?.sessionLabel || sessionRow?.label || '',
      subjectId: existing?.subjectId || classSubjects[0]?.id || '',
      teacherId: existing?.teacherId || classSubjects[0]?.teacherId || teachers[0]?.id || '',
    });
    setEditingCell({ day, sessionIndex });
  };

  const checkTeacherConflict = (teacherId: string, day: DayOfWeek, sessionIndex: number): TimetableSlot | undefined => {
    if (!teacherId) return undefined;
    return timetable.find(
      (slot) =>
        !slot.isBreak &&
        slot.teacherId === teacherId &&
        slot.day === day &&
        slot.sessionIndex === sessionIndex &&
        slot.classId !== selectedClassId
    );
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCell || !selectedClassId) return;

    if (!cellForm.isBreak && cellForm.teacherId) {
      const conflict = checkTeacherConflict(cellForm.teacherId, editingCell.day, editingCell.sessionIndex);
      if (conflict) {
        const conflictClass = classes.find((c) => c.id === conflict.classId)?.name || conflict.classId;
        setConflictWarning(
          `Scheduling conflict: ${conflict.teacherName || 'This teacher'} is already assigned to ${conflictClass} on ${editingCell.day} (${sessions[editingCell.sessionIndex]?.label || ''}).`
        );
        return;
      }
    }

    const sub = subjects.find((s) => s.id === cellForm.subjectId);
    const teacher = teachers.find((t) => t.id === cellForm.teacherId);
    const existingSlot = classSlots.find(
      (s) => s.day === editingCell.day && s.sessionIndex === editingCell.sessionIndex
    );
    const slotId = existingSlot?.id || `tt_${selectedClassId}_${editingCell.day}_${editingCell.sessionIndex}`;

    setSaving(true);
    try {
      await ensurePrimaryClassInFirestore(selectedClassId);
      const payload = {
        sessionLabel: (cellForm.sessionLabel || sessions[editingCell.sessionIndex]?.label || '').slice(0, 40),
        subjectId: cellForm.isBreak ? '' : sub?.id || '',
        subjectName: cellForm.isBreak ? 'Break / Recess' : sub?.name || '',
        teacherId: cellForm.isBreak ? '' : teacher?.id || '',
        teacherName: cellForm.isBreak ? '' : teacher?.fullName || '',
        isBreak: cellForm.isBreak,
        updatedAt: serverTimestamp(),
      };
      if (existingSlot) {
        await updateDoc(doc(db, 'timetable', slotId), payload);
      } else {
        await setDoc(doc(db, 'timetable', slotId), {
          classId: selectedClassId,
          day: editingCell.day,
          sessionIndex: editingCell.sessionIndex,
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      setEditingCell(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `timetable/${slotId}`);
    } finally {
      setSaving(false);
    }
  };

  const activeClassName = classes.find((c) => c.id === selectedClassId)?.name || 'Class Timetable';

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {canEdit && (
            <span className="text-xs text-slate-500">
              Click any cell in the schedule grid to assign a subject or break.
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50"
        >
          <Printer className="w-4 h-4" />
          Print Timetable
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 print-reset">
        <div className="mb-4">
          <h3 className="text-base font-bold text-slate-900 font-heading">
            Gefersa Academy · {activeClassName}
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse border border-slate-200">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3 border border-slate-200 w-32">Session</th>
                {DAYS.map((day) => (
                  <th key={day} className="py-2.5 px-3 border border-slate-200 min-w-[140px]">
                    {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-xs">
              {sessions.map((ses) => (
                <tr key={ses.index}>
                  <td className="py-3 px-3 border border-slate-200 font-mono text-slate-600 tabular-nums bg-slate-50/40">
                    <div className="font-sans font-semibold text-slate-800 text-[11px]">{ses.name}</div>
                    <div>{ses.label}</div>
                  </td>
                  {DAYS.map((day) => {
                    const slot = classSlots.find(
                      (s) => s.day === day && s.sessionIndex === ses.index
                    );
                    return (
                      <td
                        key={`${day}-${ses.index}`}
                        onClick={() => openCellEditor(day, ses.index)}
                        className={`p-2.5 border border-slate-200 align-top ${
                          canEdit ? 'cursor-pointer hover:bg-teal-50/40' : ''
                        } ${slot?.isBreak || (!slot && ses.isBreak) ? 'bg-amber-50/50' : ''}`}
                      >
                        {slot ? (
                          <div>
                            <div className="font-semibold text-slate-900">
                              {slot.subjectName || (slot.isBreak ? 'Break' : '—')}
                            </div>
                            {!slot.isBreak && slot.teacherName && (
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {slot.teacherName}
                              </div>
                            )}
                          </div>
                        ) : ses.isBreak ? (
                          <span className="text-amber-700 font-medium">{ses.name}</span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editingCell && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="text-xs text-teal-700 font-medium">
                  {editingCell.day} · {sessions[editingCell.sessionIndex]?.label}
                </div>
                <h4 className="text-lg font-bold text-slate-900 font-heading">Assign Slot</h4>
              </div>
              <button type="button" onClick={() => setEditingCell(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            {conflictWarning && (
              <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{conflictWarning}</span>
              </div>
            )}

            <form onSubmit={handleSaveSlot} className="space-y-4">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cellForm.isBreak}
                  onChange={(e) => setCellForm({ ...cellForm, isBreak: e.target.checked })}
                />
                Mark this period as Break / Recess
              </label>

              {!cellForm.isBreak && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                    <select
                      value={cellForm.subjectId}
                      onChange={(e) => {
                        const sub = classSubjects.find((s) => s.id === e.target.value);
                        setCellForm({
                          ...cellForm,
                          subjectId: e.target.value,
                          teacherId: sub?.teacherId || cellForm.teacherId,
                        });
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">Select Subject</option>
                      {classSubjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Teacher</label>
                    <select
                      value={cellForm.teacherId}
                      onChange={(e) => {
                        setConflictWarning(null);
                        setCellForm({ ...cellForm, teacherId: e.target.value });
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">Select Teacher</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCell(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700"
                >
                  {saving ? 'Saving...' : 'Save Slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function StudentAttendanceModule() {
  const { user, effectiveRole, language, settings } = useAuth();
  const { classes, students, attendance, leaves } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';
  const schoolName = settings?.schoolName || 'Gefersa Academy';

  const [viewMode, setViewMode] = useState<'daily' | 'monthly'>('daily');
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || '');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [absentIds, setAbsentIds] = useState<string[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedClassId && classes.length > 0) {
      setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId]);

  const classStudents = useMemo(
    () => students.filter((s) => s.classId === selectedClassId),
    [students, selectedClassId]
  );

  useEffect(() => {
    const existing = attendance.find(
      (a) => a.type === 'student' && a.classId === selectedClassId && a.date === selectedDate
    );
    setAbsentIds(existing?.absentIds || []);
    setReasons(existing?.reasons || {});
    setFeedback(null);
  }, [attendance, selectedClassId, selectedDate]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const isFutureDate = selectedDate > todayStr;
  const activeLeave = useMemo(
    () =>
      leaves.find(
        (l) =>
          (l.classId === selectedClassId || l.classId === 'all') &&
          l.fromDate <= selectedDate &&
          selectedDate <= l.toDate
      ),
    [leaves, selectedClassId, selectedDate]
  );
  const selectedClassObj = classes.find((c) => c.id === selectedClassId);
  const outsideClassDates = Boolean(
    selectedClassObj &&
      ((selectedClassObj.startDate && selectedDate < selectedClassObj.startDate) ||
        (selectedClassObj.endDate && selectedDate > selectedClassObj.endDate))
  );
  const attendanceBlocked = isFutureDate || Boolean(activeLeave);

  const classSummary = useMemo(() => {
    return classes.map((c) => {
      const total = students.filter((s) => s.classId === c.id).length;
      const sheet = attendance.find(
        (a) => a.type === 'student' && a.classId === c.id && a.date === selectedDate
      );
      const absentCount = sheet ? sheet.absentIds.length : 0;
      const presentCount = Math.max(0, total - absentCount);
      const pct = total > 0 ? Math.round((presentCount / total) * 100) : 0;
      return {
        id: c.id,
        name: c.name,
        total,
        presentCount,
        recorded: Boolean(sheet),
        pct,
      };
    });
  }, [classes, students, attendance, selectedDate]);

  const monthlyReport = useMemo(() => {
    const sheets = attendance.filter(
      (a) =>
        a.type === 'student' &&
        a.classId === selectedClassId &&
        a.date.startsWith(selectedMonth)
    );
    const totalDays = sheets.length;
    const rows = classStudents.map((st) => {
      const absentDays = sheets.filter((s) => s.absentIds.includes(st.id)).length;
      const presentDays = Math.max(0, totalDays - absentDays);
      const rate = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : null;
      const rawPhone = (st.parentPhone || st.phone || '').replace(/[^\d+]/g, '').trim();
      return {
        studentId: st.id,
        rollNo: st.rollNo || '',
        fullName: st.fullName,
        parentPhone: rawPhone,
        totalDays,
        presentDays,
        absentDays,
        rate,
      };
    });
    return { totalDays, rows };
  }, [attendance, selectedClassId, selectedMonth, classStudents]);

  const buildAbsenceSmsHref = (name: string, phone: string, dateOrCount: string, isMonthly: boolean) => {
    if (!phone) return null;
    const msg = isMonthly
      ? language === 'om'
        ? `Maatii kabajamoo, barataan ${name} ji'a ${selectedMonth} keessatti guyyaa ${dateOrCount} ${schoolName} irraa hafaniiru. Maaloo nu qunnamaa.`
        : `Dear Parent, ${name} has ${dateOrCount} absence(s) recorded in ${selectedMonth} at ${schoolName}. Please contact the school office.`
      : language === 'om'
        ? `Maatii kabajamoo, barataan ${name} har'a (${dateOrCount}) ${schoolName} irraa hafaniiru. Nagaa isaanii nuuf mirkaneessaa.`
        : `Dear Parent, ${name} was recorded absent on ${dateOrCount} at ${schoolName}. Please confirm their wellbeing or contact the office.`;
    return `sms:${phone}?body=${encodeURIComponent(msg)}`;
  };

  const handleExportMonthlyExcel = () => {
    const clsName = classes.find((c) => c.id === selectedClassId)?.name || selectedClassId;
    downloadExcelWorkbook({
      filename: `Gefersa_Attendance_${selectedMonth}.xls`,
      sheetName: 'Monthly Attendance',
      title: `Gefersa Academy — Monthly Attendance (${selectedMonth})`,
      subtitle: clsName,
      headers: ['Roll No', 'Student Name', 'Grade', 'Month', 'Days Recorded', 'Present', 'Absent', 'Attendance %', 'Parent Phone'],
      rows: monthlyReport.rows.map((r) => [
        r.rollNo,
        r.fullName,
        clsName,
        selectedMonth,
        r.totalDays,
        r.presentDays,
        r.absentDays,
        r.rate !== null ? `${r.rate}%` : 'N/A',
        r.parentPhone,
      ]),
    });
  };

  const handleSave = async () => {
    if (!user || !selectedClassId || attendanceBlocked) return;
    const existingRecord = attendance.find(
      (a) => a.type === 'student' && a.classId === selectedClassId && a.date === selectedDate
    );
    const recordId = existingRecord?.id || `stu_${selectedClassId}_${selectedDate}`;
    const cleanedReasons: Record<string, string> = {};
    for (const id of absentIds) {
      if (reasons[id]?.trim()) {
        cleanedReasons[id] = reasons[id].trim().slice(0, 200);
      }
    }
    setSaving(true);
    try {
      if (existingRecord) {
        await updateDoc(doc(db, 'attendance', recordId), {
          absentIds: absentIds.slice(0, 100),
          reasons: cleanedReasons,
          recordedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'attendance', recordId), {
          type: 'student',
          classId: selectedClassId,
          date: selectedDate,
          absentIds: absentIds.slice(0, 100),
          reasons: cleanedReasons,
          recordedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setFeedback('Student attendance saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `attendance/${recordId}`);
    } finally {
      setSaving(false);
    }
  };

  if (!canEdit) {
    // Student / Parent view showing attendance logs for linked students
    const studentLogs = attendance.filter((a) => a.type === 'student');
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="text-base font-bold text-slate-900 font-heading">Attendance History</h3>
        {students.length === 0 ? (
          <p className="text-sm text-slate-500">No linked student profile found.</p>
        ) : (
          <div className="space-y-4">
            {students.map((st) => {
              const myClassLogs = studentLogs.filter((l) => l.classId === st.classId);
              return (
                <div key={st.id} className="border border-slate-200 rounded-xl p-4">
                  <div className="font-semibold text-sm text-slate-900 mb-2">
                    {st.fullName} ({st.className || st.classId})
                  </div>
                  {myClassLogs.length === 0 ? (
                    <p className="text-xs text-slate-500">No attendance sheets recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 text-xs">
                      {myClassLogs.slice(0, 15).map((log) => {
                        const isAbsent = log.absentIds.includes(st.id);
                        return (
                          <div key={log.id} className="py-2 flex items-center justify-between">
                            <span className="tabular-nums text-slate-600">{log.date}</span>
                            <span
                              className={`font-semibold ${
                                isAbsent ? 'text-rose-600' : 'text-emerald-700'
                              }`}
                            >
                              {isAbsent
                                ? `Absent${log.reasons?.[st.id] ? ` · ${log.reasons[st.id]}` : ''}`
                                : 'Present'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {classSummary.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 font-heading">
              Class Attendance Summary ({selectedDate})
            </h3>
            <span className="text-xs text-slate-500">Click any class to take roll call</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {classSummary.map((cs) => (
              <button
                key={cs.id}
                type="button"
                onClick={() => setSelectedClassId(cs.id)}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  cs.id === selectedClassId
                    ? 'border-teal-600 bg-teal-50/30'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-900 truncate">{cs.name}</span>
                  <span className="tabular-nums font-semibold text-slate-700">
                    {cs.recorded ? `${cs.presentCount}/${cs.total}` : `0/${cs.total} pending`}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-600 rounded-full transition-all"
                    style={{ width: `${cs.recorded ? cs.pct : 0}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Daily / Monthly Mode Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 no-print">
        <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('daily')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
              viewMode === 'daily' ? 'bg-[#0b3936] text-white' : 'text-slate-600'
            }`}
          >
            {language === 'om' ? 'Hordoffii Guyyaa' : 'Daily Roll Call'}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('monthly')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
              viewMode === 'monthly' ? 'bg-[#0b3936] text-white' : 'text-slate-600'
            }`}
          >
            {language === 'om' ? 'Gabaasa Ji’aa & SMS' : 'Monthly Summary & SMS Alerts'}
          </button>
        </div>

        {viewMode === 'monthly' && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white tabular-nums"
            />
            <button
              type="button"
              onClick={handleExportMonthlyExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0d7c66] text-white rounded-lg hover:bg-[#0a6351]"
            >
              <Download className="w-3.5 h-3.5" />
              Excel
            </button>
          </div>
        )}
      </div>

      {viewMode === 'daily' ? (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />

              <button
                type="button"
                disabled={attendanceBlocked}
                onClick={() => {
                  setAbsentIds([]);
                  setReasons({});
                }}
                className="px-3 py-2 text-xs font-semibold text-teal-700 bg-teal-50 rounded-lg hover:bg-teal-100 disabled:opacity-50"
              >
                Mark All Present (Nil)
              </button>
            </div>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !selectedClassId || attendanceBlocked}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-lg hover:bg-teal-700 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Attendance'}
            </button>
          </div>

          {isFutureDate && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Future date attendance entry is not allowed. Please select today or an earlier date.</span>
            </div>
          )}

          {!isFutureDate && activeLeave && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                N/A — {selectedDate} is marked as a Leave Period
                {activeLeave.reason ? ` (${activeLeave.reason})` : ''}. Attendance entry is disabled.
              </span>
            </div>
          )}

          {!attendanceBlocked && outsideClassDates && selectedClassObj && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Note: {selectedDate} is outside {selectedClassObj.name}&apos;s configured dates ({selectedClassObj.startDate || '—'} to {selectedClassObj.endDate || '—'}).
              </span>
            </div>
          )}

          {feedback && (
            <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-800">
              {feedback}
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Roll No</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Absence Reason &amp; Parent SMS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {classStudents.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-500">
                      No students in this class.
                    </td>
                  </tr>
                ) : (
                  classStudents.map((st) => {
                    const isAbsent = absentIds.includes(st.id);
                    const phone = (st.parentPhone || st.phone || '').replace(/[^\d+]/g, '').trim();
                    const smsHref = isAbsent
                      ? buildAbsenceSmsHref(st.fullName, phone, selectedDate, false)
                      : null;
                    return (
                      <tr key={st.id}>
                        <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">
                          {st.rollNo}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">{st.fullName}</td>
                        <td className="py-3 px-4">
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isAbsent}
                              onChange={(e) =>
                                setAbsentIds((prev) =>
                                  e.target.checked
                                    ? [...prev, st.id]
                                    : prev.filter((id) => id !== st.id)
                                )
                              }
                            />
                            <span
                              className={`text-xs font-semibold ${
                                isAbsent ? 'text-rose-600' : 'text-emerald-700'
                              }`}
                            >
                              {isAbsent ? 'Absent' : 'Present'}
                            </span>
                          </label>
                        </td>
                        <td className="py-3 px-4">
                          {isAbsent ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                maxLength={200}
                                value={reasons[st.id] || ''}
                                onChange={(e) =>
                                  setReasons((prev) => ({ ...prev, [st.id]: e.target.value }))
                                }
                                placeholder="Reason for absence"
                                className="flex-1 min-w-[160px] px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                              />
                              {smsHref && (
                                <a
                                  href={smsHref}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-amber-50 border border-amber-300 text-amber-900 rounded-lg hover:bg-amber-100 whitespace-nowrap"
                                >
                                  <MessageSquare className="w-3.5 h-3.5 text-amber-700" />
                                  {language === 'om' ? 'SMS Maatii' : 'Alert Parent'}
                                </a>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#0b3936]">
              {language === 'om'
                ? `Cuunfaa Hordoffii Ji’a ${selectedMonth}`
                : `Monthly Attendance Report (${selectedMonth})`}
            </span>
            <span className="text-slate-600 tabular-nums">
              {monthlyReport.totalDays} {language === 'om' ? 'guyyaa galmaa’e' : 'days recorded'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Roll No</th>
                  <th className="py-3 px-4">{language === 'om' ? 'Barataa' : 'Student'}</th>
                  <th className="py-3 px-4 text-right">{language === 'om' ? 'Argaman' : 'Present'}</th>
                  <th className="py-3 px-4 text-right">{language === 'om' ? 'Hafan' : 'Absent'}</th>
                  <th className="py-3 px-4 text-right">%</th>
                  <th className="py-3 px-4 text-right">{language === 'om' ? 'Akeekkachiisa SMS' : 'SMS Alert'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyReport.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 text-xs">
                      {language === 'om'
                        ? 'Kutaa kana keessa barattoonni hin jiran.'
                        : 'No students found for this class.'}
                    </td>
                  </tr>
                ) : (
                  monthlyReport.rows.map((r) => {
                    const isRisk = r.absentDays >= 3;
                    const smsHref = buildAbsenceSmsHref(
                      r.fullName,
                      r.parentPhone,
                      String(r.absentDays),
                      true
                    );
                    return (
                      <tr key={r.studentId} className={isRisk ? 'bg-rose-50/40' : ''}>
                        <td className="py-3 px-4 font-mono text-xs text-slate-600">{r.rollNo}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {r.fullName}
                          {isRisk && (
                            <span className="ml-2 px-1.5 py-0.5 text-[10px] font-bold bg-rose-100 text-rose-700 rounded">
                              {language === 'om' ? 'Hafuu Baay’ate' : 'Repeat Absent'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-emerald-700 font-semibold">
                          {r.presentDays}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-rose-600 font-bold">
                          {r.absentDays}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-bold text-[#0b3936]">
                          {r.rate !== null ? `${r.rate}%` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {r.absentDays > 0 && smsHref ? (
                            <a
                              href={smsHref}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-amber-50 border border-amber-300 text-amber-900 rounded-lg hover:bg-amber-100 whitespace-nowrap"
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-amber-700" />
                              {language === 'om' ? 'SMS Ergi' : 'Send SMS'}
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function TeacherAttendanceModule() {
  const { user, effectiveRole } = useAuth();
  const { teachers, attendance } = useSchoolData();
  const isAdminRole = effectiveRole === 'admin';

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [absentIds, setAbsentIds] = useState<string[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const existing = attendance.find((a) => a.type === 'teacher' && a.date === selectedDate);
    setAbsentIds(existing?.absentIds || []);
    setReasons(existing?.reasons || {});
    setFeedback(null);
  }, [attendance, selectedDate]);

  const handleSave = async () => {
    if (!user) return;
    const existingRecord = attendance.find(
      (a) => a.type === 'teacher' && a.date === selectedDate
    );
    const recordId = existingRecord?.id || `tch_${selectedDate}`;
    const cleanedReasons: Record<string, string> = {};
    for (const id of absentIds) {
      if (reasons[id]?.trim()) {
        cleanedReasons[id] = reasons[id].trim().slice(0, 200);
      }
    }
    setSaving(true);
    try {
      if (existingRecord) {
        await updateDoc(doc(db, 'attendance', recordId), {
          absentIds: absentIds.slice(0, 100),
          reasons: cleanedReasons,
          recordedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'attendance', recordId), {
          type: 'teacher',
          date: selectedDate,
          absentIds: absentIds.slice(0, 100),
          reasons: cleanedReasons,
          recordedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setFeedback('Teacher attendance saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `attendance/${recordId}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
          />
          {isAdminRole && (
            <button
              type="button"
              onClick={() => {
                setAbsentIds([]);
                setReasons({});
              }}
              className="px-3 py-2 text-xs font-semibold text-teal-700 bg-teal-50 rounded-lg hover:bg-teal-100"
            >
              Mark All Present (Nil)
            </button>
          )}
        </div>

        {isAdminRole && (
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-lg hover:bg-teal-700"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Attendance'}
          </button>
        )}
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-800">
          {feedback}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-3 px-4">Teacher</th>
              <th className="py-3 px-4">Position</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Absence Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {teachers.map((t) => {
              const isAbsent = absentIds.includes(t.id);
              return (
                <tr key={t.id}>
                  <td className="py-3 px-4 font-medium text-slate-900">{t.fullName}</td>
                  <td className="py-3 px-4 text-slate-600">{t.position || 'Faculty'}</td>
                  <td className="py-3 px-4">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!isAdminRole}
                        checked={isAbsent}
                        onChange={(e) =>
                          setAbsentIds((prev) =>
                            e.target.checked
                              ? [...prev, t.id]
                              : prev.filter((id) => id !== t.id)
                          )
                        }
                      />
                      <span
                        className={`text-xs font-semibold ${
                          isAbsent ? 'text-rose-600' : 'text-emerald-700'
                        }`}
                      >
                        {isAbsent ? 'Absent' : 'Present'}
                      </span>
                    </label>
                  </td>
                  <td className="py-3 px-4">
                    {isAbsent ? (
                      <input
                        type="text"
                        disabled={!isAdminRole}
                        maxLength={200}
                        value={reasons[t.id] || ''}
                        onChange={(e) =>
                          setReasons((prev) => ({ ...prev, [t.id]: e.target.value }))
                        }
                        placeholder="Reason for absence"
                        className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                      />
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
