import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckSquare,
  Copy,
  FileText,
  IdCard,
  Pencil,
  Plus,
  Printer,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { ensurePrimaryClassInFirestore } from '../../lib/seedData';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import {
  computeLetterGrade,
  parseGradingScale,
  VALIDATION_LIMITS,
  type AssessmentKind,
  type Exam,
  type NavSection,
  type SchoolClass,
  type Subject,
} from '../../types/school';
import { BrandLogo } from '../BrandLogo';
import { ExamAdmitCardModal } from './ExamAdmitCardModal';
import { ExamSchedulePanel } from './ExamSchedulePanel';
import { ReportCardModal, type ReportCardStudentData } from './ReportCardModal';
import {
  buildMarkLockKey,
  logMarkAuditEvent,
  MARK_LOCK_PREFIX,
  MarkAuditLogPanel,
  MarkLockBar,
} from './MarkLockPanel';

export function ClassesModule({ globalSearch }: { globalSearch: string }) {
  const { user, userProfile, effectiveRole } = useAuth();
  const { classes, teachers, students, attendance } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';
  const isAdminRole = effectiveRole === 'admin';
  const [countReportClass, setCountReportClass] = useState<SchoolClass | null>(null);
  const [countNotes, setCountNotes] = useState('');
  const [countBanner, setCountBanner] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SchoolClass | null>(null);
  const [classError, setClassError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    code: '',
    capacity: 40,
    teacherId: '',
    startDate: '2025-09-12',
    endDate: '2026-06-25',
    feeType: 'paid' as 'free' | 'paid',
  });

  const filteredClasses = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.code || '').toLowerCase().includes(q) ||
        (c.teacherName || '').toLowerCase().includes(q)
    );
  }, [classes, globalSearch]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      name: '',
      code: '',
      capacity: 40,
      teacherId: teachers[0]?.id || '',
      startDate: '2025-09-12',
      endDate: '2026-06-25',
      feeType: 'paid',
    });
    setModalOpen(true);
  };

  const openEdit = (cls: SchoolClass) => {
    setEditing(cls);
    setForm({
      name: cls.name,
      code: cls.code || '',
      capacity: cls.capacity,
      teacherId: cls.teacherId || '',
      startDate: cls.startDate || '',
      endDate: cls.endDate || '',
      feeType: cls.feeType,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const teacher = teachers.find((t) => t.id === form.teacherId);
    const payload = {
      name: form.name.trim().slice(0, VALIDATION_LIMITS.classNameMax),
      code: form.code.trim().slice(0, 30),
      capacity: Math.max(1, Math.min(VALIDATION_LIMITS.capacityLimit, Number(form.capacity) || 40)),
      teacherId: teacher?.id || '',
      teacherName: teacher?.fullName || '',
      startDate: form.startDate.trim().slice(0, 30),
      endDate: form.endDate.trim().slice(0, 30),
      feeType: form.feeType,
    };
    setSaving(true);
    try {
      if (editing) {
        await updateDoc(doc(db, 'classes', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        const newId = generateDocId('cls');
        await setDoc(doc(db, 'classes', newId), {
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
        editing ? `classes/${editing.id}` : 'classes'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setClassError(null);
    const enrolledCount = students.filter((s) => s.classId === id).length;
    if (enrolledCount > 0) {
      const clsName = classes.find((c) => c.id === id)?.name || 'this class';
      setClassError(
        `Cannot delete ${clsName}: ${enrolledCount} student${enrolledCount === 1 ? ' is' : 's are'} currently enrolled. Reassign or remove students first.`
      );
      return;
    }
    try {
      await deleteDoc(doc(db, 'classes', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `classes/${id}`);
    }
  };

  const handleSubmitClassCount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !countReportClass) return;
    const classStudentsList = students.filter((s) => s.classId === countReportClass.id);
    const todayStr = new Date().toISOString().slice(0, 10);
    const todaySheet = attendance.find(
      (a) => a.type === 'student' && a.classId === countReportClass.id && a.date === todayStr
    );
    const absentSet = new Set(todaySheet?.absentIds || []);
    const presentCount = classStudentsList.filter((s) => !absentSet.has(s.id)).length;

    setSaving(true);
    try {
      await setDoc(doc(db, 'teacher_submissions', generateDocId('subm')), {
        submissionType: 'roster_count',
        classId: countReportClass.id,
        className: countReportClass.name,
        studentCount: classStudentsList.length,
        presentCount,
        notes: countNotes.trim().slice(0, 500),
        status: 'submitted',
        submittedBy: user.uid,
        submittedByName: (userProfile?.displayName || 'Teacher').slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCountBanner(`Student count (${classStudentsList.length} enrolled) for ${countReportClass.name} sent to Admin.`);
      setCountReportClass(null);
      setCountNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'teacher_submissions');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#e2e8e5] rounded-xl p-4 flex items-center justify-between gap-3">
        <div className="text-sm text-slate-600 tabular-nums">{filteredClasses.length} classes configured (KG-1 – Grade 8)</div>
        {canEdit && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-sm font-semibold rounded-lg hover:bg-[#0a6351] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Class
          </button>
        )}
      </div>

      {countBanner && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <span>{countBanner}</span>
          <button type="button" onClick={() => setCountBanner(null)} className="p-0.5 text-emerald-600 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {classError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between gap-2">
          <span>{classError}</span>
          <button type="button" onClick={() => setClassError(null)} className="p-0.5 text-rose-500 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#e2e8e5] bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Class Name</th>
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Homeroom Teacher</th>
                <th className="py-3 px-4">Enrollment / Capacity</th>
                <th className="py-3 px-4">Fee Type</th>
                <th className="py-3 px-4">Academic Dates</th>
                {canEdit && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredClasses.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 7 : 6} className="py-10 text-center text-slate-500">
                    No classes available yet.
                  </td>
                </tr>
              ) : (
                filteredClasses.map((cls) => {
                  const enrolled = students.filter((s) => s.classId === cls.id).length;
                  return (
                    <tr key={cls.id} className="hover:bg-[#f6f8f7]/70">
                      <td className="py-3 px-4 font-semibold text-slate-900">{cls.name}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600">{cls.code || '—'}</td>
                      <td className="py-3 px-4 text-slate-700">{cls.teacherName || 'Unassigned'}</td>
                      <td className="py-3 px-4 tabular-nums text-slate-700">
                        {enrolled} / {cls.capacity}
                      </td>
                      <td className="py-3 px-4 capitalize text-slate-700">{cls.feeType}</td>
                      <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                        {cls.startDate || '—'} → {cls.endDate || '—'}
                      </td>
                      {canEdit && (
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setCountReportClass(cls);
                                setCountNotes('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0d7c66] bg-[#e8f5f1] hover:bg-[#d5ede5] rounded-lg whitespace-nowrap"
                              title="Send student count to Admin"
                            >
                              <Send className="w-3 h-3" />
                              Send Count
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(cls)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            {isAdminRole && (
                              <button
                                type="button"
                                onClick={() => handleDelete(cls.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {countReportClass && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0b3936] font-heading">
                Send Student Count to Admin
              </h3>
              <button type="button" onClick={() => setCountReportClass(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitClassCount} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#f6f8f7] border border-[#dce4e0] text-sm space-y-1">
                <div className="font-bold text-slate-900">{countReportClass.name}</div>
                <div className="text-xs text-slate-600 tabular-nums">
                  Total Enrolled Students:{' '}
                  <span className="font-bold text-[#0d7c66]">
                    {students.filter((s) => s.classId === countReportClass.id).length}
                  </span>{' '}
                  / Capacity {countReportClass.capacity}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Teacher Notes for Admin (Optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={countNotes}
                  onChange={(e) => setCountNotes(e.target.value)}
                  placeholder="e.g. Verified morning attendance & class roster count..."
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCountReportClass(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0d7c66] rounded-lg hover:bg-[#0a6351]"
                >
                  <Send className="w-3.5 h-3.5" />
                  {saving ? 'Sending...' : 'Send to Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 font-heading">
                {editing ? 'Edit Class' : 'Create New Class'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Class Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Grade 8 - Section A"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Class Code</label>
                  <input
                    type="text"
                    maxLength={30}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="e.g. G8A"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Capacity *</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={form.capacity}
                    onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fee Type</label>
                  <select
                    value={form.feeType}
                    onChange={(e) => setForm({ ...form, feeType: e.target.value as 'free' | 'paid' })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="paid">Paid</option>
                    <option value="free">Free</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Class Teacher</label>
                  <select
                    value={form.teacherId}
                    onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">Unassigned</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
                  <input
                    type="date"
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
                  {saving ? 'Saving...' : editing ? 'Update Class' : 'Create Class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function SubjectsModule({ globalSearch }: { globalSearch: string }) {
  const { effectiveRole } = useAuth();
  const { subjects, classes, teachers } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';

  const [classFilter, setClassFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    classId: '',
    name: '',
    code: '',
    bookName: '',
    teacherId: '',
    markFieldsText: 'Quiz (20), Midterm (30), Final Exam (50)',
  });

  const filteredSubjects = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return subjects.filter((s) => {
      if (classFilter !== 'all' && s.classId !== classFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.code || '').toLowerCase().includes(q) ||
        (s.className || '').toLowerCase().includes(q)
      );
    });
  }, [subjects, classFilter, globalSearch]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      classId: classes[0]?.id || '',
      name: '',
      code: '',
      bookName: '',
      teacherId: teachers[0]?.id || '',
      markFieldsText: 'Quiz (20), Midterm (30), Final Exam (50)',
    });
    setModalOpen(true);
  };

  const openEdit = (sub: Subject) => {
    setEditing(sub);
    setForm({
      classId: sub.classId,
      name: sub.name,
      code: sub.code || '',
      bookName: sub.bookName || '',
      teacherId: sub.teacherId || '',
      markFieldsText: (sub.markFields || []).join(', '),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.classId) return;
    const cls = classes.find((c) => c.id === form.classId);
    const teacher = teachers.find((t) => t.id === form.teacherId);
    const markFields = form.markFieldsText
      .split(',')
      .map((s) => s.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 10);

    const payload = {
      classId: form.classId,
      className: cls?.name || '',
      name: form.name.trim().slice(0, VALIDATION_LIMITS.subjectNameMax),
      code: form.code.trim().slice(0, 30),
      bookName: form.bookName.trim().slice(0, 120),
      teacherId: teacher?.id || '',
      teacherName: teacher?.fullName || '',
      markFields,
    };

    setSaving(true);
    try {
      await ensurePrimaryClassInFirestore(form.classId);
      if (editing) {
        await updateDoc(doc(db, 'subjects', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'subjects', generateDocId('sub')), {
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
        editing ? `subjects/${editing.id}` : 'subjects'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'subjects', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `subjects/${id}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
        >
          <option value="all">All Classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        {canEdit && (
          <button
            type="button"
            onClick={openAdd}
            disabled={classes.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-lg hover:bg-teal-700 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            Add Subject
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Subject</th>
                <th className="py-3 px-4">Class</th>
                <th className="py-3 px-4">Textbook</th>
                <th className="py-3 px-4">Assigned Teacher</th>
                <th className="py-3 px-4">Mark Breakdown</th>
                {canEdit && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredSubjects.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 6 : 5} className="py-10 text-center text-slate-500">
                    No subjects found.
                  </td>
                </tr>
              ) : (
                filteredSubjects.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{sub.name}</div>
                      <div className="text-xs font-mono text-slate-500">{sub.code || ''}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{sub.className || sub.classId}</td>
                    <td className="py-3 px-4 text-slate-600">{sub.bookName || '—'}</td>
                    <td className="py-3 px-4 text-slate-700">{sub.teacherName || 'Unassigned'}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {(sub.markFields || []).join(' · ') || 'Standard Score'}
                    </td>
                    {canEdit && (
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(sub)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(sub.id)}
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
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 font-heading">
                {editing ? 'Edit Subject' : 'Add Subject'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Class *</label>
                  <select
                    required
                    value={form.classId}
                    onChange={(e) => setForm({ ...form, classId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">Select Class</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Subject Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Subject Code</label>
                  <input
                    type="text"
                    maxLength={30}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Teacher</label>
                  <select
                    value={form.teacherId}
                    onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">Unassigned</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Textbook Name</label>
                <input
                  type="text"
                  maxLength={120}
                  value={form.bookName}
                  onChange={(e) => setForm({ ...form, bookName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mark Assessment Fields (comma-separated)
                </label>
                <input
                  type="text"
                  value={form.markFieldsText}
                  onChange={(e) => setForm({ ...form, markFieldsText: e.target.value })}
                  placeholder="Quiz (20), Midterm (30), Final Exam (50)"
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
                  {saving ? 'Saving...' : editing ? 'Update Subject' : 'Create Subject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function ExamsModule({ globalSearch }: { globalSearch: string }) {
  const { effectiveRole, language } = useAuth();
  const { exams, classes, subjects } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';

  const [examTab, setExamTab] = useState<'list' | 'schedule'>('list');
  const [admitExam, setAdmitExam] = useState<Exam | null>(null);
  const [classFilter, setClassFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Exam | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    classId: '',
    name: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    subjectIds: [] as string[],
  });

  const classSubjects = useMemo(
    () => subjects.filter((s) => s.classId === form.classId),
    [subjects, form.classId]
  );

  const filteredExams = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return exams.filter((ex) => {
      if (classFilter !== 'all' && ex.classId !== classFilter) return false;
      if (!q) return true;
      return ex.name.toLowerCase().includes(q) || (ex.className || '').toLowerCase().includes(q);
    });
  }, [exams, classFilter, globalSearch]);

  const openAdd = () => {
    const defaultClassId = classes[0]?.id || '';
    setEditing(null);
    setErrorMsg(null);
    setForm({
      classId: defaultClassId,
      name: '',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date().toISOString().slice(0, 10),
      subjectIds: subjects.filter((s) => s.classId === defaultClassId).map((s) => s.id),
    });
    setModalOpen(true);
  };

  const openEdit = (ex: Exam) => {
    setEditing(ex);
    setErrorMsg(null);
    setForm({
      classId: ex.classId,
      name: ex.name,
      startDate: ex.startDate,
      endDate: ex.endDate,
      subjectIds: ex.subjectIds,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!form.classId) {
      setErrorMsg('Please select a class.');
      return;
    }
    if (form.subjectIds.length === 0) {
      setErrorMsg('Select at least one subject for this exam.');
      return;
    }
    const cls = classes.find((c) => c.id === form.classId);
    const payload = {
      classId: form.classId,
      className: cls?.name || '',
      name: form.name.trim().slice(0, VALIDATION_LIMITS.examNameMax),
      startDate: form.startDate,
      endDate: form.endDate,
      subjectIds: form.subjectIds.slice(0, 30),
    };

    setSaving(true);
    try {
      await ensurePrimaryClassInFirestore(form.classId);
      if (editing) {
        await updateDoc(doc(db, 'exams', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'exams', generateDocId('exm')), {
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
        editing ? `exams/${editing.id}` : 'exams'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'exams', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `exams/${id}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex bg-white border border-[#dce4e0] rounded-xl p-1 gap-1">
          <button
            type="button"
            onClick={() => setExamTab('list')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
              examTab === 'list' ? 'bg-[#0b3936] text-white' : 'text-slate-600 hover:bg-[#f6f8f7]'
            }`}
          >
            {language === 'om' ? 'Qormaatawwan' : 'Exams & Admit Cards'}
          </button>
          <button
            type="button"
            onClick={() => setExamTab('schedule')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
              examTab === 'schedule' ? 'bg-[#0b3936] text-white' : 'text-slate-600 hover:bg-[#f6f8f7]'
            }`}
          >
            {language === 'om' ? 'Gabatee & To’ataa' : 'Schedule & Invigilation'}
          </button>
        </div>
      </div>

      {examTab === 'schedule' ? (
        <ExamSchedulePanel />
      ) : (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
            >
              <option value="all">{language === 'om' ? 'Kutaa Hunda' : 'All Classes'}</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            {canEdit && (
              <button
                type="button"
                onClick={openAdd}
                disabled={classes.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-lg hover:bg-teal-700 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {language === 'om' ? 'Qormaata Galmeessi' : 'Schedule Exam'}
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">{language === 'om' ? 'Maqaa Qormaataa' : 'Exam Name'}</th>
                    <th className="py-3 px-4">{language === 'om' ? 'Kutaa' : 'Class'}</th>
                    <th className="py-3 px-4">{language === 'om' ? 'Guyyaa' : 'Dates'}</th>
                    <th className="py-3 px-4">{language === 'om' ? 'Gosa Barnootaa' : 'Subjects Included'}</th>
                    <th className="py-3 px-4 text-right">{language === 'om' ? 'Gocha' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredExams.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500">
                        {language === 'om' ? 'Qormaanni kanaan dura hin qophoofne.' : 'No exams scheduled yet.'}
                      </td>
                    </tr>
                  ) : (
                    filteredExams.map((ex) => {
                      const subNames = ex.subjectIds
                        .map((sid) => subjects.find((s) => s.id === sid)?.name || sid)
                        .join(', ');
                      return (
                        <tr key={ex.id} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4 font-semibold text-slate-900">{ex.name}</td>
                          <td className="py-3 px-4 text-slate-700">{ex.className || ex.classId}</td>
                          <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                            {ex.startDate} → {ex.endDate}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">{subNames}</td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setAdmitExam(ex)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#e8f5f1] text-[#0b5546] border border-[#b9ddd2] rounded-lg hover:bg-[#d5ece5] cursor-pointer"
                              >
                                <IdCard className="w-3.5 h-3.5" />
                                {language === 'om' ? 'Kaardii Eeyyamaa' : 'Admit Cards'}
                              </button>
                              {canEdit && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEdit(ex)}
                                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(ex.id)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {admitExam && (
        <ExamAdmitCardModal exam={admitExam} onClose={() => setAdmitExam(null)} />
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 font-heading">
                {editing ? 'Edit Exam' : 'Schedule New Exam'}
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
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Exam Name *</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Semester II Midterm Examination"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Class *</label>
                <select
                  required
                  value={form.classId}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      classId: e.target.value,
                      subjectIds: subjects.filter((s) => s.classId === e.target.value).map((s) => s.id),
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">Select Class</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">End Date *</label>
                  <input
                    type="date"
                    required
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-medium text-slate-700">Subjects *</label>
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = classSubjects.map((s) => s.id);
                      const allSelected = allIds.every((id) => form.subjectIds.includes(id));
                      setForm({ ...form, subjectIds: allSelected ? [] : allIds });
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    Select All
                  </button>
                </div>

                {classSubjects.length === 0 ? (
                  <p className="text-xs text-slate-500">No subjects found for this class. Add subjects first.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 border border-slate-200 rounded-lg">
                    {classSubjects.map((sub) => (
                      <label key={sub.id} className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.subjectIds.includes(sub.id)}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              subjectIds: e.target.checked
                                ? [...form.subjectIds, sub.id]
                                : form.subjectIds.filter((id) => id !== sub.id),
                            })
                          }
                        />
                        <span className="truncate">{sub.name}</span>
                      </label>
                    ))}
                  </div>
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
                  {saving ? 'Saving...' : editing ? 'Update Exam' : 'Schedule Exam'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function MarksModule({ onNavigate }: { onNavigate?: (section: NavSection) => void }) {
  const { user, userProfile, effectiveRole, language, settings } = useAuth();
  const { classes, exams, subjects, students, marks, attendance, teacherSubmissions, documents } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';
  const isAdminRole = effectiveRole === 'admin';
  const isOm = language === 'om';
  const gradeScale = useMemo(() => parseGradingScale(settings?.gradingScaleJson), [settings?.gradingScaleJson]);

  const mySubmissions = useMemo(
    () =>
      user
        ? teacherSubmissions.filter(
            (s) => s.submittedBy === user.uid && s.assessmentType !== 'Student Admission'
          )
        : [],
    [teacherSubmissions, user]
  );

  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || '');
  const [selectedExamId, setSelectedExamId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [assessmentType, setAssessmentType] = useState<AssessmentKind>('Test');
  const [semester, setSemester] = useState<'Semester 1' | 'Semester 2'>('Semester 1');
  const [maxScore, setMaxScore] = useState(100);
  const [draftScores, setDraftScores] = useState<Record<string, { score: string; remarks: string }>>({});
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [submittingReport, setSubmittingReport] = useState(false);
  const [submissionNotes, setSubmissionNotes] = useState('');

  // Report Card Student Selector & Automated Summary Controls (independent of teacher mark entry)
  const [reportStudentId, setReportStudentId] = useState('');
  const [reportExamId, setReportExamId] = useState('');
  const [reportViewMode, setReportViewMode] = useState<'summary' | 'breakdown'>('summary');
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    if (!selectedClassId && classes.length > 0) {
      setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId]);

  const classExams = useMemo(
    () => exams.filter((e) => e.classId === selectedClassId),
    [exams, selectedClassId]
  );

  useEffect(() => {
    if (classExams.length > 0 && !classExams.some((e) => e.id === selectedExamId)) {
      setSelectedExamId(classExams[0].id);
    } else if (classExams.length === 0) {
      setSelectedExamId('');
    }
  }, [classExams, selectedExamId]);

  const activeExam = classExams.find((e) => e.id === selectedExamId);
  const examSubjects = useMemo(() => {
    if (!activeExam) return subjects.filter((s) => s.classId === selectedClassId);
    return subjects.filter(
      (s) => s.classId === selectedClassId && activeExam.subjectIds.includes(s.id)
    );
  }, [activeExam, subjects, selectedClassId]);

  useEffect(() => {
    if (examSubjects.length > 0 && !examSubjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(examSubjects[0].id);
    } else if (examSubjects.length === 0) {
      setSelectedSubjectId('');
    }
  }, [examSubjects, selectedSubjectId]);

  const classStudents = useMemo(
    () => students.filter((s) => s.classId === selectedClassId),
    [students, selectedClassId]
  );

  useEffect(() => {
    const nextDraft: Record<string, { score: string; remarks: string }> = {};
    let detectedMax = 100;
    for (const st of classStudents) {
      const existing = marks.find(
        (m) =>
          m.classId === selectedClassId &&
          m.examId === selectedExamId &&
          m.subjectId === selectedSubjectId &&
          m.studentId === st.id
      );
      if (existing) {
        nextDraft[st.id] = { score: existing.score, remarks: existing.remarks || '' };
        detectedMax = existing.maxScore || 100;
      } else {
        nextDraft[st.id] = { score: '', remarks: '' };
      }
    }
    setDraftScores(nextDraft);
    setMaxScore(detectedMax);
    setValidationError(null);
    setSaveBanner(null);
  }, [classStudents, marks, selectedClassId, selectedExamId, selectedSubjectId]);

  const lockKey =
    selectedClassId && selectedExamId && selectedSubjectId
      ? buildMarkLockKey(selectedClassId, selectedExamId, selectedSubjectId)
      : '';
  const activeLockDoc = useMemo(
    () => (lockKey ? documents.find((d) => d.title === `${MARK_LOCK_PREFIX}${lockKey}`) : undefined),
    [documents, lockKey]
  );
  const isMarksLocked = Boolean(activeLockDoc);
  const isLockedForCurrentUser = isMarksLocked && !isAdminRole;

  const handleSaveMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setSaveBanner(null);

    if (isLockedForCurrentUser) {
      setValidationError('These marks are locked by Admin and cannot be edited.');
      return;
    }

    if (!selectedClassId || !selectedExamId || !selectedSubjectId) {
      setValidationError('Please select a class, exam, and subject.');
      return;
    }

    const entriesToWrite: { studentId: string; score: string; remarks: string }[] = [];
    for (const st of classStudents) {
      const entry = draftScores[st.id];
      const rawScore = (entry?.score || '').trim().toUpperCase();
      if (!rawScore) continue;
      if (rawScore !== 'AB') {
        const num = Number(rawScore);
        if (Number.isNaN(num) || num < 0 || num > maxScore) {
          setValidationError(
            `Invalid score "${rawScore}" for ${st.fullName}. Enter a value between 0 and ${maxScore}, or "AB" for absent.`
          );
          return;
        }
      }
      entriesToWrite.push({
        studentId: st.id,
        score: rawScore,
        remarks: (entry?.remarks || '').trim().slice(0, VALIDATION_LIMITS.remarksMax),
      });
    }

    if (entriesToWrite.length === 0) {
      setValidationError('Enter at least one student mark before saving.');
      return;
    }

    setSaving(true);
    try {
      await ensurePrimaryClassInFirestore(selectedClassId);
      const batch = writeBatch(db);
      for (const item of entriesToWrite) {
        const st = classStudents.find((s) => s.id === item.studentId);
        if (!st) continue;
        const markId = `${selectedExamId}_${selectedSubjectId}_${st.id}`;
        const existingMark = marks.find((m) => m.id === markId);
        const computedGrade = computeLetterGrade(item.score, maxScore, gradeScale);

        if (existingMark) {
          batch.update(doc(db, 'marks', markId), {
            score: item.score,
            maxScore,
            grade: computedGrade,
            remarks: item.remarks,
            studentUserUid: st.userUid || '',
            parentUid: st.parentUid || '',
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, 'marks', markId), {
            classId: selectedClassId,
            examId: selectedExamId,
            subjectId: selectedSubjectId,
            studentId: st.id,
            studentUserUid: st.userUid || '',
            parentUid: st.parentUid || '',
            studentName: st.fullName,
            rollNo: st.rollNo,
            score: item.score,
            maxScore,
            grade: computedGrade,
            remarks: item.remarks,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
      if (user) {
        const clsObj = classes.find((c) => c.id === selectedClassId);
        const exObj = classExams.find((ex) => ex.id === selectedExamId);
        const subObj = examSubjects.find((s) => s.id === selectedSubjectId);
        await logMarkAuditEvent({
          actorUid: user.uid,
          actorName: userProfile?.displayName || (isAdminRole ? 'Admin' : 'Teacher'),
          actorRole: effectiveRole,
          classId: selectedClassId,
          className: clsObj?.name || selectedClassId,
          examName: exObj?.name || selectedExamId,
          subjectName: subObj?.name || selectedSubjectId,
          action: isMarksLocked && isAdminRole ? 'OVERRIDE' : 'SAVE',
          count: entriesToWrite.length,
        });
      }
      setSaveBanner(`Saved ${entriesToWrite.length} mark records cleanly.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'marks/batch');
    } finally {
      setSaving(false);
    }
  };

  // Report Card Student Selection (for all roles: Admin, Teacher, Student, Parent)
  const reportStudentList = canEdit ? classStudents : students;
  const activeReportStudent =
    reportStudentList.find((s) => s.id === reportStudentId) || reportStudentList[0] || null;

  const activeReportClassExams = useMemo(() => {
    if (!activeReportStudent) return [];
    return exams.filter((ex) => ex.classId === activeReportStudent.classId);
  }, [exams, activeReportStudent]);

  useEffect(() => {
    if (reportExamId && !activeReportClassExams.some((ex) => ex.id === reportExamId)) {
      setReportExamId('');
    }
  }, [activeReportClassExams, reportExamId]);

  const activeReportMarks = useMemo(() => {
    if (!activeReportStudent) return [];
    return marks.filter(
      (m) =>
        m.studentId === activeReportStudent.id &&
        (!reportExamId || m.examId === reportExamId)
    );
  }, [activeReportStudent, marks, reportExamId]);

  const activeReportClassSubjectsCount = useMemo(() => {
    if (!activeReportStudent) return 0;
    const assigned = subjects.filter((s) => s.classId === activeReportStudent.classId);
    if (reportExamId) {
      const ex = activeReportClassExams.find((e) => e.id === reportExamId);
      if (ex && ex.subjectIds.length > 0) {
        return assigned.filter((s) => ex.subjectIds.includes(s.id)).length;
      }
    }
    return assigned.length;
  }, [activeReportStudent, subjects, reportExamId, activeReportClassExams]);

  // Automatically aggregate scores per subject across all teachers/exams, skipping AB from denominators
  const computedReport = useMemo(() => {
    const subjectTotals = new Map<
      string,
      { subjectId: string; subjectName: string; score: number; maxScore: number; abCount: number; entryCount: number }
    >();
    let grandEarned = 0;
    let grandMax = 0;
    let abEntries = 0;

    for (const m of activeReportMarks) {
      const subName = subjects.find((s) => s.id === m.subjectId)?.name || m.subjectId;
      const existing = subjectTotals.get(m.subjectId) || {
        subjectId: m.subjectId,
        subjectName: subName,
        score: 0,
        maxScore: 0,
        abCount: 0,
        entryCount: 0,
      };
      if (m.score.trim().toUpperCase() === 'AB') {
        existing.abCount += 1;
        abEntries += 1;
        subjectTotals.set(m.subjectId, existing);
        continue;
      }
      const val = Number(m.score);
      if (!Number.isFinite(val)) continue;
      const maxVal = Number(m.maxScore) > 0 ? Number(m.maxScore) : 100;
      existing.score += val;
      existing.maxScore += maxVal;
      existing.entryCount += 1;
      grandEarned += val;
      grandMax += maxVal;
      subjectTotals.set(m.subjectId, existing);
    }

    const subjectLines = Array.from(subjectTotals.values())
      .map((s) => {
        const roundedScore = Math.round(s.score * 10) / 10;
        const pct = s.maxScore > 0 ? Math.round((s.score / s.maxScore) * 1000) / 10 : 0;
        const grade = s.maxScore > 0 ? computeLetterGrade(String(pct), 100, gradeScale) : 'AB';
        return {
          ...s,
          score: roundedScore,
          pct,
          grade,
        };
      })
      .sort((a, b) => a.subjectName.localeCompare(b.subjectName));

    const earned = Math.round(grandEarned * 10) / 10;
    const total = grandMax;
    const pct = total > 0 ? Math.round((grandEarned / total) * 1000) / 10 : 0;
    const grade = total > 0 ? computeLetterGrade(String(pct), 100, gradeScale) : '—';

    // Deduplicated attendance stats for the active student
    let presentDays = 0;
    let totalAttDays = 0;
    let absentDays = 0;
    if (activeReportStudent) {
      const classDates = new Set<string>();
      const absentDates = new Set<string>();
      for (const sheet of attendance) {
        if (sheet.type !== 'student' || sheet.classId !== activeReportStudent.classId || !sheet.date) continue;
        classDates.add(sheet.date);
        if (sheet.absentIds.includes(activeReportStudent.id)) {
          absentDates.add(sheet.date);
        }
      }
      totalAttDays = classDates.size;
      absentDays = absentDates.size;
      presentDays = Math.max(0, totalAttDays - absentDays);
    }
    const attendanceRate = totalAttDays > 0 ? Math.round((presentDays / totalAttDays) * 100) : null;

    // Class ranking (computed honestly only for Admin/Teacher roles who see full class marks)
    let rank = 0;
    let totalStudentsInClass = 0;
    if (canEdit && activeReportStudent && activeReportMarks.length > 0) {
      const peerTotals = new Map<string, { score: number; maxScore: number }>();
      for (const m of marks) {
        if (m.classId !== activeReportStudent.classId) continue;
        if (reportExamId && m.examId !== reportExamId) continue;
        if (m.score.trim().toUpperCase() === 'AB') continue;
        const val = Number(m.score);
        if (!Number.isFinite(val)) continue;
        const maxVal = Number(m.maxScore) > 0 ? Number(m.maxScore) : 100;
        const prev = peerTotals.get(m.studentId) || { score: 0, maxScore: 0 };
        peerTotals.set(m.studentId, { score: prev.score + val, maxScore: prev.maxScore + maxVal });
      }
      const ranked = Array.from(peerTotals.entries())
        .map(([sid, t]) => ({
          sid,
          avg: t.maxScore > 0 ? Math.round((t.score / t.maxScore) * 1000) / 10 : 0,
          score: Math.round(t.score * 10) / 10,
        }))
        .sort((a, b) => {
          if (b.avg !== a.avg) return b.avg - a.avg;
          return b.score - a.score;
        });
      totalStudentsInClass = ranked.length;
      let prevAvg: number | null = null;
      let prevScore: number | null = null;
      let curRank = 0;
      for (let i = 0; i < ranked.length; i += 1) {
        if (prevAvg === ranked[i].avg && prevScore === ranked[i].score) {
          // tied rank
        } else {
          curRank = i + 1;
          prevAvg = ranked[i].avg;
          prevScore = ranked[i].score;
        }
        if (ranked[i].sid === activeReportStudent.id) {
          rank = curRank;
          break;
        }
      }
    }

    return {
      earned,
      total,
      pct,
      grade,
      abEntries,
      subjectLines,
      scoredSubjectCount: subjectLines.filter((s) => s.maxScore > 0).length,
      attendanceRate,
      presentDays,
      absentDays,
      totalAttDays,
      rank,
      totalStudentsInClass,
    };
  }, [activeReportMarks, activeReportStudent, subjects, gradeScale, attendance, canEdit, marks, reportExamId]);

  const reportCardModalData = useMemo<ReportCardStudentData | null>(() => {
    if (!activeReportStudent) return null;
    const clsName =
      activeReportStudent.className ||
      classes.find((c) => c.id === activeReportStudent.classId)?.name ||
      activeReportStudent.classId;
    return {
      studentId: activeReportStudent.id,
      rollNo: activeReportStudent.rollNo || '',
      fullName: activeReportStudent.fullName,
      classId: activeReportStudent.classId,
      className: clsName,
      parentName: activeReportStudent.parentName || '',
      rank: computedReport.rank,
      totalStudentsInClass: computedReport.totalStudentsInClass,
      subjects: computedReport.subjectLines
        .filter((s) => s.maxScore > 0)
        .map((s) => ({
          subjectId: s.subjectId,
          subjectName: s.subjectName,
          score: s.score,
          maxScore: s.maxScore,
          pct: s.pct,
          grade: s.grade,
        })),
      totalScore: computedReport.earned,
      totalMax: computedReport.total,
      averagePct: computedReport.pct,
      letterGrade: computedReport.grade,
      termLabel: 'Annual Summary',
    };
  }, [activeReportStudent, classes, computedReport]);

  const handleCopyReportSms = async () => {
    if (!activeReportStudent || computedReport.total <= 0) return;
    const school = settings?.schoolName || 'Gefersa Academy';
    const examLabel = reportExamId
      ? activeReportClassExams.find((e) => e.id === reportExamId)?.name || ''
      : isOm
        ? 'Cuunfaa Qormaata Hunda'
        : 'All Exams Cumulative';
    const rankBit =
      computedReport.rank > 0
        ? isOm
          ? `, Sadarkaa ${computedReport.rank}/${computedReport.totalStudentsInClass}`
          : `, Rank ${computedReport.rank}/${computedReport.totalStudentsInClass}`
        : '';
    const text = isOm
      ? `Bu’aa Qabxii (${school}) — ${activeReportStudent.fullName} (${activeReportStudent.className || activeReportStudent.classId}, ${examLabel}): Ida’ama ${computedReport.earned}/${computedReport.total}, Aveerejjii ${computedReport.pct}%, Qubee ${computedReport.grade}${rankBit}.`
      : `Academic Result (${school}) — ${activeReportStudent.fullName} (${activeReportStudent.className || activeReportStudent.classId}, ${examLabel}): Total ${computedReport.earned}/${computedReport.total}, Average ${computedReport.pct}%, Grade ${computedReport.grade}${rankBit}.`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedSummary(true);
    window.setTimeout(() => setCopiedSummary(false), 2000);
  };

  return (
    <div className="space-y-6">
      {canEdit && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 no-print">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Class</label>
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
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Exam</label>
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {classExams.length === 0 ? (
                  <option value="">No exams for class</option>
                ) : (
                  classExams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {examSubjects.length === 0 ? (
                  <option value="">No subjects</option>
                ) : (
                  examSubjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Max Marks</label>
              <input
                type="number"
                min={1}
                max={1000}
                value={maxScore}
                onChange={(e) => setMaxScore(Math.max(1, Number(e.target.value) || 100))}
                className="w-24 px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Assessment Type</label>
              <select
                value={assessmentType}
                onChange={(e) => setAssessmentType(e.target.value as AssessmentKind)}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Test">Test</option>
                <option value="Mid Exam">Mid Exam</option>
                <option value="Assignment">Assignment</option>
                <option value="Final Exam">Final Exam</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Semester</label>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value as 'Semester 1' | 'Semester 2')}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Semester 1">Semester 1</option>
                <option value="Semester 2">Semester 2</option>
              </select>
            </div>
          </div>

          <MarkLockBar
            classId={selectedClassId}
            className={classes.find((c) => c.id === selectedClassId)?.name || selectedClassId}
            examId={selectedExamId}
            examName={classExams.find((ex) => ex.id === selectedExamId)?.name || selectedExamId}
            subjectId={selectedSubjectId}
            subjectName={examSubjects.find((s) => s.id === selectedSubjectId)?.name || selectedSubjectId}
            isLocked={isMarksLocked}
            lockDocId={activeLockDoc?.id}
          />

          {validationError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {validationError}
            </div>
          )}
          {saveBanner && (
            <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-800">
              {saveBanner}
            </div>
          )}

          <form onSubmit={handleSaveMarks}>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4">Roll No</th>
                    <th className="py-2.5 px-4">Student Name</th>
                    <th className="py-2.5 px-4 w-36">Score (or AB)</th>
                    <th className="py-2.5 px-4 w-24">Grade</th>
                    <th className="py-2.5 px-4">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {classStudents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        No students enrolled in this class yet.
                      </td>
                    </tr>
                  ) : (
                    classStudents.map((st) => {
                      const entry = draftScores[st.id] || { score: '', remarks: '' };
                      const liveGrade = entry.score
                        ? computeLetterGrade(entry.score, maxScore, gradeScale)
                        : '—';
                      return (
                        <tr key={st.id}>
                          <td className="py-2.5 px-4 font-mono text-xs text-slate-600 tabular-nums">
                            {st.rollNo}
                          </td>
                          <td className="py-2.5 px-4 font-medium text-slate-900">{st.fullName}</td>
                          <td className="py-2.5 px-4">
                            <input
                              type="text"
                              maxLength={10}
                              disabled={isLockedForCurrentUser}
                              value={entry.score}
                              onChange={(e) =>
                                setDraftScores((prev) => ({
                                  ...prev,
                                  [st.id]: { ...entry, score: e.target.value },
                                }))
                              }
                              placeholder={`0–${maxScore} / AB`}
                              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg tabular-nums disabled:bg-slate-50 disabled:text-slate-400"
                            />
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-slate-800">{liveGrade}</td>
                          <td className="py-2.5 px-4">
                            <input
                              type="text"
                              maxLength={300}
                              disabled={isLockedForCurrentUser}
                              value={entry.remarks}
                              onChange={(e) =>
                                setDraftScores((prev) => ({
                                  ...prev,
                                  [st.id]: { ...entry, remarks: e.target.value },
                                }))
                              }
                              placeholder="Optional teacher remarks"
                              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50 disabled:text-slate-400"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex-1 min-w-[220px]">
                <input
                  type="text"
                  maxLength={400}
                  value={submissionNotes}
                  onChange={(e) => setSubmissionNotes(e.target.value)}
                  placeholder="Optional note when sending marks & student count to Admin..."
                  className="w-full px-3 py-2 text-xs border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={saving || isLockedForCurrentUser || classStudents.length === 0}
                  className="px-5 py-2.5 bg-[#0d7c66] text-white text-sm font-semibold rounded-xl hover:bg-[#0a6351] disabled:opacity-50 whitespace-nowrap"
                >
                  {saving ? 'Saving Marks...' : isLockedForCurrentUser ? 'Locked by Admin' : 'Save Subject Marks'}
                </button>
                <button
                  type="button"
                  disabled={submittingReport || !selectedClassId || classStudents.length === 0}
                  onClick={async () => {
                    if (!user || !selectedClassId) return;
                    const cls = classes.find((c) => c.id === selectedClassId);
                    const ex = classExams.find((e) => e.id === selectedExamId);
                    const sub = examSubjects.find((s) => s.id === selectedSubjectId);
                    const numericScores = classStudents
                      .map((st) => Number(draftScores[st.id]?.score))
                      .filter((n) => !Number.isNaN(n) && n >= 0);
                    const avg =
                      numericScores.length > 0
                        ? Math.round((numericScores.reduce((a, b) => a + b, 0) / numericScores.length) * 10) / 10
                        : 0;
                    setSubmittingReport(true);
                    setSaveBanner(null);
                    try {
                      await setDoc(doc(db, 'teacher_submissions', generateDocId('subm')), {
                        submissionType: selectedExamId && selectedSubjectId ? 'combined' : 'roster_count',
                        assessmentType,
                        semester,
                        classId: selectedClassId,
                        className: cls?.name || '',
                        studentCount: classStudents.length,
                        examId: selectedExamId || '',
                        examName: ex?.name || `${assessmentType} (${semester})`,
                        subjectId: selectedSubjectId || '',
                        subjectName: sub?.name || '',
                        marksCount: numericScores.length,
                        averageScore: avg,
                        notes: submissionNotes.trim().slice(0, 500),
                        status: 'submitted',
                        submittedBy: user.uid,
                        submittedByName: (userProfile?.displayName || 'Teacher').slice(0, 120),
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp(),
                      });
                      setSubmissionNotes('');
                      setSaveBanner(
                        `Submitted ${assessmentType} (${semester}) for ${cls?.name || 'class'} (${classStudents.length} students, ${numericScores.length} marks) to Admin & Registrar.`
                      );
                    } catch (err) {
                      handleFirestoreError(err, OperationType.CREATE, 'teacher_submissions');
                    } finally {
                      setSubmittingReport(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#0b3936] text-white text-sm font-semibold rounded-xl hover:bg-[#0f4c49] disabled:opacity-50 whitespace-nowrap"
                >
                  <Send className="w-4 h-4" />
                  {submittingReport ? 'Sending...' : 'Send Marks to Admin & Registrar'}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {isAdminRole && (
        <section className="bg-[#f6f8f7] border border-[#dce4e0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5 text-sm text-[#0b3936]">
            <ShieldCheck className="w-4 h-4 text-[#0d7c66] shrink-0" />
            <span>
              All teacher continuous assessments (Test, Mid Exam, Assignment, Final Exam) &amp; exam papers are centralized in the{' '}
              <strong className="font-semibold">Admin &amp; Registrar Hub</strong> (
              {teacherSubmissions.filter((s) => s.assessmentType !== 'Student Admission').length}{' '}
              total submissions).
            </span>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('admin_reports')}
              className="px-3.5 py-2 bg-[#0b3936] text-white text-xs font-semibold rounded-lg hover:bg-[#0d7c66] whitespace-nowrap"
            >
              Open Admin &amp; Registrar Hub
            </button>
          )}
        </section>
      )}

      {!isAdminRole && canEdit && (
        <section className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden no-print">
          <div className="px-5 py-4 border-b border-[#e2e8e5] bg-[#f6f8f7] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#0b3936] font-heading">
                My Continuous Assessments Sent to Admin &amp; Registrar
              </h3>
              <p className="text-xs text-slate-500">
                Test, Mid Exam, Assignment, and Final Exam reports sent here go directly to School Administration &amp; Registrar.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#0d7c66] tabular-nums">
              {mySubmissions.length} sent
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e2e8e5] bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Grade / Class</th>
                  <th className="py-3 px-4">Student Count</th>
                  <th className="py-3 px-4">Assessment &amp; Subject Summary</th>
                  <th className="py-3 px-4">Admin &amp; Registrar Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {mySubmissions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500">
                      You have not sent any assessment marks or student count reports yet.
                    </td>
                  </tr>
                ) : (
                  mySubmissions.map((subm) => (
                    <tr key={subm.id} className="hover:bg-[#f6f8f7]/70">
                      <td className="py-3 px-4 font-medium text-slate-800">{subm.className || subm.classId}</td>
                      <td className="py-3 px-4 tabular-nums font-semibold text-[#0b3936]">
                        {subm.studentCount} students
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {subm.assessmentType && (
                          <div className="font-semibold text-[#0d7c66] mb-0.5">
                            {subm.assessmentType}{subm.semester ? ` · ${subm.semester}` : ''}
                          </div>
                        )}
                        {subm.subjectName ? (
                          <div>
                            <span className="font-semibold text-slate-800">{subm.subjectName}</span>
                            {subm.examName ? ` · ${subm.examName}` : ''}
                            <div className="tabular-nums text-slate-500">
                              {subm.marksCount || 0} marks · Avg: {subm.averageScore ?? '—'}%
                            </div>
                          </div>
                        ) : (
                          <span>Roster enrollment count report</span>
                        )}
                        {subm.notes && <div className="text-slate-500 mt-0.5">{subm.notes}</div>}
                        {subm.reviewNotes && (
                          <div className="text-amber-800 mt-0.5 font-medium">Admin Note: {subm.reviewNotes}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-semibold capitalize ${
                            subm.status === 'approved'
                              ? 'text-emerald-700'
                              : subm.status === 'revision_requested'
                                ? 'text-rose-600'
                                : 'text-amber-700'
                          }`}
                        >
                          {subm.status === 'revision_requested' ? 'Revision Requested' : subm.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {canEdit && <MarkAuditLogPanel />}

      {/* Automated Report Card & Printable Marksheet (Accessible to Admin, Teacher, Student & Parent) */}
      <section className="bg-white border border-[#d2e6fa] rounded-xl overflow-hidden print-reset">
        <div className="px-5 py-4 bg-[#edf5fd] border-b border-[#d2e6fa] flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-[#0e82e0]" />
              <div>
                <h3 className="text-base font-bold text-[#17365d] font-heading">
                  {isOm
                    ? 'Kaardii Gabaasaa Ofumaan Hojjetamu'
                    : 'Automated Student Report Card'}
                </h3>
                <p className="text-[11px] text-[#17365d]/75">
                  {isOm
                    ? 'Qabxiin gosa barnootaa hunda irraa ofumaan walitti ida’amee sadarkaa fi aveerejjii kenna.'
                    : 'Automatically aggregates subject marks from all teachers to compute final totals, averages, and grades.'}
                </p>
              </div>
            </div>
            {reportStudentList.length > 0 && (
              <select
                value={activeReportStudent?.id || ''}
                onChange={(e) => setReportStudentId(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium border border-[#d2e6fa] rounded-lg bg-white text-[#17365d]"
              >
                {reportStudentList.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.fullName} ({st.rollNo})
                  </option>
                ))}
              </select>
            )}
            <select
              value={reportExamId}
              onChange={(e) => setReportExamId(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium border border-[#d2e6fa] rounded-lg bg-white text-[#17365d]"
            >
              <option value="">
                {isOm ? 'Qormaata Hunda (Waliigala)' : 'All Exams (Cumulative)'}
              </option>
              {activeReportClassExams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && computedReport.total > 0 && (
              <button
                type="button"
                onClick={handleCopyReportSms}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#d2e6fa] bg-white text-[#17365d] text-xs font-semibold rounded-lg hover:bg-[#dcebfa]"
              >
                {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedSummary ? (isOm ? 'Koppii Ta’e' : 'Copied') : isOm ? 'SMS Koppii' : 'Copy SMS'}
              </button>
            )}
            {reportCardModalData && computedReport.total > 0 && (
              <button
                type="button"
                onClick={() => setReportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#0e82e0] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6ec2]"
              >
                <FileText className="w-3.5 h-3.5" />
                {isOm ? 'Kaardii A4 Bani' : 'Official A4 Card'}
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#d2e6fa] bg-white text-[#17365d] text-xs font-semibold rounded-lg hover:bg-[#dcebfa]"
            >
              <Printer className="w-3.5 h-3.5" />
              {isOm ? 'Printii' : 'Print'}
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          {!activeReportStudent ? (
            <p className="py-8 text-sm text-slate-500 text-center">
              {isOm
                ? 'Profaayiliin barataa ammaaf walitti hin hidhamne. Maaloo adimiinii mana barumsaa qunnamaa.'
                : 'No student profile linked yet. Ask an administrator to link your account.'}
            </p>
          ) : (
            <div className="space-y-5">
              {/* Student & School Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#d2e6fa] pb-4">
                <div className="flex items-center gap-3">
                  <BrandLogo size="sm" />
                  <div>
                    <div className="text-base font-bold text-[#17365d] font-heading">
                      {settings?.schoolName || 'Gefersa Academy'}
                    </div>
                    <div className="text-xs text-[#0e82e0] font-medium">
                      {isOm
                        ? 'Gabaasa Bu’aa Barnootaa Ofumaan Shallagame'
                        : 'Official Automated Academic Progress Report'}{' '}
                      · {settings?.academicYear || '2026/2027'}
                    </div>
                  </div>
                </div>
                <div className="text-right text-xs text-slate-600">
                  <div className="font-bold text-[#17365d] text-sm">{activeReportStudent.fullName}</div>
                  <div className="tabular-nums">
                    Roll No: {activeReportStudent.rollNo || '—'} ·{' '}
                    {activeReportStudent.className || activeReportStudent.classId}
                  </div>
                </div>
              </div>

              {/* Automated KPI Strip */}
              {activeReportMarks.length > 0 && (
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                  <div className="bg-[#e3f0fc] border border-[#d2e6fa] rounded-xl p-3">
                    <div className="text-[10px] font-semibold uppercase text-[#17365d]/70">
                      {isOm ? 'Ida’ama' : 'Total Score'}
                    </div>
                    <div className="text-lg font-bold text-[#17365d] tabular-nums mt-0.5">
                      {computedReport.earned} / {computedReport.total}
                    </div>
                  </div>
                  <div className="bg-[#3ea2f4] border border-[#2d92e5] rounded-xl p-3 text-white">
                    <div className="text-[10px] font-semibold uppercase text-sky-100">
                      {isOm ? 'Aveerejjii' : 'Average %'}
                    </div>
                    <div className="text-lg font-bold tabular-nums mt-0.5">
                      {computedReport.pct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="bg-[#e3f0fc] border border-[#d2e6fa] rounded-xl p-3">
                    <div className="text-[10px] font-semibold uppercase text-[#17365d]/70">
                      {isOm ? 'Qubee / Sadarkaa' : 'Final Grade'}
                    </div>
                    <div className="text-lg font-bold text-[#0e82e0] mt-0.5">
                      {computedReport.grade}
                      {computedReport.rank > 0 && (
                        <span className="ml-2 text-xs font-semibold text-[#17365d] tabular-nums">
                          ({isOm ? 'Sad.' : 'Rank'} {computedReport.rank}/{computedReport.totalStudentsInClass})
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="bg-[#e3f0fc] border border-[#d2e6fa] rounded-xl p-3">
                    <div className="text-[10px] font-semibold uppercase text-[#17365d]/70">
                      {isOm ? 'Gosa Barnootaa' : 'Subjects Scored'}
                    </div>
                    <div className="text-lg font-bold text-[#17365d] tabular-nums mt-0.5">
                      {computedReport.scoredSubjectCount}
                      {activeReportClassSubjectsCount > 0 ? ` / ${activeReportClassSubjectsCount}` : ''}
                    </div>
                  </div>
                  <div
                    className={`col-span-2 lg:col-span-1 rounded-xl p-3 border ${
                      computedReport.absentDays > 20
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : computedReport.pct >= 50
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    <div className="text-[10px] font-semibold uppercase opacity-80">
                      {isOm ? 'Haala / Hordoffii' : 'Status / Attendance'}
                    </div>
                    <div className="text-sm font-bold mt-0.5">
                      {computedReport.absentDays > 20
                        ? isOm ? 'Hafinsa (>20)' : 'Hold (>20 Abs)'
                        : computedReport.pct >= 50
                          ? isOm ? 'Darbeera (Pass)' : 'Promoted / Pass'
                          : isOm ? 'Gargaarsa Barbaada' : 'Needs Support'}
                    </div>
                    {computedReport.attendanceRate !== null && (
                      <div className="text-[10px] tabular-nums opacity-80">
                        {computedReport.attendanceRate}% ({computedReport.absentDays} {isOm ? 'hafan' : 'absent'})
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Warnings for Missing Subjects or >20 Absent Days */}
              {activeReportClassSubjectsCount > 0 &&
                computedReport.scoredSubjectCount > 0 &&
                computedReport.scoredSubjectCount < activeReportClassSubjectsCount && (
                  <div className="p-2.5 rounded-lg bg-[#edf5fd] border border-[#d2e6fa] text-xs text-[#17365d] flex items-center gap-2 no-print">
                    <AlertTriangle className="w-4 h-4 text-[#0e82e0] shrink-0" />
                    <span>
                      {isOm
                        ? `Gosa barnootaa ${activeReportClassSubjectsCount} keessaa ${computedReport.scoredSubjectCount} qabxiin galmaa’eera; kan hafan yeroo barsiisonni galchan ofumaan ida’ama.`
                        : `${computedReport.scoredSubjectCount} of ${activeReportClassSubjectsCount} class subjects currently have scores; remaining subjects will aggregate automatically once entered.`}
                    </span>
                  </div>
                )}

              {computedReport.absentDays > 20 && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>
                    {isOm
                      ? `Barataan kun guyyaa ${computedReport.absentDays} waan hafeef ulaagaa qormaata xumuraa (>20 guyyaa) hin guutu.`
                      : `This student has ${computedReport.absentDays} cumulative absent days, exceeding the 20-day limit for final exam eligibility.`}
                  </span>
                </div>
              )}

              {/* Summary vs Assessment Breakdown Tabs */}
              {activeReportMarks.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 no-print">
                  <div className="inline-flex items-center p-1 bg-[#edf5fd] rounded-lg gap-1">
                    <button
                      type="button"
                      onClick={() => setReportViewMode('summary')}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                        reportViewMode === 'summary'
                          ? 'bg-[#0e82e0] text-white'
                          : 'text-[#17365d] hover:bg-[#dcebfa]'
                      }`}
                    >
                      {isOm ? 'Cuunfaa Gosa Barnootaa (Auto)' : 'Subject Summary (Auto)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportViewMode('breakdown')}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                        reportViewMode === 'breakdown'
                          ? 'bg-[#0e82e0] text-white'
                          : 'text-[#17365d] hover:bg-[#dcebfa]'
                      }`}
                    >
                      {isOm ? 'Qabxiiwwan Tokko Tokkoon' : 'Exam Breakdown'} ({activeReportMarks.length})
                    </button>
                  </div>
                  {computedReport.abEntries > 0 && (
                    <span className="text-[11px] text-amber-700 font-medium">
                      {computedReport.abEntries}{' '}
                      {isOm ? 'qormaata AB (hin dhiyaanne) ida’ama irraa hambifame' : 'AB mark(s) excluded from totals'}
                    </span>
                  )}
                </div>
              )}

              {/* Table */}
              <div className="overflow-x-auto border border-[#d2e6fa] rounded-xl">
                {activeReportMarks.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500">
                    {isOm
                      ? 'Filannoo kanaaf qabxiin galmaa’e ammaaf hin jiru.'
                      : 'No marks recorded for this selection yet.'}
                  </div>
                ) : reportViewMode === 'summary' ? (
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#0e82e0] text-white text-[11px] font-semibold uppercase tracking-wider">
                        <th className="py-2.5 px-4">#</th>
                        <th className="py-2.5 px-4">{isOm ? 'Gosa Barnootaa' : 'Subject'}</th>
                        <th className="py-2.5 px-4 text-right">{isOm ? 'Ida’ama Qabxii' : 'Total Score'}</th>
                        <th className="py-2.5 px-4 text-right">{isOm ? 'Olaanaa' : 'Max'}</th>
                        <th className="py-2.5 px-4 text-right">%</th>
                        <th className="py-2.5 px-4 text-center">{isOm ? 'Qubee' : 'Grade'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#d2e6fa]/60">
                      {computedReport.subjectLines.map((line, idx) => (
                        <tr key={line.subjectId} className={idx % 2 === 1 ? 'bg-[#f5f9fe]' : 'bg-white'}>
                          <td className="py-2.5 px-4 tabular-nums text-slate-500">{idx + 1}</td>
                          <td className="py-2.5 px-4 font-semibold text-[#17365d]">
                            {line.subjectName}
                            {line.abCount > 0 && (
                              <span className="ml-2 text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                {line.abCount} AB
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums font-bold text-[#17365d]">
                            {line.maxScore > 0 ? line.score : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-slate-500">
                            {line.maxScore > 0 ? line.maxScore : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums font-semibold">
                            {line.maxScore > 0 ? `${line.pct.toFixed(1)}%` : 'AB'}
                          </td>
                          <td className="py-2.5 px-4 text-center font-bold text-[#0e82e0]">
                            {line.grade}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-[#e3f0fc] font-bold text-[#17365d] border-t-2 border-[#0e82e0]">
                        <td colSpan={2} className="py-2.5 px-4">
                          {isOm ? 'Ida’ama Waliigalaa (Grand Total)' : 'Grand Total'}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums">{computedReport.earned}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">{computedReport.total}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">
                          {computedReport.pct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-4 text-center text-[#0e82e0]">{computedReport.grade}</td>
                      </tr>
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#f5f9fe] border-b border-[#d2e6fa] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-4">{isOm ? 'Gosa Barnootaa' : 'Subject'}</th>
                        <th className="py-2.5 px-4">{isOm ? 'Qormaata' : 'Exam'}</th>
                        <th className="py-2.5 px-4 text-right">{isOm ? 'Qabxii' : 'Score'}</th>
                        <th className="py-2.5 px-4 text-center">{isOm ? 'Qubee' : 'Grade'}</th>
                        <th className="py-2.5 px-4">{isOm ? 'Yaada' : 'Remarks'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeReportMarks.map((m) => {
                        const sub = subjects.find((s) => s.id === m.subjectId);
                        const ex = exams.find((e) => e.id === m.examId);
                        return (
                          <tr key={m.id}>
                            <td className="py-2.5 px-4 font-semibold text-[#17365d]">
                              {sub?.name || m.subjectId}
                            </td>
                            <td className="py-2.5 px-4 text-slate-600">{ex?.name || m.examId}</td>
                            <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-[#17365d]">
                              {m.score} / {m.maxScore}
                            </td>
                            <td className="py-2.5 px-4 text-center font-bold text-[#0e82e0]">
                              {m.grade || '—'}
                            </td>
                            <td className="py-2.5 px-4 text-slate-600">{m.remarks || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {reportModalOpen && reportCardModalData && (
        <ReportCardModal
          data={reportCardModalData}
          readOnly={!canEdit}
          onClose={() => setReportModalOpen(false)}
        />
      )}
    </div>
  );
}
