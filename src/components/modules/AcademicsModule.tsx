import React, { useEffect, useMemo, useState } from 'react';
import { CheckSquare, IdCard, Pencil, Plus, Printer, Send, ShieldCheck, Trash2, X } from 'lucide-react';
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
  const { user, userProfile, effectiveRole, settings } = useAuth();
  const { classes, exams, subjects, students, marks, teacherSubmissions, documents } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';
  const isAdminRole = effectiveRole === 'admin';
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

  // Report Card Student Selector
  const [reportStudentId, setReportStudentId] = useState('');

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

  // Report Card Student Selection (for all roles)
  const reportStudentList = canEdit ? classStudents : students;
  const activeReportStudent =
    reportStudentList.find((s) => s.id === reportStudentId) || reportStudentList[0] || null;
  const activeReportMarks = useMemo(() => {
    if (!activeReportStudent) return [];
    return marks.filter(
      (m) =>
        m.studentId === activeReportStudent.id &&
        (!selectedExamId || m.examId === selectedExamId)
    );
  }, [activeReportStudent, marks, selectedExamId]);

  const reportSummary = useMemo(() => {
    let earned = 0;
    let total = 0;
    for (const m of activeReportMarks) {
      if (m.score.toUpperCase() === 'AB') continue;
      const val = Number(m.score);
      if (!Number.isNaN(val)) {
        earned += val;
        total += m.maxScore || 100;
      }
    }
    const pct = total > 0 ? Math.round((earned / total) * 1000) / 10 : 0;
    return { earned, total, pct, grade: total > 0 ? computeLetterGrade(String(pct), 100, gradeScale) : '—' };
  }, [activeReportMarks, gradeScale]);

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

      {/* Report Card & Printable Marksheet */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 print-reset">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 no-print">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-base font-bold text-slate-900 font-heading">
              Student Report Card
            </h3>
            {reportStudentList.length > 0 && (
              <select
                value={activeReportStudent?.id || ''}
                onChange={(e) => setReportStudentId(e.target.value)}
                className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {reportStudentList.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.fullName} ({st.rollNo})
                  </option>
                ))}
              </select>
            )}
            {exams.length > 0 && (
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">All Exams</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50"
          >
            <Printer className="w-4 h-4" />
            Print Report Card
          </button>
        </div>

        {!activeReportStudent ? (
          <p className="py-8 text-sm text-slate-500 text-center">
            No student profile linked yet. Ask an administrator to link your account.
          </p>
        ) : (
          <div className="pt-5 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <BrandLogo size="sm" />
                <div>
                  <div className="text-base font-bold text-slate-900 font-heading">
                    {settings?.schoolName || 'Gefersa Academy'}
                  </div>
                  <div className="text-xs text-slate-500">
                    Official Academic Progress Report · {settings?.academicYear || '2025–2026'}
                  </div>
                </div>
              </div>
              <div className="text-right text-xs text-slate-600">
                <div className="font-semibold text-slate-900">{activeReportStudent.fullName}</div>
                <div className="tabular-nums">
                  Roll No: {activeReportStudent.rollNo} · {activeReportStudent.className || activeReportStudent.classId}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4">Subject</th>
                    <th className="py-2.5 px-4">Exam</th>
                    <th className="py-2.5 px-4">Score</th>
                    <th className="py-2.5 px-4">Grade</th>
                    <th className="py-2.5 px-4">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {activeReportMarks.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        No marks recorded for this selection yet.
                      </td>
                    </tr>
                  ) : (
                    activeReportMarks.map((m) => {
                      const sub = subjects.find((s) => s.id === m.subjectId);
                      const ex = exams.find((e) => e.id === m.examId);
                      return (
                        <tr key={m.id}>
                          <td className="py-2.5 px-4 font-medium text-slate-900">
                            {sub?.name || m.subjectId}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{ex?.name || m.examId}</td>
                          <td className="py-2.5 px-4 tabular-nums font-semibold text-slate-900">
                            {m.score} / {m.maxScore}
                          </td>
                          <td className="py-2.5 px-4 font-bold text-teal-700">{m.grade || '—'}</td>
                          <td className="py-2.5 px-4 text-slate-600">{m.remarks || '—'}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {activeReportMarks.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-200 text-sm">
                <div className="text-slate-600 tabular-nums">
                  Total Earned: <span className="font-bold text-slate-900">{reportSummary.earned}</span> / {reportSummary.total}
                </div>
                <div className="text-slate-600 tabular-nums">
                  Overall Average: <span className="font-bold text-slate-900">{reportSummary.pct}%</span> · Overall Grade:{' '}
                  <span className="font-bold text-teal-700">{reportSummary.grade}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
