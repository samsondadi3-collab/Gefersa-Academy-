import React, { useMemo, useState } from 'react';
import {
  BookCheck,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Clock,
  Plus,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatEthiopianDate } from '../../lib/ethiopianCalendar';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';

const HMK_PREFIX = '[HMK] ';

interface HomeworkPayload {
  dueDate: string;
  instructions: string;
  submittedStudentIds: string[];
}

export function HomeworkModule({ globalSearch }: { globalSearch: string }) {
  const { user, userProfile, effectiveRole, language } = useAuth();
  const { documents, classes, subjects, students } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';
  const isFamilyRole = effectiveRole === 'parent' || effectiveRole === 'student';
  const isOm = language === 'om';

  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'upcoming' | 'overdue'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [checklistId, setChecklistId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    classId: classes[0]?.id || '',
    subjectName: '',
    dueDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    instructions: '',
  });

  const allowedClassIds = useMemo(
    () => new Set(students.map((s) => s.classId)),
    [students]
  );
  const familyStudentIds = useMemo(
    () => new Set(students.map((s) => s.id)),
    [students]
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  const assignments = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return documents
      .filter((d) => d.title.startsWith(HMK_PREFIX))
      .map((d) => {
        let meta: Partial<HomeworkPayload> = {};
        try {
          meta = JSON.parse(d.contentBody || '{}') as Partial<HomeworkPayload>;
        } catch {
          meta = {};
        }
        const dueDate = meta.dueDate || '';
        const submittedStudentIds = Array.isArray(meta.submittedStudentIds)
          ? meta.submittedStudentIds
          : [];
        const classStudents = students.filter((s) => s.classId === d.classId);
        const submittedCount = submittedStudentIds.filter((sid) =>
          classStudents.some((s) => s.id === sid)
        ).length;
        const isOverdue = Boolean(dueDate && dueDate < todayIso);
        const familySubmitted =
          isFamilyRole &&
          Array.from(familyStudentIds).some((sid) => submittedStudentIds.includes(sid));

        return {
          id: d.id,
          title: d.title.slice(HMK_PREFIX.length),
          classId: d.classId || '',
          className: d.className || d.classId || (isOm ? 'Hunda' : 'All Grades'),
          subjectName: d.subjectName || '',
          dueDate,
          instructions: meta.instructions || d.description || '',
          submittedStudentIds,
          totalClassStudents: classStudents.length,
          submittedCount,
          isOverdue,
          familySubmitted,
          authorName: d.authorName || '',
        };
      })
      .filter((a) => {
        if (isFamilyRole && a.classId && !allowedClassIds.has(a.classId)) return false;
        if (classFilter !== 'all' && a.classId !== classFilter) return false;
        if (statusFilter === 'upcoming' && a.isOverdue) return false;
        if (statusFilter === 'overdue' && !a.isOverdue) return false;
        if (!q) return true;
        return (
          a.title.toLowerCase().includes(q) ||
          a.subjectName.toLowerCase().includes(q) ||
          a.className.toLowerCase().includes(q) ||
          a.instructions.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  }, [
    documents,
    students,
    globalSearch,
    isFamilyRole,
    allowedClassIds,
    familyStudentIds,
    classFilter,
    statusFilter,
    todayIso,
    isOm,
  ]);

  const classSubjects = useMemo(
    () => subjects.filter((s) => s.classId === form.classId),
    [subjects, form.classId]
  );

  const activeChecklist = useMemo(
    () => assignments.find((a) => a.id === checklistId) || null,
    [assignments, checklistId]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canEdit || !form.title.trim()) return;
    setSaving(true);
    try {
      const cls = classes.find((c) => c.id === form.classId);
      const payload: HomeworkPayload = {
        dueDate: form.dueDate,
        instructions: form.instructions.trim(),
        submittedStudentIds: [],
      };
      await setDoc(doc(db, 'documents', generateDocId('hmk')), {
        title: `${HMK_PREFIX}${form.title.trim()}`.slice(0, 140),
        category: 'Assignment',
        classId: cls?.id || '',
        className: cls?.name || '',
        subjectName: form.subjectName.trim().slice(0, 100),
        description: `${form.instructions.trim()}`.slice(0, 600),
        contentBody: JSON.stringify(payload),
        authorName: (userProfile?.displayName || 'Gefersa Teacher').slice(0, 120),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setModalOpen(false);
      setForm({
        title: '',
        classId: classes[0]?.id || '',
        subjectName: '',
        dueDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
        instructions: '',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'documents');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSubmitted = async (assignmentId: string, studentId: string) => {
    if (!canEdit) return;
    const item = assignments.find((a) => a.id === assignmentId);
    if (!item) return;
    const nextIds = item.submittedStudentIds.includes(studentId)
      ? item.submittedStudentIds.filter((id) => id !== studentId)
      : [...item.submittedStudentIds, studentId];

    const payload: HomeworkPayload = {
      dueDate: item.dueDate,
      instructions: item.instructions,
      submittedStudentIds: nextIds,
    };

    try {
      await updateDoc(doc(db, 'documents', assignmentId), {
        contentBody: JSON.stringify(payload),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `documents/${assignmentId}`);
    }
  };

  const handleDelete = async (id: string) => {
    if (!canEdit) return;
    try {
      await deleteDoc(doc(db, 'documents', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `documents/${id}`);
    }
  };

  const upcomingCount = assignments.filter((a) => !a.isOverdue).length;
  const overdueCount = assignments.filter((a) => a.isOverdue).length;

  return (
    <div className="space-y-5">
      {/* KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>{isOm ? 'Hojii Manaa Walii Gala' : 'Total Assignments'}</span>
            <BookCheck className="w-4 h-4 text-[#0d7c66]" />
          </div>
          <div className="text-2xl font-bold text-[#0b3936] mt-1 tabular-nums">
            {assignments.length}
          </div>
        </div>
        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>{isOm ? 'Kan Dhufu / Hojjetamaa Jira' : 'Upcoming / Active'}</span>
            <CalendarClock className="w-4 h-4 text-[#0d7c66]" />
          </div>
          <div className="text-2xl font-bold text-[#0d7c66] mt-1 tabular-nums">
            {upcomingCount}
          </div>
        </div>
        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>{isOm ? 'Yeroo Isaa Irra Darbe' : 'Past Due Date'}</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
            {overdueCount}
          </div>
        </div>
      </div>

      {/* Filters & Create */}
      <div className="bg-white border border-[#dce4e0] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {!isFamilyRole && (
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
          )}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'upcoming' | 'overdue')}
            className="px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
          >
            <option value="all">{isOm ? 'Haala Hunda' : 'All Statuses'}</option>
            <option value="upcoming">{isOm ? 'Kan Dhufu' : 'Upcoming'}</option>
            <option value="overdue">{isOm ? 'Yeroo Darbe' : 'Overdue'}</option>
          </select>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0d7c66] text-white rounded-lg hover:bg-[#0a6351] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {isOm ? 'Hojii Manaa Haaraa' : 'Post Homework'}
          </button>
        )}
      </div>

      {/* Cards */}
      {assignments.length === 0 ? (
        <div className="bg-white border border-[#dce4e0] rounded-xl p-10 text-center text-xs text-slate-500">
          {isOm
            ? 'Hojiin manaa kanaan dura maxxanfame hin jiru.'
            : 'No homework or assignments posted yet.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {assignments.map((a) => {
            const pct =
              a.totalClassStudents > 0
                ? Math.round((a.submittedCount / a.totalClassStudents) * 100)
                : 0;
            return (
              <div
                key={a.id}
                className="bg-white border border-[#dce4e0] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#e8f5f1] text-[#0b5546] rounded">
                          {a.className}
                        </span>
                        {a.subjectName && (
                          <span className="px-2 py-0.5 text-[11px] font-semibold bg-slate-100 text-slate-700 rounded">
                            {a.subjectName}
                          </span>
                        )}
                        {isFamilyRole ? (
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
                              a.familySubmitted
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : a.isOverdue
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {a.familySubmitted
                              ? isOm
                                ? 'Galmaa’eera'
                                : 'Submitted'
                              : a.isOverdue
                                ? isOm
                                  ? 'Yeroo Darbe'
                                  : 'Overdue'
                                : isOm
                                  ? 'Eegamaa Jira'
                                  : 'Due'}
                          </span>
                        ) : (
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
                              a.isOverdue
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {a.isOverdue
                              ? isOm
                                ? 'Yeroo Darbe'
                                : 'Past Due'
                              : isOm
                                ? 'Active'
                                : 'Active'}
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-[#0f2422] font-heading">{a.title}</h4>
                    </div>

                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleDelete(a.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                    {a.instructions}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 tabular-nums">
                      {isOm ? 'Guyyaa Xumuraa:' : 'Due:'}{' '}
                      <strong className="text-[#0b3936]">
                        {a.dueDate ? formatEthiopianDate(a.dueDate, language, false) : '—'}
                      </strong>{' '}
                      {a.dueDate && <span className="text-slate-400">({a.dueDate})</span>}
                    </span>
                    <span className="text-slate-400">{a.authorName}</span>
                  </div>

                  {canEdit && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-600 tabular-nums">
                          {isOm ? 'Kan Galchan:' : 'Submitted:'} {a.submittedCount} /{' '}
                          {a.totalClassStudents} ({pct}%)
                        </span>
                        <button
                          type="button"
                          onClick={() => setChecklistId(a.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-[#f6f8f7] border border-[#dce4e0] text-[#0b3936] rounded-lg hover:bg-[#e8f5f1] cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#0d7c66]" />
                          {isOm ? 'To’adhu' : 'Checklist'}
                        </button>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0d7c66] rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Homework Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#dce4e0] rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#0b3936] font-heading">
                {isOm ? 'Hojii Manaa Haaraa Maxxansi' : 'Post New Homework / Assignment'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOm ? 'Mata-duree *' : 'Title *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder={isOm ? 'fkn: Gilgaala 3.2 (Fuula 44)' : 'e.g., Exercise 3.2 (Page 44)'}
                  className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOm ? 'Kutaa *' : 'Grade *'}
                  </label>
                  <select
                    required
                    value={form.classId}
                    onChange={(e) => setForm({ ...form, classId: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOm ? 'Gosa Barnootaa *' : 'Subject *'}
                  </label>
                  <input
                    type="text"
                    list="hmk-subject-list"
                    required
                    value={form.subjectName}
                    onChange={(e) => setForm({ ...form, subjectName: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                  />
                  <datalist id="hmk-subject-list">
                    {classSubjects.map((s) => (
                      <option key={s.id} value={s.name} />
                    ))}
                  </datalist>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOm ? 'Guyyaa Xumuraa *' : 'Due Date *'}
                </label>
                <input
                  type="date"
                  required
                  value={form.dueDate}
                  onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                  className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOm ? 'Qajeelfama / Ibsa *' : 'Instructions *'}
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={550}
                  value={form.instructions}
                  onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                  className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg cursor-pointer"
                >
                  {isOm ? 'Haqi' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold bg-[#0d7c66] text-white rounded-lg cursor-pointer"
                >
                  {saving ? '...' : isOm ? 'Maxxansi' : 'Post Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Submission Checklist Modal */}
      {activeChecklist && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#dce4e0] rounded-2xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-xl">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0b3936] font-heading">
                  {activeChecklist.title}
                </h3>
                <p className="text-xs text-slate-500">
                  {activeChecklist.className} · {activeChecklist.subjectName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChecklistId(null)}
                className="p-1 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto divide-y divide-slate-100">
              {students.filter((s) => s.classId === activeChecklist.classId).length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  {isOm ? 'Barataan kutaa kanaa hin jiru.' : 'No students enrolled in this grade.'}
                </div>
              ) : (
                students
                  .filter((s) => s.classId === activeChecklist.classId)
                  .sort((a, b) => a.fullName.localeCompare(b.fullName))
                  .map((s) => {
                    const done = activeChecklist.submittedStudentIds.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleToggleSubmitted(activeChecklist.id, s.id)}
                        className="w-full py-2.5 px-2 flex items-center justify-between text-left hover:bg-[#f6f8f7] rounded-lg cursor-pointer"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#0f2422]">{s.fullName}</div>
                          <div className="text-xs text-slate-400">{s.rollNo}</div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            done ? 'text-[#0d7c66]' : 'text-slate-400'
                          }`}
                        >
                          {done ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                          {done ? (isOm ? 'Galcheera' : 'Submitted') : isOm ? 'Hin galchine' : 'Pending'}
                        </span>
                      </button>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
