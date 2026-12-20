import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Database,
  Download,
  Eye,
  EyeOff,
  MessageSquare,
  Printer,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { downloadExcelWorkbook } from '../../lib/excelTemplates';
import { maskPhone } from '../../lib/privacyUtils';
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

const WEEKDAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

interface PlannedSlot {
  day: DayOfWeek;
  sessionIndex: number;
  sessionLabel: string;
  subjectId: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
}

export function TimetableModule() {
  const { effectiveRole, language } = useAuth();
  const { classes, subjects, teachers, timetable, workingHours } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';
  const isOm = language === 'om';

  const sessions = useMemo(() => {
    if (workingHours.length === 0) return DEFAULT_SESSIONS;
    return workingHours.slice(0, 13).map((wh, idx) => ({
      index: idx,
      name: wh.hourName,
      label: `${wh.beginTime} - ${wh.endTime}`,
      isBreak: wh.type === 'break',
    }));
  }, [workingHours]);

  const instructionalSessions = useMemo(
    () => sessions.filter((s) => !s.isBreak).slice(0, 7),
    [sessions]
  );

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

  // Automated Timetable Generator state
  const [genOpen, setGenOpen] = useState(false);
  const [maxPeriodsPerDay, setMaxPeriodsPerDay] = useState(5);
  const [avoidConsecutive, setAvoidConsecutive] = useState(true);
  const [lessonsBySubject, setLessonsBySubject] = useState<Record<string, number>>({});
  const [plannedSlots, setPlannedSlots] = useState<PlannedSlot[] | null>(null);
  const [unplacedSubjects, setUnplacedSubjects] = useState<string[]>([]);
  const [applyingPlan, setApplyingPlan] = useState(false);
  const [genFeedback, setGenFeedback] = useState<string | null>(null);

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

  const openAutoGenerator = () => {
    const totalWeeklySlots = WEEKDAYS.length * instructionalSessions.length;
    const count = classSubjects.length;
    const defaults: Record<string, number> = {};
    if (count > 0) {
      const base = Math.max(1, Math.floor(totalWeeklySlots / count));
      let remainder = Math.max(0, totalWeeklySlots - base * count);
      for (const sub of classSubjects) {
        defaults[sub.id] = base + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder -= 1;
      }
    }
    setLessonsBySubject(defaults);
    setPlannedSlots(null);
    setUnplacedSubjects([]);
    setGenFeedback(null);
    setGenOpen(true);
  };

  const handleRunAutoGenerator = () => {
    if (!selectedClassId || classSubjects.length === 0 || instructionalSessions.length === 0) return;

    // Seed busy teachers from ALL OTHER classes already saved in Firestore
    const teacherBusyAt = new Map<string, Set<string>>();
    const teacherDailyCount = new Map<string, Map<string, number>>();
    for (const slot of timetable) {
      if (slot.isBreak || !slot.teacherId || slot.classId === selectedClassId) continue;
      const slotKey = `${slot.day}|${slot.sessionIndex}`;
      let busy = teacherBusyAt.get(slot.teacherId);
      if (!busy) {
        busy = new Set<string>();
        teacherBusyAt.set(slot.teacherId, busy);
      }
      busy.add(slotKey);

      let dayMap = teacherDailyCount.get(slot.teacherId);
      if (!dayMap) {
        dayMap = new Map<string, number>();
        teacherDailyCount.set(slot.teacherId, dayMap);
      }
      dayMap.set(slot.day, (dayMap.get(slot.day) || 0) + 1);
    }

    // Expand requested lessons per subject (largest count first reduces backtracking pressure)
    const tasks: Array<{ subjectId: string; subjectName: string; teacherId: string; teacherName: string }> = [];
    const sortedSubs = [...classSubjects].sort(
      (a, b) => (lessonsBySubject[b.id] || 0) - (lessonsBySubject[a.id] || 0)
    );
    for (const sub of sortedSubs) {
      const qty = Math.max(0, Math.min(20, Math.floor(Number(lessonsBySubject[sub.id]) || 0)));
      const teacher = teachers.find((t) => t.id === sub.teacherId);
      for (let i = 0; i < qty; i += 1) {
        tasks.push({
          subjectId: sub.id,
          subjectName: sub.name,
          teacherId: teacher?.id || sub.teacherId || '',
          teacherName: teacher?.fullName || sub.teacherName || '',
        });
      }
    }

    const usedClassCells = new Map<string, PlannedSlot>();
    const subjectCountOnDay = new Map<string, number>();
    const unplaced: string[] = [];

    for (const task of tasks) {
      let bestSlot: { day: DayOfWeek; sessionIndex: number; label: string; penalty: number } | null = null;

      for (const day of WEEKDAYS) {
        const subDayCount = subjectCountOnDay.get(`${task.subjectId}|${day}`) || 0;
        const teacherDayLoad = task.teacherId
          ? teacherDailyCount.get(task.teacherId)?.get(day) || 0
          : 0;

        // Enforce teacher free-period constraint (max instructional periods/day)
        if (task.teacherId && teacherDayLoad >= maxPeriodsPerDay) continue;

        for (const ses of instructionalSessions) {
          const cellKey = `${day}|${ses.index}`;
          if (usedClassCells.has(cellKey)) continue;
          if (task.teacherId && teacherBusyAt.get(task.teacherId)?.has(cellKey)) continue;

          // Score slot to balance subjects across days and avoid consecutive duplicates
          let penalty = subDayCount * 20 + teacherDayLoad * 3;
          if (avoidConsecutive) {
            const prevSes = usedClassCells.get(`${day}|${ses.index - 1}`);
            const nextSes = usedClassCells.get(`${day}|${ses.index + 1}`);
            if (prevSes?.subjectId === task.subjectId || nextSes?.subjectId === task.subjectId) {
              penalty += 50;
            }
          }
          // Slightly prefer filling earlier periods evenly across weekdays
          penalty += ses.index;

          if (!bestSlot || penalty < bestSlot.penalty) {
            bestSlot = { day, sessionIndex: ses.index, label: ses.label, penalty };
          }
        }
      }

      if (!bestSlot) {
        unplaced.push(task.subjectName);
        continue;
      }

      const key = `${bestSlot.day}|${bestSlot.sessionIndex}`;
      usedClassCells.set(key, {
        day: bestSlot.day,
        sessionIndex: bestSlot.sessionIndex,
        sessionLabel: bestSlot.label,
        subjectId: task.subjectId,
        subjectName: task.subjectName,
        teacherId: task.teacherId,
        teacherName: task.teacherName,
      });
      subjectCountOnDay.set(
        `${task.subjectId}|${bestSlot.day}`,
        (subjectCountOnDay.get(`${task.subjectId}|${bestSlot.day}`) || 0) + 1
      );
      if (task.teacherId) {
        let busy = teacherBusyAt.get(task.teacherId);
        if (!busy) {
          busy = new Set<string>();
          teacherBusyAt.set(task.teacherId, busy);
        }
        busy.add(key);

        let dayMap = teacherDailyCount.get(task.teacherId);
        if (!dayMap) {
          dayMap = new Map<string, number>();
          teacherDailyCount.set(task.teacherId, dayMap);
        }
        dayMap.set(bestSlot.day, (dayMap.get(bestSlot.day) || 0) + 1);
      }
    }

    setPlannedSlots(Array.from(usedClassCells.values()));
    setUnplacedSubjects(unplaced);
  };

  const handleApplyGeneratedPlan = async () => {
    if (!selectedClassId || !plannedSlots || plannedSlots.length === 0) return;
    setApplyingPlan(true);
    try {
      await ensurePrimaryClassInFirestore(selectedClassId);
      const batch = writeBatch(db);
      for (const slot of plannedSlots) {
        const existingSlot = classSlots.find(
          (s) => s.day === slot.day && s.sessionIndex === slot.sessionIndex
        );
        const slotId = existingSlot?.id || `tt_${selectedClassId}_${slot.day}_${slot.sessionIndex}`;
        const ref = doc(db, 'timetable', slotId);
        if (existingSlot) {
          batch.update(ref, {
            sessionLabel: slot.sessionLabel.slice(0, 40),
            subjectId: slot.subjectId,
            subjectName: slot.subjectName,
            teacherId: slot.teacherId,
            teacherName: slot.teacherName,
            isBreak: false,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            classId: selectedClassId,
            day: slot.day,
            sessionIndex: slot.sessionIndex,
            sessionLabel: slot.sessionLabel.slice(0, 40),
            subjectId: slot.subjectId,
            subjectName: slot.subjectName,
            teacherId: slot.teacherId,
            teacherName: slot.teacherName,
            isBreak: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
      setGenFeedback(
        isOm
          ? `Sagantaan barnootaa wal-itti bu'iinsa malee (${plannedSlots.length} period) milkaa'inaan kuufameera.`
          : `Saved ${plannedSlots.length} conflict-free timetable slots to Firestore.`
      );
      setGenOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `timetable/batch_${selectedClassId}`);
    } finally {
      setApplyingPlan(false);
    }
  };

  const activeClassName = classes.find((c) => c.id === selectedClassId)?.name || 'Class Timetable';

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#d2e6fa] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="px-3 py-2 text-sm border border-[#d2e6fa] rounded-lg bg-white text-[#17365d]"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {canEdit && (
            <span className="text-xs text-slate-500">
              {isOm
                ? 'Seelii kamiyyuu cuqaasii ykn Auto-Generate fayyadami.'
                : 'Click any cell to edit manually or use Auto-Generate (Mon–Fri, 7 periods).'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={openAutoGenerator}
              disabled={!selectedClassId || classSubjects.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0e82e0] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#0a6ec2] disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {isOm ? 'Sagantaa Ofumaan Qopheessi' : 'Auto-Generate Schedule'}
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#d2e6fa] bg-[#edf5fd] text-[#17365d] text-xs sm:text-sm font-medium rounded-lg hover:bg-[#dcebfa]"
          >
            <Printer className="w-4 h-4" />
            {isOm ? 'Printii' : 'Print Timetable'}
          </button>
        </div>
      </div>

      {genFeedback && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2 no-print">
          <span>{genFeedback}</span>
          <button type="button" onClick={() => setGenFeedback(null)} className="text-emerald-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white border border-[#d2e6fa] rounded-xl p-4 print-reset">
        <div className="mb-4">
          <h3 className="text-base font-bold text-[#17365d] font-heading">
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

      {/* Automated Conflict-Free Timetable Generator Modal */}
      {genOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto no-print">
          <div className="bg-white border border-[#d2e6fa] rounded-2xl max-w-4xl w-full shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-3.5 bg-[#0e82e0] text-white flex items-center justify-between gap-3">
              <div>
                <h4 className="text-sm sm:text-base font-bold font-heading flex items-center gap-2">
                  <Sparkles className="w-4 h-4" />
                  {isOm
                    ? `Sagantaa Ofumaan Qopheessi — ${activeClassName}`
                    : `Auto-Generate Conflict-Free Timetable — ${activeClassName}`}
                </h4>
                <p className="text-[11px] text-sky-100">
                  {isOm
                    ? `Wiixata–Jimaata · Period ${instructionalSessions.length} · Barsiisaan yeroo boqonnaa akka qabaatu to'ata`
                    : `Monday–Friday · ${instructionalSessions.length} instructional periods/day · Enforces teacher free periods`}
                </p>
              </div>
              <button type="button" onClick={() => setGenOpen(false)} className="p-1.5 text-white hover:bg-white/15 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Constraints */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#edf5fd] border border-[#d2e6fa] rounded-xl p-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-[#17365d] mb-1">
                    {isOm
                      ? 'Guyyaatti Period Olaanaa Barsiisaa (Free-Period Constraint)'
                      : 'Max Periods / Day per Teacher (Free-Period Constraint)'}
                  </label>
                  <select
                    value={maxPeriodsPerDay}
                    onChange={(e) => setMaxPeriodsPerDay(Number(e.target.value))}
                    className="w-full px-3 py-1.5 border border-[#d2e6fa] rounded-lg bg-white text-[#17365d]"
                  >
                    {[3, 4, 5, 6, 7].map((n) => (
                      <option key={n} value={n}>
                        {n} / {instructionalSessions.length}{' '}
                        {isOm
                          ? `(${Math.max(0, instructionalSessions.length - n)} boqonnaa)`
                          : `(${Math.max(0, instructionalSessions.length - n)} free period${instructionalSessions.length - n === 1 ? '' : 's'})`}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-[#17365d] font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={avoidConsecutive}
                      onChange={(e) => setAvoidConsecutive(e.target.checked)}
                    />
                    {isOm
                      ? 'Gosa barnootaa tokko wal-faana hin kaa’in'
                      : 'Avoid back-to-back duplicate subjects'}
                  </label>
                </div>
              </div>

              {/* Lessons per week per subject */}
              <div>
                <div className="text-xs font-bold text-[#17365d] mb-2">
                  {isOm ? 'Wayitii Torbaniitti (Lessons per Week)' : 'Weekly Lessons per Subject'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {classSubjects.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-2 p-2.5 border border-[#d2e6fa] rounded-lg bg-white text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#17365d] truncate">{sub.name}</div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {teachers.find((t) => t.id === sub.teacherId)?.fullName || sub.teacherName || (isOm ? 'Barsiisaa hin ramadamne' : 'No teacher')}
                        </div>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={lessonsBySubject[sub.id] ?? 0}
                        onChange={(e) =>
                          setLessonsBySubject((prev) => ({
                            ...prev,
                            [sub.id]: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                          }))
                        }
                        className="w-16 px-2 py-1 text-right border border-[#d2e6fa] rounded-md tabular-nums font-semibold text-[#17365d]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs text-slate-600 tabular-nums">
                  {isOm ? 'Waliigala:' : 'Total requested:'}{' '}
                  <strong>
                    {Object.values(lessonsBySubject).reduce((sum, v) => sum + (Number(v) || 0), 0)}
                  </strong>{' '}
                  / {WEEKDAYS.length * instructionalSessions.length} {isOm ? 'wayitii' : 'slots'}
                </span>
                <button
                  type="button"
                  onClick={handleRunAutoGenerator}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0e82e0] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6ec2]"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {isOm ? 'Preview Uumi' : 'Generate Conflict-Free Preview'}
                </button>
              </div>

              {plannedSlots && (
                <div className="space-y-3 pt-2 border-t border-[#d2e6fa]">
                  {unplacedSubjects.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        {isOm
                          ? `${unplacedSubjects.length} wayitiin sababa wal-itti bu'iinsa ykn daangaa free-period tiin hin kaa'amne (${Array.from(new Set(unplacedSubjects)).join(', ')}).`
                          : `${unplacedSubjects.length} lesson(s) could not fit without violating conflicts or teacher free-period limits (${Array.from(new Set(unplacedSubjects)).join(', ')}).`}
                      </span>
                    </div>
                  )}
                  <div className="overflow-x-auto border border-[#d2e6fa] rounded-xl">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-[#edf5fd] text-[#17365d] font-semibold uppercase">
                          <th className="py-2 px-2.5 border border-[#d2e6fa]">Period</th>
                          {WEEKDAYS.map((day) => (
                            <th key={day} className="py-2 px-2.5 border border-[#d2e6fa]">
                              {day}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {instructionalSessions.map((ses) => (
                          <tr key={ses.index}>
                            <td className="py-2 px-2.5 border border-[#d2e6fa] bg-[#f5f9fe] font-semibold text-[#17365d] whitespace-nowrap">
                              {ses.name}
                            </td>
                            {WEEKDAYS.map((day) => {
                              const found = plannedSlots.find(
                                (p) => p.day === day && p.sessionIndex === ses.index
                              );
                              return (
                                <td key={`${day}-${ses.index}`} className="py-2 px-2.5 border border-[#d2e6fa]">
                                  {found ? (
                                    <div>
                                      <div className="font-semibold text-[#17365d]">{found.subjectName}</div>
                                      {found.teacherName && (
                                        <div className="text-[10px] text-slate-500">{found.teacherName}</div>
                                      )}
                                    </div>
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

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setGenOpen(false)}
                      className="px-4 py-2 text-xs font-semibold text-[#17365d] border border-[#d2e6fa] rounded-lg"
                    >
                      {isOm ? 'Haqii' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      disabled={applyingPlan || plannedSlots.length === 0}
                      onClick={handleApplyGeneratedPlan}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0e82e0] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6ec2] disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {applyingPlan
                        ? isOm ? 'Kuusaa jira...' : 'Saving...'
                        : isOm ? `Sagantaa Kuusi (${plannedSlots.length})` : `Apply Schedule (${plannedSlots.length} slots)`}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type AbsenceCategory = 'sickness' | 'permission' | 'unexcused' | 'other';
type ExamEligibilityStatus = 'NOT_ELIGIBLE_FINAL_EXAM' | 'WARNING' | 'ELIGIBLE';

interface EmergencyContactEntry {
  name: string;
  phone: string;
}

function categorizeAbsenceReason(raw?: string): AbsenceCategory {
  const clean = (raw || '').trim();
  if (!clean) return 'unexcused';
  if (/sick|ill|hospital|clinic|medical|fever|dhukkub|fayya|yaala/i.test(clean)) {
    return 'sickness';
  }
  if (/perm|excuse|leave|family|eeyyam|hayyam|maatii/i.test(clean)) {
    return 'permission';
  }
  if (/unexcused|no reason|none|unknown|absent|sababa malee|hin beekamu/i.test(clean)) {
    return 'unexcused';
  }
  return 'other';
}

export function StudentAttendanceModule() {
  const { user, effectiveRole, language, settings } = useAuth();
  const { classes, students, attendance, leaves } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';
  const schoolName = settings?.schoolName || 'Gefersa Academy';

  const [viewMode, setViewMode] = useState<'daily' | 'monthly' | 'eligibility'>('daily');
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || '');
  const [eligibilityClassId, setEligibilityClassId] = useState<string>('all');
  const [eligibilityFilter, setEligibilityFilter] = useState<'all' | 'at_risk' | 'disqualified'>('all');
  const [showEmergencyPhones, setShowEmergencyPhones] = useState(false);
  const [healthContactsByStudent, setHealthContactsByStudent] = useState<
    Record<string, EmergencyContactEntry[]>
  >({});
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

  // Load optional emergency contacts separately so absent day counts are never duplicated
  useEffect(() => {
    if (!canEdit || viewMode !== 'eligibility') return;
    const q = query(collection(db, 'student_health_notes'), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const grouped: Record<string, EmergencyContactEntry[]> = {};
        for (const docSnap of snap.docs) {
          const data = docSnap.data() as {
            studentId?: string;
            emergencyContactName?: string;
            emergencyContactPhone?: string;
          };
          const sid = data.studentId;
          const phone = (data.emergencyContactPhone || '').trim();
          const name = (data.emergencyContactName || '').trim();
          if (!sid || (!phone && !name)) continue;
          const list = grouped[sid] || [];
          const exists = list.some((c) => c.phone === phone && c.name === name);
          if (!exists) {
            list.push({ name: name || (language === 'om' ? 'Quunnamaa Balaa' : 'Emergency Contact'), phone });
          }
          grouped[sid] = list;
        }
        setHealthContactsByStudent(grouped);
      },
      (err) => {
        // Silently fall back to parent contact fields when health notes are restricted
        if ((err as { code?: string }).code !== 'permission-denied') {
          handleFirestoreError(err, OperationType.LIST, 'student_health_notes');
        }
      }
    );
    return () => unsub();
  }, [canEdit, viewMode, language]);

  const examEligibilityReport = useMemo(() => {
    const classNameMap = new Map(classes.map((c) => [c.id, c.name]));
    // Deduplicate absent dates per student so multiple contacts or duplicate sheets never double-count
    const absentDatesByStudent = new Map<string, Map<string, string>>();
    for (const sheet of attendance) {
      if (sheet.type !== 'student' || !sheet.date) continue;
      for (const sid of sheet.absentIds || []) {
        let dateMap = absentDatesByStudent.get(sid);
        if (!dateMap) {
          dateMap = new Map<string, string>();
          absentDatesByStudent.set(sid, dateMap);
        }
        const incomingReason = (sheet.reasons?.[sid] || '').trim();
        if (!dateMap.has(sheet.date) || (incomingReason && !dateMap.get(sheet.date))) {
          dateMap.set(sheet.date, incomingReason);
        }
      }
    }

    const activeStudents =
      eligibilityClassId === 'all'
        ? students
        : students.filter((s) => s.classId === eligibilityClassId);

    const allRows = activeStudents.map((st) => {
      const dateMap = absentDatesByStudent.get(st.id);
      let sicknessDays = 0;
      let permissionDays = 0;
      let unexcusedDays = 0;
      let otherDays = 0;
      if (dateMap) {
        for (const reasonText of dateMap.values()) {
          const cat = categorizeAbsenceReason(reasonText);
          if (cat === 'sickness') sicknessDays += 1;
          else if (cat === 'permission') permissionDays += 1;
          else if (cat === 'unexcused') unexcusedDays += 1;
          else otherDays += 1;
        }
      }
      const absentDays = dateMap ? dateMap.size : 0;
      const examStatus: ExamEligibilityStatus =
        absentDays > 20
          ? 'NOT_ELIGIBLE_FINAL_EXAM'
          : absentDays >= 10
            ? 'WARNING'
            : 'ELIGIBLE';

      // Aggregate unique emergency contacts separately after counting days
      const contacts: EmergencyContactEntry[] = [];
      const seenPhones = new Set<string>();
      const pushContact = (name: string, phone: string) => {
        const cleanPhone = phone.replace(/[^\d+]/g, '').trim();
        if (!cleanPhone && !name.trim()) return;
        const key = `${name.trim().toLowerCase()}|${cleanPhone}`;
        if (seenPhones.has(key)) return;
        seenPhones.add(key);
        contacts.push({ name: name.trim(), phone: cleanPhone });
      };

      for (const hc of healthContactsByStudent[st.id] || []) {
        pushContact(hc.name, hc.phone);
      }
      const parentPhone = (st.parentPhone || st.phone || '').trim();
      if (parentPhone || st.parentName) {
        pushContact(st.parentName || (language === 'om' ? 'Maatii' : 'Parent'), parentPhone);
      }

      return {
        studentId: st.id,
        rollNo: st.rollNo || '',
        fullName: st.fullName,
        classId: st.classId,
        className: st.className || classNameMap.get(st.classId) || st.classId,
        absentDays,
        sicknessDays,
        permissionDays,
        unexcusedDays,
        otherDays,
        contacts,
        primaryPhone: contacts[0]?.phone || parentPhone.replace(/[^\d+]/g, '').trim(),
        examStatus,
      };
    });

    allRows.sort((a, b) => {
      if (b.absentDays !== a.absentDays) return b.absentDays - a.absentDays;
      return a.fullName.localeCompare(b.fullName);
    });

    const disqualifiedCount = allRows.filter((r) => r.examStatus === 'NOT_ELIGIBLE_FINAL_EXAM').length;
    const warningCount = allRows.filter((r) => r.examStatus === 'WARNING').length;
    const eligibleCount = allRows.filter((r) => r.examStatus === 'ELIGIBLE').length;

    const visibleRows = allRows.filter((r) => {
      if (eligibilityFilter === 'disqualified') return r.examStatus === 'NOT_ELIGIBLE_FINAL_EXAM';
      if (eligibilityFilter === 'at_risk') return r.absentDays >= 10;
      return true;
    });

    return {
      totalStudents: allRows.length,
      eligibleCount,
      warningCount,
      disqualifiedCount,
      visibleRows,
    };
  }, [classes, students, attendance, eligibilityClassId, eligibilityFilter, healthContactsByStudent, language]);

  const buildAbsenceSmsHref = (name: string, phone: string, dateOrCount: string, mode: 'daily' | 'monthly' | 'eligibility') => {
    if (!phone) return null;
    const msg =
      mode === 'eligibility'
        ? language === 'om'
          ? `Akeekkachiisa! Barataan ${name} mana barumsaa ${schoolName} irraa waliigala guyyaa ${dateOrCount} hafaniiru. Guyyaa 20 ol hafuun qormaata xumuraaf akka hin dorgomne godha. Maaloo hatattamaan waajjira nu qunnamaa.`
          : `Urgent Notice: ${name} has ${dateOrCount} cumulative absent day(s) at ${schoolName}. Exceeding 20 absent days disqualifies a student from final exams. Please contact the school office immediately.`
        : mode === 'monthly'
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

  const handleExportEligibilityExcel = () => {
    const clsLabel =
      eligibilityClassId === 'all'
        ? 'All Classes'
        : classes.find((c) => c.id === eligibilityClassId)?.name || eligibilityClassId;
    downloadExcelWorkbook({
      filename: `Gefersa_Exam_Eligibility_${clsLabel.replace(/\s+/g, '_')}.xls`,
      sheetName: 'Exam Eligibility',
      title: `${schoolName} — Final Exam Eligibility & Chronic Absenteeism (> 20 Days)`,
      subtitle: `${clsLabel} · ${examEligibilityReport.disqualifiedCount} Not Eligible, ${examEligibilityReport.warningCount} Warning`,
      headers: [
        'Roll No',
        'Student Name',
        'Grade / Class',
        'Absent Days',
        'Sickness',
        'Permission',
        'Unexcused',
        'Other',
        'Emergency Contacts',
        'Exam Status',
      ],
      rows: examEligibilityReport.visibleRows.map((r) => [
        r.rollNo,
        r.fullName,
        r.className,
        r.absentDays,
        r.sicknessDays,
        r.permissionDays,
        r.unexcusedDays,
        r.otherDays,
        r.contacts
          .map((c) =>
            c.phone
              ? `${c.name} (${showEmergencyPhones ? c.phone : maskPhone(c.phone)})`
              : c.name
          )
          .join(', '),
        r.examStatus,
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

      {/* Daily / Monthly / Exam Eligibility Mode Switcher */}
      <div className="bg-white border border-[#d2e6fa] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 no-print">
        <div className="inline-flex flex-wrap items-center p-1 bg-[#edf5fd] rounded-lg gap-1">
          <button
            type="button"
            onClick={() => setViewMode('daily')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              viewMode === 'daily' ? 'bg-[#0e82e0] text-white shadow-sm' : 'text-[#17365d] hover:bg-[#dcebfa]'
            }`}
          >
            {language === 'om' ? 'Hordoffii Guyyaa' : 'Daily Roll Call'}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('monthly')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              viewMode === 'monthly' ? 'bg-[#0e82e0] text-white shadow-sm' : 'text-[#17365d] hover:bg-[#dcebfa]'
            }`}
          >
            {language === 'om' ? 'Gabaasa Ji’aa & SMS' : 'Monthly Summary & SMS'}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('eligibility')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              viewMode === 'eligibility'
                ? 'bg-[#0e82e0] text-white shadow-sm'
                : 'text-[#17365d] hover:bg-[#dcebfa]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            {language === 'om' ? 'Ulaagaa Qormaataa (20+)' : 'Exam Eligibility (20+)'}
            {examEligibilityReport.disqualifiedCount > 0 && (
              <span
                className={`ml-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                  viewMode === 'eligibility' ? 'bg-rose-500 text-white' : 'bg-rose-100 text-rose-700'
                }`}
              >
                {examEligibilityReport.disqualifiedCount}
              </span>
            )}
          </button>
        </div>

        {viewMode === 'monthly' && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#d2e6fa] rounded-lg bg-white text-[#17365d]"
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
              className="px-3 py-1.5 text-xs border border-[#d2e6fa] rounded-lg bg-white tabular-nums text-[#17365d]"
            />
            <button
              type="button"
              onClick={handleExportMonthlyExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0e82e0] text-white rounded-lg hover:bg-[#0a6ec2]"
            >
              <Download className="w-3.5 h-3.5" />
              Excel
            </button>
          </div>
        )}

        {viewMode === 'eligibility' && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={eligibilityClassId}
              onChange={(e) => setEligibilityClassId(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#d2e6fa] rounded-lg bg-white text-[#17365d]"
            >
              <option value="all">{language === 'om' ? 'Kutaalee Hunda' : 'All Classes'}</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowEmergencyPhones((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#d2e6fa] bg-[#edf5fd] text-[#17365d] rounded-lg hover:bg-[#dcebfa]"
            >
              {showEmergencyPhones ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showEmergencyPhones
                ? language === 'om' ? 'Bilbila Dhoksi' : 'Hide Phones'
                : language === 'om' ? 'Bilbila Agarsiisi' : 'Show Phones'}
            </button>
            <button
              type="button"
              onClick={handleExportEligibilityExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0e82e0] text-white rounded-lg hover:bg-[#0a6ec2]"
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
                      ? buildAbsenceSmsHref(st.fullName, phone, selectedDate, 'daily')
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
      ) : viewMode === 'monthly' ? (
        <div className="bg-white border border-[#d2e6fa] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#d2e6fa] bg-[#edf5fd] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#17365d]">
              {language === 'om'
                ? `Cuunfaa Hordoffii Ji’a ${selectedMonth}`
                : `Monthly Attendance Report (${selectedMonth})`}
            </span>
            <span className="text-[#17365d]/80 tabular-nums">
              {monthlyReport.totalDays} {language === 'om' ? 'guyyaa galmaa’e' : 'days recorded'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#f5f9fe] border-b border-[#d2e6fa] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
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
                      'monthly'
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
                        <td className="py-3 px-4 text-right tabular-nums font-bold text-[#17365d]">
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
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-[#e3f0fc] border border-[#d2e6fa] rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-[#17365d]">
                  {language === 'om' ? 'Barattoota' : 'Active Students'}
                </div>
                <div className="text-[11px] text-[#17365d]/70 mt-0.5">
                  {language === 'om' ? 'Waliigala' : 'Evaluated'}
                </div>
              </div>
              <div className="text-xl font-bold text-[#0e82e0] tabular-nums">
                {examEligibilityReport.totalStudents}
              </div>
            </div>

            <div className="bg-[#e3f0fc] border border-[#d2e6fa] rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-[#17365d]">
                  {language === 'om' ? 'Kan Dorgoman' : 'Eligible'}
                </div>
                <div className="text-[11px] text-[#17365d]/70 mt-0.5">
                  {language === 'om' ? 'Guyyaa < 10' : '< 10 absent days'}
                </div>
              </div>
              <div className="text-xl font-bold text-emerald-700 tabular-nums">
                {examEligibilityReport.eligibleCount}
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-amber-900">
                  {language === 'om' ? 'Akeekkachiisa' : 'Warning'}
                </div>
                <div className="text-[11px] text-amber-700 mt-0.5">
                  {language === 'om' ? 'Guyyaa 10–20' : '10–20 absent days'}
                </div>
              </div>
              <div className="text-xl font-bold text-amber-700 tabular-nums">
                {examEligibilityReport.warningCount}
              </div>
            </div>

            <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-rose-900">
                  {language === 'om' ? 'Hin Dorgoman' : 'Not Eligible'}
                </div>
                <div className="text-[11px] text-rose-700 mt-0.5">
                  {language === 'om' ? 'Guyyaa 20 ol' : '> 20 absent days'}
                </div>
              </div>
              <div className="text-xl font-bold text-rose-700 tabular-nums">
                {examEligibilityReport.disqualifiedCount}
              </div>
            </div>
          </div>

          <div className="bg-[#edf5fd] border border-[#d2e6fa] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#17365d]">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#0e82e0] shrink-0" />
              <span>
                {language === 'om'
                  ? 'Galmeen hundi Cloud Firestore (gefersa-academy) irratti dhaabbataan kuufameera; guyyaan hafinsaa hin dachaa’amu. Kuusaa dabalataaf: Settings → Backup (JSON/Excel).'
                  : 'All records persist permanently in Cloud Firestore (gefersa-academy) with deduplicated absent dates. Export offline archives anytime under Settings → Backup (JSON/Excel).'}
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#d2e6fa] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#d2e6fa] bg-[#edf5fd] flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#17365d]">
                {language === 'om'
                  ? 'Gabaasa Hafinsa Dheeraa fi Ulaagaa Qormaata Xumuraa (> 20 Guyyaa)'
                  : 'Chronic Absenteeism & Final Exam Eligibility Report (> 20 Absent Days)'}
              </div>
              <div className="inline-flex items-center gap-1 bg-white border border-[#d2e6fa] p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setEligibilityFilter('all')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md ${
                    eligibilityFilter === 'all' ? 'bg-[#0e82e0] text-white' : 'text-[#17365d] hover:bg-[#edf5fd]'
                  }`}
                >
                  {language === 'om' ? 'Hunda' : 'All'}
                </button>
                <button
                  type="button"
                  onClick={() => setEligibilityFilter('at_risk')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md ${
                    eligibilityFilter === 'at_risk' ? 'bg-amber-600 text-white' : 'text-amber-800 hover:bg-amber-50'
                  }`}
                >
                  {language === 'om' ? '10+ Guyyaa' : '10+ Days'}
                </button>
                <button
                  type="button"
                  onClick={() => setEligibilityFilter('disqualified')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md ${
                    eligibilityFilter === 'disqualified' ? 'bg-rose-600 text-white' : 'text-rose-700 hover:bg-rose-50'
                  }`}
                >
                  {language === 'om' ? '> 20 Qofa' : '> 20 Only'}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f5f9fe] border-b border-[#d2e6fa] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-3">Roll No</th>
                    <th className="py-3 px-3">{language === 'om' ? 'Barataa' : 'Student'}</th>
                    <th className="py-3 px-3">{language === 'om' ? 'Kutaa' : 'Class'}</th>
                    <th className="py-3 px-3 text-right">{language === 'om' ? 'Hafan' : 'Absent'}</th>
                    <th className="py-3 px-3 text-right">{language === 'om' ? 'Dhukkuba' : 'Sickness'}</th>
                    <th className="py-3 px-3 text-right">{language === 'om' ? 'Eeyyama' : 'Permission'}</th>
                    <th className="py-3 px-3 text-right">{language === 'om' ? 'Sababa Malee' : 'Unexcused'}</th>
                    <th className="py-3 px-3 text-right">{language === 'om' ? 'Kan Biroo' : 'Other'}</th>
                    <th className="py-3 px-3">{language === 'om' ? 'Quunnamtii Balaa' : 'Emergency Contact'}</th>
                    <th className="py-3 px-3">{language === 'om' ? 'Haala Qormaataa' : 'Exam Status'}</th>
                    <th className="py-3 px-3 text-right">SMS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {examEligibilityReport.visibleRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-10 text-center text-slate-500">
                        {language === 'om'
                          ? 'Barattoonni ulaagaa filannoo kana guutan hin argamne.'
                          : 'No students match this eligibility filter.'}
                      </td>
                    </tr>
                  ) : (
                    examEligibilityReport.visibleRows.map((r) => {
                      const isDisqualified = r.examStatus === 'NOT_ELIGIBLE_FINAL_EXAM';
                      const isWarning = r.examStatus === 'WARNING';
                      const smsHref =
                        r.absentDays >= 10
                          ? buildAbsenceSmsHref(r.fullName, r.primaryPhone, String(r.absentDays), 'eligibility')
                          : null;
                      return (
                        <tr
                          key={r.studentId}
                          className={
                            isDisqualified
                              ? 'bg-rose-50/50'
                              : isWarning
                                ? 'bg-amber-50/40'
                                : 'hover:bg-[#f5f9fe]'
                          }
                        >
                          <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">{r.rollNo || '—'}</td>
                          <td className="py-3 px-3 font-semibold text-slate-900 whitespace-nowrap">{r.fullName}</td>
                          <td className="py-3 px-3 text-slate-600 whitespace-nowrap">{r.className}</td>
                          <td
                            className={`py-3 px-3 text-right tabular-nums font-bold ${
                              isDisqualified ? 'text-rose-700' : isWarning ? 'text-amber-700' : 'text-[#17365d]'
                            }`}
                          >
                            {r.absentDays}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-slate-700">{r.sicknessDays}</td>
                          <td className="py-3 px-3 text-right tabular-nums text-slate-700">{r.permissionDays}</td>
                          <td className="py-3 px-3 text-right tabular-nums text-rose-600 font-medium">
                            {r.unexcusedDays}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-slate-600">{r.otherDays}</td>
                          <td className="py-3 px-3 text-slate-700 min-w-[160px]">
                            {r.contacts.length === 0 ? (
                              <span className="text-slate-400">—</span>
                            ) : (
                              <div className="space-y-0.5">
                                {r.contacts.map((c, idx) => (
                                  <div key={`${c.name}-${idx}`} className="text-[11px] leading-tight">
                                    <span className="font-medium text-slate-800">{c.name || 'Contact'}</span>
                                    {c.phone && (
                                      <span className="ml-1 font-mono text-slate-500">
                                        {showEmergencyPhones ? c.phone : maskPhone(c.phone)}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {isDisqualified ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[10px]">
                                <ShieldAlert className="w-3 h-3" />
                                NOT_ELIGIBLE_FINAL_EXAM
                              </span>
                            ) : isWarning ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">
                                <AlertTriangle className="w-3 h-3" />
                                WARNING
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold text-[10px]">
                                <ShieldCheck className="w-3 h-3" />
                                ELIGIBLE
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            {smsHref ? (
                              <a
                                href={smsHref}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-amber-50 border border-amber-300 text-amber-900 rounded-lg hover:bg-amber-100"
                              >
                                <MessageSquare className="w-3 h-3 text-amber-700" />
                                SMS
                              </a>
                            ) : (
                              <span className="text-slate-400">—</span>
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
