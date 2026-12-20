import React, { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Download,
  Eye,
  EyeOff,
  Pencil,
  Printer,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { compressImageToDataUrl, isSafeImageDataUrl } from '../../lib/imageUtils';
import { maskEmail, maskPhone, maskText } from '../../lib/privacyUtils';
import { ensurePrimaryClassInFirestore } from '../../lib/seedData';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  VALIDATION_LIMITS,
  type RegistrationRequest,
  type Student,
  type TeacherSubmission,
} from '../../types/school';
import {
  GRADE_TO_CLASS_ID,
  StudentRegistrationModal,
  type StudentRecord,
} from './StudentRegistrationModal';
import { HealthEmergencyPanel } from './HealthEmergencyPanel';

interface ParsedStudentAdmission {
  submission: TeacherSubmission;
  record: StudentRecord;
}

function buildValidStudentPayload(
  record: StudentRecord,
  classId: string,
  className: string
) {
  const parts = record.fullName.trim().split(/\s+/).filter(Boolean);
  const firstName = (parts[0] || record.fullName.trim() || 'Student').slice(
    0,
    VALIDATION_LIMITS.firstNameMax
  );
  const middleName = (parts.length > 2 ? parts.slice(1, -1).join(' ') : '').slice(
    0,
    VALIDATION_LIMITS.firstNameMax
  );
  const lastName = (parts.length > 1 ? parts[parts.length - 1] : firstName).slice(
    0,
    VALIDATION_LIMITS.lastNameMax
  );
  const fullName = record.fullName.trim().slice(0, VALIDATION_LIMITS.fullNameMax);
  const address = record.address.trim().slice(0, VALIDATION_LIMITS.addressMax);
  const phone = record.phone.trim().slice(0, VALIDATION_LIMITS.phoneMax);
  return {
    rollNo: record.admNo.trim().slice(0, VALIDATION_LIMITS.rollNoMax),
    firstName,
    middleName,
    lastName,
    fullName,
    email: '',
    phone,
    gender: record.gender === 'Dubara' ? ('Female' as const) : ('Male' as const),
    dob: record.dob.trim().slice(0, 30),
    doj: new Date().toISOString().slice(0, 10),
    bloodGroup: '',
    classId,
    className: className.slice(0, VALIDATION_LIMITS.classNameMax),
    address,
    permanentAddress: address,
    zipcode: '',
    parentName: record.parentName.trim().slice(0, 140),
    parentEmail: '',
    parentPhone: phone,
    userUid: '',
    parentUid: '',
    photoDataUrl: '',
  };
}

export function StudentsModule({ globalSearch }: { globalSearch: string }) {
  const { user, userProfile, settings, effectiveRole, language } = useAuth();
  const { students, classes, marks, users, attendance, subjects, payments, teacherSubmissions } =
    useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';
  const isAdminRole = effectiveRole === 'admin';
  const canViewFees = effectiveRole === 'admin' || effectiveRole === 'finance';

  const [localSearch, setLocalSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [genderFilter, setGenderFilter] = useState<'all' | 'Male' | 'Female' | 'Other'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [viewing, setViewing] = useState<Student | null>(null);
  const [studentsTab, setStudentsTab] = useState<'directory' | 'health'>('directory');
  const [showPrivateDetails, setShowPrivateDetails] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [regFeedback, setRegFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [decidingSubId, setDecidingSubId] = useState<string | null>(null);

  const [form, setForm] = useState({
    rollNo: '',
    firstName: '',
    middleName: '',
    lastName: '',
    email: '',
    phone: '',
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    dob: '',
    doj: new Date().toISOString().slice(0, 10),
    bloodGroup: '',
    classId: '',
    address: '',
    permanentAddress: '',
    zipcode: '',
    parentName: '',
    parentEmail: '',
    parentPhone: '',
    sameAsCurrent: false,
    photoDataUrl: '',
  });
  const [photoBusy, setPhotoBusy] = useState(false);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setPhotoBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 480, 220000);
      setForm((prev) => ({ ...prev, photoDataUrl: dataUrl }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload photo.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const feePendingByStudent = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of payments) {
      if (p.status !== 'paid') {
        map.set(p.studentId, (map.get(p.studentId) || 0) + (Number(p.amount) || 0));
      }
    }
    return map;
  }, [payments]);

  const filteredStudents = useMemo(() => {
    const q = (localSearch.trim() || globalSearch.trim()).toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'all' && s.classId !== classFilter) return false;
      if (genderFilter !== 'all' && s.gender !== genderFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.rollNo.toLowerCase().includes(q) ||
        (s.className || '').toLowerCase().includes(q) ||
        (s.parentName || '').toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q)
      );
    });
  }, [students, classFilter, genderFilter, localSearch, globalSearch]);

  const studentAdmissionSubmissions = useMemo<ParsedStudentAdmission[]>(() => {
    const items: ParsedStudentAdmission[] = [];
    for (const sub of teacherSubmissions) {
      if (sub.assessmentType !== 'Student Admission' || !sub.examBody) continue;
      try {
        const parsed = JSON.parse(sub.examBody) as StudentRecord;
        if (parsed && typeof parsed.admNo === 'string' && typeof parsed.fullName === 'string') {
          items.push({ submission: sub, record: parsed });
        }
      } catch {
        // Skip malformed admission record payloads.
      }
    }
    const statusRank = (s: TeacherSubmission['status']) =>
      s === 'submitted' ? 0 : s === 'revision_requested' ? 1 : 2;
    return items.sort((a, b) => statusRank(a.submission.status) - statusRank(b.submission.status));
  }, [teacherSubmissions]);

  const pendingStudentAdmissionsCount = useMemo(
    () => studentAdmissionSubmissions.filter((item) => item.submission.status === 'submitted').length,
    [studentAdmissionSubmissions]
  );

  const handleSaveFromModal = async (record: StudentRecord) => {
    setRegFeedback(null);
    const mappedClassId = GRADE_TO_CLASS_ID[record.grade];
    const matchedClass = classes.find((c) => c.id === mappedClassId);
    const classId = matchedClass?.id || mappedClassId;
    const className = matchedClass?.name || record.grade;

    const duplicateInRoster = students.find(
      (s) => s.classId === classId && s.rollNo.toLowerCase() === record.admNo.trim().toLowerCase()
    );
    if (duplicateInRoster) {
      throw new Error(
        language === 'om'
          ? `Lakkoofsi galmee "${record.admNo}" kutaa ${className} keessatti duraan jira.`
          : `Admission number "${record.admNo}" is already assigned in ${className}.`
      );
    }

    const duplicateInPending = studentAdmissionSubmissions.find(
      (item) =>
        item.submission.status === 'submitted' &&
        item.record.admNo.toLowerCase() === record.admNo.trim().toLowerCase()
    );
    if (duplicateInPending) {
      throw new Error(
        language === 'om'
          ? `Lakkoofsi galmee "${record.admNo}" eeyyama adimiinii eegaa jira.`
          : `Admission number "${record.admNo}" already has a pending approval request.`
      );
    }

    if (effectiveRole === 'admin' && record.status === 'APPROVED') {
      await ensurePrimaryClassInFirestore(classId);
      const newId = generateDocId('stu');
      const payload = buildValidStudentPayload(record, classId, className);
      await setDoc(doc(db, 'students', newId), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRegFeedback({
        type: 'success',
        text:
          language === 'om'
            ? `Barataan ${record.fullName} (${record.admNo}) kallattiin mirkanaa’ee (${className}) galmaa’eera.`
            : `${record.fullName} (${record.admNo}) was approved and enrolled directly in ${className}.`,
      });
      return;
    }

    if (!user?.uid) {
      throw new Error(
        language === 'om'
          ? 'Akkaawuntiin kee hin argamne. Irra deebi’ii seeni.'
          : 'You must be signed in to submit a student registration.'
      );
    }

    const subId = generateDocId('subm');
    const serialized = JSON.stringify(record).slice(0, 15000);
    const notesText = (record.notes || `Parent: ${record.parentName} (${record.phone})`).slice(
      0,
      500
    );
    await setDoc(doc(db, 'teacher_submissions', subId), {
      submissionType: 'roster_count',
      assessmentType: 'Student Admission',
      semester: record.session.slice(0, 40),
      classId,
      className: className.slice(0, 80),
      studentCount: 1,
      examName: `${record.admNo} — ${record.fullName}`.slice(0, 120),
      examBody: serialized,
      notes: notesText,
      status: 'submitted',
      submittedBy: user.uid,
      submittedByName: (userProfile?.displayName || user.email || 'Teacher').slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setRegFeedback({
      type: 'success',
      text:
        language === 'om'
          ? `Iyyannoon galmee ${record.fullName} (${record.admNo}) eeyyama Adimiiniif ergameera.`
          : `Registration for ${record.fullName} (${record.admNo}) was submitted for Admin approval.`,
    });
  };

  const handleApproveAdmission = async (item: ParsedStudentAdmission) => {
    if (!isAdminRole || !user?.uid) return;
    setRegFeedback(null);
    const { submission, record } = item;
    const mappedClassId = GRADE_TO_CLASS_ID[record.grade] || submission.classId;
    const matchedClass = classes.find((c) => c.id === mappedClassId);
    const classId = matchedClass?.id || mappedClassId;
    const className = matchedClass?.name || submission.className || record.grade;

    const duplicate = students.find(
      (s) => s.classId === classId && s.rollNo.toLowerCase() === record.admNo.trim().toLowerCase()
    );
    if (duplicate) {
      setRegFeedback({
        type: 'error',
        text:
          language === 'om'
            ? `Lakkoofsi galmee "${record.admNo}" kutaa ${className} keessatti duraan jira.`
            : `Cannot approve: Admission number "${record.admNo}" already exists in ${className}.`,
      });
      return;
    }

    setDecidingSubId(submission.id);
    try {
      await ensurePrimaryClassInFirestore(classId);
      const batch = writeBatch(db);
      const newStudentId = generateDocId('stu');
      const payload = buildValidStudentPayload(record, classId, className);
      batch.set(doc(db, 'students', newStudentId), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'teacher_submissions', submission.id), {
        status: 'approved',
        reviewedBy: user.uid,
        reviewedByName: (userProfile?.displayName || user.email || 'Admin').slice(0, 120),
        reviewNotes: 'Approved and added to student roster.',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setRegFeedback({
        type: 'success',
        text:
          language === 'om'
            ? `${record.fullName} (${record.admNo}) mirkanaa’ee tarree barattootaatti dabalameera.`
            : `${record.fullName} (${record.admNo}) approved and added to the student roster.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `teacher_submissions/${submission.id}`);
    } finally {
      setDecidingSubId(null);
    }
  };

  const handleRejectAdmission = async (item: ParsedStudentAdmission) => {
    if (!isAdminRole || !user?.uid) return;
    setRegFeedback(null);
    setDecidingSubId(item.submission.id);
    try {
      await updateDoc(doc(db, 'teacher_submissions', item.submission.id), {
        status: 'revision_requested',
        reviewedBy: user.uid,
        reviewedByName: (userProfile?.displayName || user.email || 'Admin').slice(0, 120),
        reviewNotes: 'Rejected by Admin.',
        updatedAt: serverTimestamp(),
      });
      setRegFeedback({
        type: 'success',
        text:
          language === 'om'
            ? `Iyyannoon galmee ${item.record.fullName} (${item.record.admNo}) kufaa taasifameera.`
            : `Registration request for ${item.record.fullName} (${item.record.admNo}) was rejected.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `teacher_submissions/${item.submission.id}`);
    } finally {
      setDecidingSubId(null);
    }
  };

  const openEditModal = (st: Student) => {
    setEditing(st);
    setErrorMsg(null);
    setForm({
      rollNo: st.rollNo,
      firstName: st.firstName,
      middleName: st.middleName || '',
      lastName: st.lastName,
      email: st.email || '',
      phone: st.phone || '',
      gender: st.gender,
      dob: st.dob || '',
      doj: st.doj || '',
      bloodGroup: st.bloodGroup || '',
      classId: st.classId,
      address: st.address || '',
      permanentAddress: st.permanentAddress || '',
      zipcode: st.zipcode || '',
      parentName: st.parentName || '',
      parentEmail: st.parentEmail || '',
      parentPhone: st.parentPhone || '',
      sameAsCurrent: Boolean(st.address && st.address === st.permanentAddress),
      photoDataUrl: st.photoDataUrl || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!form.classId) {
      setErrorMsg('Please select a class first.');
      return;
    }

    const rollTrimmed = form.rollNo.trim();
    const duplicateRoll = students.find(
      (s) =>
        s.classId === form.classId &&
        s.rollNo.toLowerCase() === rollTrimmed.toLowerCase() &&
        s.id !== editing?.id
    );
    if (duplicateRoll) {
      setErrorMsg(`Roll number "${rollTrimmed}" is already assigned in this class.`);
      return;
    }

    const selectedClass = classes.find((c) => c.id === form.classId);
    if (selectedClass && (!editing || editing.classId !== form.classId)) {
      const currentEnrolled = students.filter((s) => s.classId === form.classId).length;
      if (currentEnrolled >= selectedClass.capacity) {
        setErrorMsg(
          `${selectedClass.name} has reached full capacity (${currentEnrolled}/${selectedClass.capacity}). Increase class capacity or choose another class.`
        );
        return;
      }
    }

    const fullName = [form.firstName.trim(), form.middleName.trim(), form.lastName.trim()]
      .filter(Boolean)
      .join(' ')
      .slice(0, VALIDATION_LIMITS.fullNameMax);

    const matchedStudentUser = form.email.trim()
      ? users.find((u) => u.email.toLowerCase() === form.email.trim().toLowerCase())
      : undefined;
    const matchedParentUser = form.parentEmail.trim()
      ? users.find((u) => u.email.toLowerCase() === form.parentEmail.trim().toLowerCase())
      : undefined;

    const payload = {
      rollNo: rollTrimmed.slice(0, VALIDATION_LIMITS.rollNoMax),
      firstName: form.firstName.trim().slice(0, VALIDATION_LIMITS.firstNameMax),
      middleName: form.middleName.trim().slice(0, VALIDATION_LIMITS.firstNameMax),
      lastName: form.lastName.trim().slice(0, VALIDATION_LIMITS.lastNameMax),
      fullName,
      email: form.email.trim().slice(0, VALIDATION_LIMITS.emailMax),
      phone: form.phone.trim().slice(0, VALIDATION_LIMITS.phoneMax),
      gender: form.gender,
      dob: form.dob.trim().slice(0, 30),
      doj: form.doj.trim().slice(0, 30),
      bloodGroup: form.bloodGroup.trim().slice(0, 15),
      classId: form.classId,
      className: (selectedClass?.name || '').slice(0, VALIDATION_LIMITS.classNameMax),
      address: form.address.trim().slice(0, VALIDATION_LIMITS.addressMax),
      permanentAddress: (form.sameAsCurrent ? form.address : form.permanentAddress)
        .trim()
        .slice(0, VALIDATION_LIMITS.addressMax),
      zipcode: form.zipcode.trim().slice(0, 20),
      parentName: form.parentName.trim().slice(0, 140),
      parentEmail: form.parentEmail.trim().slice(0, VALIDATION_LIMITS.emailMax),
      parentPhone: form.parentPhone.trim().slice(0, VALIDATION_LIMITS.phoneMax),
      userUid: editing?.userUid || matchedStudentUser?.uid || '',
      parentUid: editing?.parentUid || matchedParentUser?.uid || '',
      photoDataUrl: form.photoDataUrl || '',
    };

    setSaving(true);
    try {
      await ensurePrimaryClassInFirestore(form.classId);
      if (editing) {
        await updateDoc(doc(db, 'students', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        const newId = generateDocId('stu');
        await setDoc(doc(db, 'students', newId), {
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
        editing ? `students/${editing.id}` : 'students'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'students', id));
      setSelectedIds((prev) => prev.filter((item) => item !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `students/${id}`);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const id of selectedIds) {
        batch.delete(doc(db, 'students', id));
      }
      await batch.commit();
      setSelectedIds([]);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'students/bulk');
    }
  };

  const exportCsv = () => {
    const headers = ['Roll No', 'Full Name', 'Class', 'Gender', 'Email', 'Phone', 'Parent Name', 'Parent Phone'];
    const rows = filteredStudents.map((s) => [
      s.rollNo,
      s.fullName,
      s.className || '',
      s.gender,
      s.email || '',
      s.phone || '',
      s.parentName || '',
      s.parentPhone || '',
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'gefersa-academy-students.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const hasActiveFilters = Boolean(localSearch.trim() || classFilter !== 'all' || genderFilter !== 'all');

  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="bg-white border border-[#dce4e0] rounded-xl p-2 flex flex-wrap items-center gap-1.5 no-print">
          <button
            type="button"
            onClick={() => setStudentsTab('directory')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              studentsTab === 'directory' ? 'bg-[#0b3936] text-white' : 'text-slate-700 hover:bg-[#f4f9f6]'
            }`}
          >
            {language === 'om' ? 'Galmee Barattootaa' : 'Student Directory'}
          </button>
          <button
            type="button"
            onClick={() => setStudentsTab('health')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              studentsTab === 'health' ? 'bg-[#0b3936] text-white' : 'text-slate-700 hover:bg-[#f4f9f6]'
            }`}
          >
            {language === 'om' ? 'Fayyaa & Bilbila Balaa' : 'Health & Emergency'}
          </button>
        </div>
      )}

      {canEdit && studentsTab === 'health' ? (
        <HealthEmergencyPanel />
      ) : (
        <>
          {/* Top Summary & Action Toolbar */}
          <div className="bg-white border border-[#dce4e0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <div>
            <div className="text-sm font-bold text-[#0b3936] font-heading tabular-nums">
              {filteredStudents.length} {language === 'om' ? 'barattoota argaman' : 'students found'}
            </div>
            <div className="text-xs text-slate-500">
              {language === 'om'
                ? `Galmee KG-1 – Kutaa 8 · Bara ${settings?.academicYear || '2026–27'}`
                : `KG-1 – Grade 8 Register · Session ${settings?.academicYear || '2026–27'}`}
            </div>
          </div>

          {canEdit && selectedIds.length > 0 && (
            <button
              type="button"
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 text-white text-xs font-semibold rounded-lg hover:bg-rose-700 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Selected ({selectedIds.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#dce4e0] text-[#0b3936] text-xs font-semibold rounded-lg hover:bg-[#f4f9f6] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                {language === 'om' ? 'Maxxansi' : 'Print Roster'}
              </button>
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#dce4e0] text-[#0b3936] text-xs font-semibold rounded-lg hover:bg-[#f4f9f6] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <StudentRegistrationModal
                userRole={effectiveRole}
                language={language}
                session={settings?.academicYear || '2026–27'}
                existingCount={students.length + pendingStudentAdmissionsCount}
                onSaveStudent={handleSaveFromModal}
              />
            </>
          )}
        </div>
      </div>

      {regFeedback && (
        <div
          className={`no-print flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs ${
            regFeedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-[#b9ddd2] bg-[#e8f5f1] text-[#0b5546]'
          }`}
        >
          <span>{regFeedback.text}</span>
          <button
            type="button"
            onClick={() => setRegFeedback(null)}
            className="font-semibold text-current hover:opacity-75 cursor-pointer"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {canEdit && studentAdmissionSubmissions.length > 0 && (
        <div className="bg-white border border-[#dce4e0] rounded-xl overflow-hidden no-print">
          <div className="px-4 py-3 border-b border-[#e2e8e5] bg-amber-50/70 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-700 shrink-0" />
              <div className="text-xs font-bold text-[#0b3936]">
                {language === 'om'
                  ? 'Galmeewwan Barsiisaan Ergaman (Eeyyama Adimiinii)'
                  : 'Teacher-Submitted Student Admissions'}
                {pendingStudentAdmissionsCount > 0 && (
                  <span className="ml-1.5 text-amber-800 tabular-nums">
                    ({pendingStudentAdmissionsCount}{' '}
                    {language === 'om' ? 'eegaa jira' : 'pending'})
                  </span>
                )}
              </div>
            </div>
            <div className="text-[11px] text-amber-900">
              {isAdminRole
                ? language === 'om'
                  ? 'Mirkaneessi ykn Haqi filachuun murteessi.'
                  : 'Approve to enroll directly into the official student roster.'
                : language === 'om'
                  ? 'Haala iyyannoowwan galmee kee asitti hordofi.'
                  : 'Track approval status for students you submitted.'}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e2e8e5] bg-[#f8fbf9] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">Adm No</th>
                  <th className="py-2.5 px-4">{language === 'om' ? 'Maqaa Barataa' : 'Student Name'}</th>
                  <th className="py-2.5 px-4">{language === 'om' ? 'Kutaa' : 'Grade'}</th>
                  <th className="py-2.5 px-4">{language === 'om' ? 'Maatii & Bilbila' : 'Parent & Phone'}</th>
                  <th className="py-2.5 px-4">{language === 'om' ? 'Erge' : 'Submitted By'}</th>
                  <th className="py-2.5 px-4">{language === 'om' ? 'Haala' : 'Status'}</th>
                  {isAdminRole && (
                    <th className="py-2.5 px-4 text-right">{language === 'om' ? 'Tarkaanfii' : 'Action'}</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {studentAdmissionSubmissions.map((item) => {
                  const { submission, record } = item;
                  const isPending = submission.status === 'submitted';
                  const isApproved = submission.status === 'approved';
                  const isBusy = decidingSubId === submission.id;
                  return (
                    <tr key={submission.id} className="hover:bg-[#f6f8f7]/70">
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#0b3936] tabular-nums whitespace-nowrap">
                        {record.admNo}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-[#0f2422]">{record.fullName}</div>
                        <div className="text-[11px] text-slate-500">
                          {record.gender}
                          {record.dob ? ` · ${record.dob}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-medium text-[#0b3936] whitespace-nowrap">
                        {record.grade}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="text-slate-800">{record.parentName}</div>
                        <div className="text-[11px] text-slate-500 tabular-nums">{record.phone}</div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {submission.submittedByName || 'Teacher'}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            isApproved
                              ? 'bg-emerald-50 text-emerald-700'
                              : isPending
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {isApproved
                            ? language === 'om'
                              ? 'Mirkanaa’e (APPROVED)'
                              : 'APPROVED'
                            : isPending
                              ? language === 'om'
                                ? 'Eeyyama Eegaa Jira'
                                : 'PENDING_APPROVAL'
                              : language === 'om'
                                ? 'Haqame (REJECTED)'
                                : 'REJECTED'}
                        </span>
                      </td>
                      {isAdminRole && (
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {isPending ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleApproveAdmission(item)}
                                className="inline-flex items-center gap-1 rounded-md bg-[#0d7c66] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0a6351] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                {language === 'om' ? 'Mirkaneessi' : 'Approve'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRejectAdmission(item)}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                                {language === 'om' ? 'Haqi' : 'Reject'}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {submission.reviewedByName || '—'}
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Filter Bar matching reference ERP screen */}
      <div className="bg-white border border-[#dce4e0] rounded-xl p-3.5 flex flex-wrap items-center gap-2.5 no-print">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder={
              language === 'om'
                ? 'Maqaa, lakkoofsa galmee, maatii barbaadi...'
                : 'Search name, adm no, phone...'
            }
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#f8fbf9] border border-[#dce4e0] rounded-lg focus:outline-none focus:bg-white focus:border-[#0d7c66]"
          />
        </div>

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-[#dce4e0] rounded-lg focus:outline-none focus:border-[#0d7c66]"
        >
          <option value="all">
            {language === 'om' ? `Kutaa Hunda (${students.length})` : `All Classes (${students.length})`}
          </option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={genderFilter}
          onChange={(e) => setGenderFilter(e.target.value as 'all' | 'Male' | 'Female' | 'Other')}
          className="px-3 py-2 text-sm bg-white border border-[#dce4e0] rounded-lg focus:outline-none focus:border-[#0d7c66]"
        >
          <option value="all">{language === 'om' ? 'Saala Hunda' : 'All Genders'}</option>
          <option value="Female">Female</option>
          <option value="Male">Male</option>
          <option value="Other">Other</option>
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => {
              setLocalSearch('');
              setClassFilter('all');
              setGenderFilter('all');
            }}
            className="inline-flex items-center gap-1 px-3 py-2 border border-[#dce4e0] text-xs font-semibold text-slate-600 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            {language === 'om' ? 'Haqi' : 'Clear'}
          </button>
        )}
      </div>

      {/* Student List Table */}
      <div className="bg-white border border-[#dce4e0] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#e2e8e5] bg-[#f8fbf9] flex items-center justify-between text-xs">
          <div className="font-bold text-[#0b3936]">
            {language === 'om' ? 'Tarree Barattootaa' : 'Student List'}{' '}
            <span className="ml-1 text-[#0d7c66] tabular-nums">({filteredStudents.length})</span>
          </div>
          <div className="text-slate-500">
            {language === 'om' ? 'Haala: Hojii irra' : 'Status: Active'}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#e2e8e5] bg-[#f6f8f7] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {canEdit && (
                  <th className="py-3 px-3 w-10 no-print">
                    <input
                      type="checkbox"
                      checked={
                        filteredStudents.length > 0 &&
                        selectedIds.length === filteredStudents.length
                      }
                      onChange={(e) =>
                        setSelectedIds(
                          e.target.checked ? filteredStudents.map((s) => s.id) : []
                        )
                      }
                      aria-label="Select all students"
                    />
                  </th>
                )}
                <th className="py-3 px-3 w-10">#</th>
                <th className="py-3 px-3">Adm No</th>
                <th className="py-3 px-3">Name</th>
                <th className="py-3 px-3">Parent / Guardian</th>
                <th className="py-3 px-3">Class</th>
                <th className="py-3 px-3">Phone</th>
                {canViewFees && <th className="py-3 px-3">Fee Pending</th>}
                <th className="py-3 px-3 text-right no-print">Profile / Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td
                    colSpan={(canEdit ? 8 : 7) + (canViewFees ? 1 : 0)}
                    className="py-10 text-center text-slate-500"
                  >
                    No student records match the current filter.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((st, idx) => {
                  const feePending = feePendingByStudent.get(st.id) || 0;
                  return (
                    <tr key={st.id} className="hover:bg-[#f6f8f7]/70">
                      {canEdit && (
                        <td className="py-3 px-3 no-print">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(st.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, st.id]
                                  : prev.filter((id) => id !== st.id)
                              )
                            }
                            aria-label={`Select ${st.fullName}`}
                          />
                        </td>
                      )}
                      <td className="py-3 px-3 text-xs text-slate-400 tabular-nums">{idx + 1}</td>
                      <td className="py-3 px-3 font-mono text-xs font-semibold text-[#0b3936] tabular-nums whitespace-nowrap">
                        {st.rollNo}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          {isSafeImageDataUrl(st.photoDataUrl) ? (
                            <img
                              src={st.photoDataUrl}
                              alt={st.fullName}
                              className="w-8 h-8 rounded-full object-cover border border-[#dce4e0] shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-[#e8f5f1] text-[#0b5546] flex items-center justify-center text-xs font-bold shrink-0">
                              {st.firstName.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-[#0f2422]">{st.fullName}</div>
                            <div className="text-[11px] text-slate-500">
                              {st.gender}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-slate-800">{st.parentName || '—'}</div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {st.parentPhone ? maskPhone(st.parentPhone) : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs font-medium text-[#0b3936]">
                        {st.className || st.classId}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 tabular-nums">
                        <div>{st.phone ? maskPhone(st.phone) : '—'}</div>
                        {st.doj && <div className="text-[11px] text-slate-400">Adm: {st.doj}</div>}
                      </td>
                      {canViewFees && (
                        <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                          {feePending > 0 ? (
                            <span className="text-xs font-bold text-rose-600">
                              {feePending.toLocaleString()} ETB
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-emerald-700">Cleared</span>
                          )}
                        </td>
                      )}
                      <td className="py-3 px-3 text-right no-print">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setShowPrivateDetails(false);
                              setViewing(st);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#0b3936] bg-[#f4f9f6] border border-[#dce4e0] hover:bg-[#e8f5f1] rounded-md cursor-pointer"
                            title="View profile"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Profile</span>
                          </button>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(st)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                                title="Edit student"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(st.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                                title="Delete student"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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

      {/* Add / Edit Student Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 my-8 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 font-heading">
                {editing ? 'Edit Student Record' : 'Enroll New Student'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="flex items-center gap-4 p-3 rounded-xl bg-[#f6f8f7] border border-[#e2e8e5]">
                {isSafeImageDataUrl(form.photoDataUrl) ? (
                  <img
                    src={form.photoDataUrl}
                    alt="Student portrait preview"
                    className="w-14 h-14 rounded-full object-cover border border-[#dce4e0] shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-[#e8f5f1] text-[#0b5546] flex items-center justify-center shrink-0">
                    <Camera className="w-5 h-5" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-[#0b3936]">Student Photo</div>
                  <p className="text-[11px] text-slate-500">Optional portrait displayed in roster and report card.</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#dce4e0] rounded-lg text-xs font-medium text-[#0f2422] cursor-pointer hover:bg-slate-50">
                      <Camera className="w-3.5 h-3.5 text-[#0d7c66]" />
                      {photoBusy ? 'Processing...' : 'Upload Photo'}
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                    {form.photoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, photoDataUrl: '' }))}
                        className="text-xs text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={form.firstName}
                    onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Middle Name</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.middleName}
                    onChange={(e) => setForm({ ...form, middleName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={form.lastName}
                    onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">Roll Number *</label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={form.rollNo}
                    onChange={(e) => setForm({ ...form, rollNo: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Gender *</label>
                  <select
                    value={form.gender}
                    onChange={(e) =>
                      setForm({ ...form, gender: e.target.value as 'Male' | 'Female' | 'Other' })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Student Email</label>
                  <input
                    type="email"
                    maxLength={200}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Blood Group</label>
                  <input
                    type="text"
                    maxLength={15}
                    placeholder="e.g. O+"
                    value={form.bloodGroup}
                    onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={form.dob}
                    onChange={(e) => setForm({ ...form, dob: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Joining Date</label>
                  <input
                    type="date"
                    value={form.doj}
                    onChange={(e) => setForm({ ...form, doj: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Current Address</label>
                  <input
                    type="text"
                    maxLength={250}
                    value={form.address}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        address: e.target.value,
                        permanentAddress: form.sameAsCurrent ? e.target.value : form.permanentAddress,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-700">Permanent Address</label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-teal-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.sameAsCurrent}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            sameAsCurrent: e.target.checked,
                            permanentAddress: e.target.checked ? form.address : form.permanentAddress,
                          })
                        }
                      />
                      Same as current
                    </label>
                  </div>
                  <input
                    type="text"
                    maxLength={250}
                    disabled={form.sameAsCurrent}
                    value={form.sameAsCurrent ? form.address : form.permanentAddress}
                    onChange={(e) => setForm({ ...form, permanentAddress: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Parent / Guardian Name</label>
                  <input
                    type="text"
                    maxLength={140}
                    value={form.parentName}
                    onChange={(e) => setForm({ ...form, parentName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Parent Email</label>
                  <input
                    type="email"
                    maxLength={200}
                    value={form.parentEmail}
                    onChange={(e) => setForm({ ...form, parentEmail: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Parent Phone</label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={form.parentPhone}
                    onChange={(e) => setForm({ ...form, parentPhone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Update Student' : 'Create Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Profile Modal */}
      {viewing && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-lg">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                {isSafeImageDataUrl(viewing.photoDataUrl) ? (
                  <img
                    src={viewing.photoDataUrl}
                    alt={viewing.fullName}
                    className="w-14 h-14 rounded-full object-cover border border-[#dce4e0] shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-[#e8f5f1] text-[#0b5546] flex items-center justify-center text-lg font-bold shrink-0">
                    {viewing.firstName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="text-xs font-mono text-teal-700 tabular-nums">
                    {viewing.rollNo} · {viewing.className || viewing.classId}
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 font-heading mt-0.5">
                    {viewing.fullName}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-3 mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {language === 'om' ? 'Odeeffannoo Dhuunfaa' : 'Personal Details'}
              </span>
              <button
                type="button"
                onClick={() => setShowPrivateDetails((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {showPrivateDetails ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>
                  {showPrivateDetails
                    ? language === 'om' ? 'Dhoksi' : 'Hide Private'
                    : language === 'om' ? 'Mul’isi' : 'Show Private'}
                </span>
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="text-xs text-slate-400">
                  {effectiveRole === 'finance' ? 'Gender' : 'Gender & Blood Group'}
                </dt>
                <dd className="text-slate-800 font-medium">
                  {viewing.gender}
                  {effectiveRole !== 'finance' && viewing.bloodGroup
                    ? ` · ${showPrivateDetails ? viewing.bloodGroup : '••'}`
                    : ''}
                </dd>
              </div>
              {effectiveRole !== 'finance' && (
                <div>
                  <dt className="text-xs text-slate-400">Date of Birth</dt>
                  <dd className="text-slate-800 font-medium tabular-nums">
                    {showPrivateDetails ? viewing.dob || '—' : maskText(viewing.dob)}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-slate-400">Email</dt>
                <dd className="text-slate-800">
                  {showPrivateDetails ? viewing.email || '—' : maskEmail(viewing.email)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Phone</dt>
                <dd className="text-slate-800 tabular-nums">
                  {showPrivateDetails ? viewing.phone || '—' : maskPhone(viewing.phone)}
                </dd>
              </div>
              {effectiveRole !== 'finance' && (
                <div className="col-span-2">
                  <dt className="text-xs text-slate-400">Address</dt>
                  <dd className="text-slate-800">
                    {showPrivateDetails ? viewing.address || '—' : maskText(viewing.address)}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-slate-400">Parent / Guardian</dt>
                <dd className="text-slate-800 font-medium">{viewing.parentName || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Parent Contact</dt>
                <dd className="text-slate-800 tabular-nums">
                  {showPrivateDetails
                    ? viewing.parentPhone || viewing.parentEmail || '—'
                    : viewing.parentPhone
                      ? maskPhone(viewing.parentPhone)
                      : maskEmail(viewing.parentEmail)}
                </dd>
              </div>
            </dl>

            {effectiveRole !== 'finance' && (() => {
              const classSheets = attendance.filter(
                (a) => a.type === 'student' && a.classId === viewing.classId
              );
              const absentSheets = classSheets.filter((a) => a.absentIds.includes(viewing.id));
              const totalDays = classSheets.length;
              const absentDays = absentSheets.length;
              const presentDays = Math.max(0, totalDays - absentDays);
              const pct = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 100;
              return (
                <div className="mt-4 pt-4 border-t border-slate-100">
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    Attendance Report
                  </div>
                  {totalDays === 0 ? (
                    <p className="text-xs text-slate-500">No attendance sheets recorded for this class yet.</p>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-100">
                          <div className="text-base font-bold text-emerald-700 tabular-nums">{presentDays}</div>
                          <div className="text-[11px] text-emerald-800">Present Days</div>
                        </div>
                        <div className="p-2 rounded-lg bg-rose-50 border border-rose-100">
                          <div className="text-base font-bold text-rose-700 tabular-nums">{absentDays}</div>
                          <div className="text-[11px] text-rose-800">Absent Days</div>
                        </div>
                        <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                          <div className="text-base font-bold text-slate-900 tabular-nums">{pct}%</div>
                          <div className="text-[11px] text-slate-600">{totalDays} Recorded</div>
                        </div>
                      </div>
                      {absentSheets.length > 0 && (
                        <div className="space-y-1 pt-1">
                          {absentSheets.slice(0, 5).map((sheet) => (
                            <div
                              key={sheet.id}
                              className="flex items-center justify-between text-xs py-1 border-b border-slate-50"
                            >
                              <span className="tabular-nums text-rose-700 font-medium">{sheet.date}</span>
                              <span className="text-slate-600 truncate max-w-[240px]">
                                {sheet.reasons?.[viewing.id] || 'Absent'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {effectiveRole !== 'finance' && (
              <div className="mt-4 pt-4 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  Recorded Exam Marks
                </div>
                {marks.filter((m) => m.studentId === viewing.id).length === 0 ? (
                  <p className="text-xs text-slate-500">No marks recorded yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {marks
                      .filter((m) => m.studentId === viewing.id)
                      .map((m) => {
                        const subName = subjects.find((s) => s.id === m.subjectId)?.name || m.subjectId;
                        return (
                          <div key={m.id} className="flex items-center justify-between text-xs py-1 border-b border-slate-50">
                            <span className="text-slate-700">{subName}</span>
                            <span className="font-semibold text-slate-900 tabular-nums">
                              {m.score}/{m.maxScore} ({m.grade || '—'})
                            </span>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}

export function RegistrationRequestsModule() {
  const { user: currentUser, language } = useAuth();
  const { registrationRequests, classes, users, admins, students, teacherSubmissions } =
    useSchoolData();
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'disapproved'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [roleOverrides, setRoleOverrides] = useState<Record<string, 'student' | 'teacher' | 'parent' | 'finance'>>({});
  const [classOverrides, setClassOverrides] = useState<Record<string, string>>({});
  const [childOverrides, setChildOverrides] = useState<Record<string, string>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [roleSavingUid, setRoleSavingUid] = useState<string | null>(null);
  const [adminCandidateUid, setAdminCandidateUid] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);
  const [roleFeedback, setRoleFeedback] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  const pendingRequestCount = useMemo(
    () => registrationRequests.filter((r) => r.status === 'pending').length,
    [registrationRequests]
  );

  const pendingTeacherStudentCount = useMemo(
    () =>
      teacherSubmissions.filter(
        (s) => s.assessmentType === 'Student Admission' && s.status === 'submitted'
      ).length,
    [teacherSubmissions]
  );

  const visibleRequests = useMemo(() => {
    const rank = (s: string) => (s === 'pending' ? 0 : s === 'approved' ? 1 : 2);
    return registrationRequests
      .filter((r) => (statusFilter === 'all' ? true : r.status === statusFilter))
      .sort((a, b) => rank(a.status) - rank(b.status));
  }, [registrationRequests, statusFilter]);

  const adminUsers = useMemo(() => {
    const adminUidSet = new Set(admins.map((a) => a.uid));
    return users.filter(
      (u) =>
        u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL ||
        adminUidSet.has(u.uid) ||
        u.role === 'admin'
    );
  }, [users, admins]);

  const nonAdminUsers = useMemo(() => {
    const adminUidSet = new Set(adminUsers.map((a) => a.uid));
    const rank = (s: string) => (s === 'pending' ? 0 : s === 'active' ? 1 : 2);
    return users
      .filter((u) => !adminUidSet.has(u.uid))
      .sort((a, b) => {
        const diff = rank(a.status) - rank(b.status);
        return diff !== 0 ? diff : a.displayName.localeCompare(b.displayName);
      });
  }, [users, adminUsers]);

  const pendingUserCount = useMemo(
    () => nonAdminUsers.filter((u) => u.status === 'pending').length,
    [nonAdminUsers]
  );

  const grantAdminAccess = async (targetUser: typeof users[number]) => {
    setAdminBusy(true);
    setRoleSavingUid(targetUser.uid);
    setRoleFeedback(null);
    setRoleError(null);
    try {
      const adminRef = doc(db, 'admins', targetUser.uid);
      const adminSnap = await getDoc(adminRef);
      const batch = writeBatch(db);
      if (!adminSnap.exists()) {
        batch.set(adminRef, {
          uid: targetUser.uid,
          email: targetUser.email,
          createdAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'users', targetUser.uid), {
        role: 'admin',
        status: 'active',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setAdminCandidateUid('');
      setRoleFeedback(
        language === 'om'
          ? `${targetUser.displayName} eeyyama Admin argateera.`
          : `Granted Administrator access to ${targetUser.displayName}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${targetUser.uid}`);
    } finally {
      setAdminBusy(false);
      setRoleSavingUid(null);
    }
  };

  const revokeAdminAccess = async (
    targetUser: typeof users[number],
    newRole: 'teacher' | 'finance' | 'parent' | 'student' = 'teacher'
  ) => {
    if (targetUser.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
      setRoleError('Primary Super Admin cannot be revoked.');
      return;
    }
    if (currentUser && targetUser.uid === currentUser.uid) {
      setRoleError('You cannot revoke your own Admin permissions while signed in.');
      return;
    }
    setRoleSavingUid(targetUser.uid);
    setRoleFeedback(null);
    setRoleError(null);
    try {
      const adminRef = doc(db, 'admins', targetUser.uid);
      const adminSnap = await getDoc(adminRef);
      const batch = writeBatch(db);
      if (adminSnap.exists()) {
        batch.delete(adminRef);
      }
      batch.update(doc(db, 'users', targetUser.uid), {
        role: newRole,
        status: 'active',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setRoleFeedback(
        `Moved ${targetUser.displayName} from Admin to ${newRole}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${targetUser.uid}`);
    } finally {
      setRoleSavingUid(null);
    }
  };

  const handleDecision = async (req: RegistrationRequest, decision: 'approved' | 'disapproved') => {
    if (decidingId) return;
    const finalRole = roleOverrides[req.id] || req.requestedRole;
    const chosenClassId = classOverrides[req.id] || req.classId || classes[0]?.id || '';
    const targetClass = classes.find((c) => c.id === chosenClassId) || classes[0];
    const linkedChildId = childOverrides[req.id] || '';
    setDecidingId(req.id);
    setRoleFeedback(null);
    setRoleError(null);
    try {
      if (decision === 'approved' && finalRole === 'student' && targetClass) {
        await ensurePrimaryClassInFirestore(targetClass.id);
      }
      const batch = writeBatch(db);
      batch.update(doc(db, 'registration_requests', req.id), {
        status: decision,
        requestedRole: finalRole,
        classId: targetClass?.id || req.classId || '',
        className: targetClass?.name || req.className || '',
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'users', req.applicantUid), {
        role: finalRole,
        status: decision === 'approved' ? 'active' : 'inactive',
        updatedAt: serverTimestamp(),
      });

      if (decision === 'approved' && finalRole === 'teacher') {
        const parts = req.fullName.trim().split(/\s+/);
        const firstName = parts[0] || req.fullName;
        const lastName = parts.slice(1).join(' ') || 'Faculty';
        batch.set(doc(db, 'teachers', `tch_${req.applicantUid.slice(0, 12)}`), {
          firstName: firstName.slice(0, 60),
          lastName: lastName.slice(0, 60),
          fullName: req.fullName.slice(0, 180),
          email: req.email,
          phone: req.phone || '',
          userUid: req.applicantUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (decision === 'approved' && finalRole === 'student' && targetClass) {
        const parts = req.fullName.trim().split(/\s+/);
        const firstName = parts[0] || req.fullName;
        const lastName = parts.slice(1).join(' ') || 'Student';
        batch.set(doc(db, 'students', `stu_${req.applicantUid.slice(0, 12)}`), {
          rollNo: `GA-${Date.now().toString().slice(-4)}-${req.applicantUid.slice(0, 3).toUpperCase()}`,
          firstName: firstName.slice(0, 60),
          lastName: lastName.slice(0, 60),
          fullName: req.fullName.slice(0, 180),
          email: req.email,
          phone: req.phone || '',
          gender: req.gender || 'Other',
          classId: targetClass.id,
          className: targetClass.name,
          address: req.address || '',
          parentName: req.guardianName || '',
          parentPhone: req.guardianPhone || '',
          userUid: req.applicantUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (decision === 'approved' && finalRole === 'parent' && linkedChildId) {
        const targetChild = students.find((s) => s.id === linkedChildId);
        if (targetChild) {
          batch.update(doc(db, 'students', targetChild.id), {
            parentUid: req.applicantUid,
            parentName: req.fullName.slice(0, 140),
            parentEmail: req.email.slice(0, 200),
            parentPhone: (req.phone || targetChild.parentPhone || '').slice(0, 30),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      setRoleFeedback(
        decision === 'approved'
          ? language === 'om'
            ? `${req.fullName} akka ${finalRole}tti mirkanaa’eera.`
            : `Approved ${req.fullName} as ${finalRole}. They can now sign in and use the portal.`
          : language === 'om'
            ? `Iyyanni ${req.fullName} haqameera.`
            : `Declined registration request for ${req.fullName}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `registration_requests/${req.id}`);
    } finally {
      setDecidingId(null);
    }
  };

  const handleBulkApprove = async (decision: 'approved' | 'disapproved') => {
    for (const id of selectedIds) {
      const req = registrationRequests.find((r) => r.id === id);
      if (req && req.status === 'pending') {
        await handleDecision(req, decision);
      }
    }
    setSelectedIds([]);
  };

  const handleUserRoleUpdate = async (
    targetUser: typeof users[number],
    newRole: 'teacher' | 'finance' | 'student' | 'parent',
    newStatus: 'active' | 'pending' | 'inactive'
  ) => {
    setRoleSavingUid(targetUser.uid);
    setRoleFeedback(null);
    setRoleError(null);
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        role: newRole,
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
      setRoleFeedback(
        newStatus === 'active'
          ? language === 'om'
            ? `${targetUser.displayName} akka ${newRole}tti mirkanaa’eera.`
            : `Approved ${targetUser.displayName} (${newRole} · active).`
          : newStatus === 'inactive'
            ? language === 'om'
              ? `Eeyyamni ${targetUser.displayName} cufameera (inactive).`
              : `Marked ${targetUser.displayName} as inactive.`
            : `Updated ${targetUser.displayName} (${newRole} · ${newStatus}).`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    } finally {
      setRoleSavingUid(null);
    }
  };

  return (
    <div className="space-y-6">
      {(roleFeedback || roleError) && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            roleError
              ? 'bg-rose-50 border-rose-200 text-rose-700'
              : 'bg-[#e8f5f1] border-[#b9ddd2] text-[#0b5546]'
          }`}
        >
          <span>{roleError || roleFeedback}</span>
          <button
            type="button"
            onClick={() => {
              setRoleFeedback(null);
              setRoleError(null);
            }}
            className="font-semibold"
          >
            ×
          </button>
        </div>
      )}

      {(pendingRequestCount > 0 || pendingUserCount > 0) && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-amber-950">
                {language === 'om'
                  ? `Fayyadamtoonni Eeyyama Adimiinii Eegaa Jiran: Galmee ${pendingRequestCount} · Seensa Kallattii ${pendingUserCount}`
                  : `Pending Admin Approvals: ${pendingRequestCount} Registration Form${pendingRequestCount === 1 ? '' : 's'} · ${pendingUserCount} Direct Sign-In Account${pendingUserCount === 1 ? '' : 's'}`}
              </div>
              <p className="text-xs text-amber-800 mt-0.5">
                {language === 'om'
                  ? 'Fayyadamaan kamiyyuu (Barataa, Maatii, Barsiisaa, Faayinaansii) hanga Adimiiniin asitti mirkaneessutti sirnicha fayyadamuu hin danda’u.'
                  : 'Every new account stays blocked in pending status until you review their role and click Approve below.'}
              </p>
            </div>
          </div>
          {pendingRequestCount > 0 && statusFilter !== 'pending' && (
            <button
              type="button"
              onClick={() => setStatusFilter('pending')}
              className="px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {language === 'om' ? 'Warra Eegaa Jiran Agarsiisi' : 'Show Pending Queue'}
            </button>
          )}
        </div>
      )}

      {pendingTeacherStudentCount > 0 && (
        <div className="p-3.5 rounded-xl bg-[#f8fbf9] border border-[#dce4e0] text-xs text-[#0b3936] flex items-center gap-2">
          <Clock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            {language === 'om'
              ? `Galmeen barattootaa barsiisaan ergaman ${pendingTeacherStudentCount} eeyyama Adimiinii eegaa jiru. Kutaa "Barattoota" keessatti ilaaluun mirkaneessi.`
              : `${pendingTeacherStudentCount} teacher-submitted student admission${pendingTeacherStudentCount === 1 ? ' is' : 's are'} awaiting approval in the Students tab.`}
          </span>
        </div>
      )}

      {/* 1. Registration & Account Approval Queue */}
      <div className="bg-white border border-[#e2e8e5] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {(['all', 'pending', 'approved', 'disapproved'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors whitespace-nowrap ${
                statusFilter === status
                  ? 'bg-[#0b3936] text-white'
                  : 'text-slate-600 hover:bg-[#f6f8f7]'
              }`}
            >
              {status}
              {status === 'pending' && pendingRequestCount > 0 ? ` (${pendingRequestCount})` : ''}
            </button>
          ))}
        </div>

        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleBulkApprove('approved')}
              className="px-3 py-1.5 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351] whitespace-nowrap"
            >
              Approve Selected ({selectedIds.length})
            </button>
            <button
              type="button"
              onClick={() => handleBulkApprove('disapproved')}
              className="px-3 py-1.5 bg-rose-600 text-white text-xs font-semibold rounded-lg hover:bg-rose-700 whitespace-nowrap"
            >
              Disapprove Selected
            </button>
          </div>
        )}
      </div>

      <div className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#e2e8e5] bg-[#f6f8f7] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0b3936] font-heading">
              {language === 'om'
                ? 'Tarree Iyyannoowwan Galmee (Barataa, Maatii, Barsiisaa, Faayinaansii)'
                : 'User Registration & Enrollment Approval Queue (KG-1 – Grade 8)'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {language === 'om'
                ? 'Iyyannoo Galmaa’i (Register) irraa dhufan ilaaluun gahee sirrii filadhuutii Approve cuqaasi.'
                : 'Review applicants from the Register form, confirm their role/grade (or link a child for parents), and approve access.'}
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#e2e8e5] bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 w-10"></th>
                <th className="py-3 px-4">Applicant &amp; Family Info</th>
                <th className="py-3 px-4">Requested Role</th>
                <th className="py-3 px-4">Grade / Link Child / Address</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {visibleRequests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No registration requests in this queue.
                  </td>
                </tr>
              ) : (
                visibleRequests.map((req) => {
                  const selectedRole = roleOverrides[req.id] || req.requestedRole;
                  const selectedClassId = classOverrides[req.id] || req.classId || classes[0]?.id || '';
                  const selectedChildId = childOverrides[req.id] || '';
                  const isDeciding = decidingId === req.id;
                  return (
                    <tr
                      key={req.id}
                      className={req.status === 'pending' ? 'bg-amber-50/35 hover:bg-amber-50/60' : 'hover:bg-[#f6f8f7]/70'}
                    >
                      <td className="py-3 px-4">
                        {req.status === 'pending' && (
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(req.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, req.id]
                                  : prev.filter((id) => id !== req.id)
                              )
                            }
                          />
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {req.fullName}{' '}
                          {req.gender && req.gender !== 'Other' ? `(${req.gender})` : ''}
                        </div>
                        <div className="text-xs text-slate-500">
                          {req.email} {req.phone ? `· ${req.phone}` : ''}
                        </div>
                        {req.guardianName && (
                          <div className="text-xs text-[#0d7c66] mt-0.5">
                            {req.requestedRole === 'parent' ? 'Child / Student: ' : 'Guardian: '}
                            {req.guardianName} {req.guardianPhone ? `(${req.guardianPhone})` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {req.status === 'pending' ? (
                          <select
                            value={selectedRole}
                            disabled={isDeciding}
                            onChange={(e) =>
                              setRoleOverrides((prev) => ({
                                ...prev,
                                [req.id]: e.target.value as 'student' | 'teacher' | 'parent' | 'finance',
                              }))
                            }
                            className="px-2.5 py-1 text-xs font-medium border border-[#dce4e0] rounded-lg bg-white"
                          >
                            <option value="student">Student</option>
                            <option value="parent">Parent</option>
                            <option value="teacher">Teacher</option>
                            <option value="finance">Finance Head</option>
                          </select>
                        ) : (
                          <span className="capitalize text-slate-700">{req.requestedRole}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {req.status === 'pending' && selectedRole === 'student' ? (
                          <select
                            value={selectedClassId}
                            disabled={isDeciding}
                            onChange={(e) =>
                              setClassOverrides((prev) => ({
                                ...prev,
                                [req.id]: e.target.value,
                              }))
                            }
                            className="px-2.5 py-1 text-xs font-medium border border-[#dce4e0] rounded-lg bg-white mb-1"
                          >
                            {classes.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        ) : req.status === 'pending' && selectedRole === 'parent' ? (
                          <div className="space-y-1">
                            {req.className && <div className="font-medium text-slate-800">{req.className}</div>}
                            <select
                              value={selectedChildId}
                              disabled={isDeciding}
                              onChange={(e) =>
                                setChildOverrides((prev) => ({
                                  ...prev,
                                  [req.id]: e.target.value,
                                }))
                              }
                              className="px-2.5 py-1 text-xs font-medium border border-[#dce4e0] rounded-lg bg-white max-w-[210px]"
                            >
                              <option value="">Link Child (Optional)...</option>
                              {students.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {st.fullName} ({st.className || st.rollNo})
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <div className="font-medium text-slate-800">{req.className || '—'}</div>
                        )}
                        {req.address && <div className="text-slate-400">{req.address}</div>}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-semibold capitalize ${
                            req.status === 'approved'
                              ? 'text-emerald-700'
                              : req.status === 'disapproved'
                              ? 'text-rose-600'
                              : 'text-amber-700'
                          }`}
                        >
                          {req.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {req.status === 'pending' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeciding}
                              onClick={() => handleDecision(req, 'approved')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351] disabled:opacity-50 whitespace-nowrap"
                            >
                              <Check className="w-3.5 h-3.5" />
                              {isDeciding ? 'Saving...' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeciding}
                              onClick={() => handleDecision(req, 'disapproved')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 text-slate-600 text-xs font-medium rounded-lg hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 whitespace-nowrap"
                            >
                              Disapprove
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Processed</span>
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

      {/* 2. Separated Standard User Roles Directory */}
      <section className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e2e8e5] bg-[#f6f8f7] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Users className="w-4 h-4 text-[#0d7c66] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-[#0b3936] font-heading">
                {language === 'om'
                  ? 'Eeyyama & Gahee Fayyadamtootaa (Barsiisaa, Faayinaansii, Barataa, Maatii)'
                  : 'User Account Approvals & Roles Directory (Non-Admin Accounts)'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {language === 'om'
                  ? 'Namoonni kallattiin Seeni (Log In) tuqan asitti “Pending” ta’anii mul’atu; gahee isaanii filadhuutii Approve cuqaasi.'
                  : 'Users who sign in directly appear at the top as Pending. Choose their role (Teacher, Finance Head, Parent, Student) and click Approve.'}
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-[#0d7c66] tabular-nums">
            {pendingUserCount > 0 ? `${pendingUserCount} pending · ` : ''}
            {nonAdminUsers.length} standard users
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 border-b border-[#e2e8e5] bg-white">
          <div className="p-3 rounded-lg bg-[#f6f8f7] border border-[#e2e8e5]">
            <div className="text-xs font-bold text-[#0b3936]">Teacher (Barsiisaa)</div>
            <p className="text-[11px] text-slate-600 mt-1">
              Records marks &amp; attendance, uploads grade learning materials, sends student counts to Admin.
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#f6f8f7] border border-[#e2e8e5]">
            <div className="text-xs font-bold text-[#0b3936]">Finance Head (Faayinaansii)</div>
            <p className="text-[11px] text-slate-600 mt-1">
              Reviews &amp; verifies remote Telebirr / CBE Birr tuition payments submitted from home.
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#f6f8f7] border border-[#e2e8e5]">
            <div className="text-xs font-bold text-[#0b3936]">Student (Barataa)</div>
            <p className="text-[11px] text-slate-600 mt-1">
              Reads KG-1–Grade 8 materials, views exam report cards, submits remote fee payments.
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#f6f8f7] border border-[#e2e8e5]">
            <div className="text-xs font-bold text-[#0b3936]">Parent (Maatii)</div>
            <p className="text-[11px] text-slate-600 mt-1">
              Monitors children’s grades, attendance, notices, and submits home tuition transfers.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#e2e8e5] bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">User Role</th>
                <th className="py-3 px-4">Account Status</th>
                <th className="py-3 px-4 text-right">Approval &amp; Admin Promotion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {nonAdminUsers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">
                    All registered users currently have Administrator access.
                  </td>
                </tr>
              ) : (
                nonAdminUsers.map((u) => {
                  const safeRole = u.role === 'admin' ? 'teacher' : u.role;
                  const isPending = u.status === 'pending';
                  return (
                    <tr
                      key={u.id}
                      className={isPending ? 'bg-amber-50/45 hover:bg-amber-50/75' : 'hover:bg-[#f6f8f7]/70'}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{u.displayName}</span>
                          {isPending && (
                            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-amber-100 text-amber-800 border border-amber-200">
                              Pending
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={safeRole}
                          disabled={roleSavingUid === u.uid}
                          onChange={(e) =>
                            handleUserRoleUpdate(
                              u,
                              e.target.value as 'teacher' | 'finance' | 'student' | 'parent',
                              u.status
                            )
                          }
                          className="px-2.5 py-1.5 text-xs font-medium border border-[#dce4e0] rounded-lg bg-white"
                        >
                          <option value="teacher">Teacher (Barsiisaa)</option>
                          <option value="finance">Finance Head (Hogganaa Faayinaansii)</option>
                          <option value="parent">Parent (Maatii)</option>
                          <option value="student">Student (Barataa)</option>
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={u.status}
                          disabled={roleSavingUid === u.uid}
                          onChange={(e) =>
                            handleUserRoleUpdate(
                              u,
                              safeRole,
                              e.target.value as 'active' | 'pending' | 'inactive'
                            )
                          }
                          className="px-2.5 py-1.5 text-xs font-medium border border-[#dce4e0] rounded-lg bg-white"
                        >
                          <option value="active">Active (Approved)</option>
                          <option value="pending">Pending</option>
                          <option value="inactive">Inactive (Declined)</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                          {u.status !== 'active' && (
                            <button
                              type="button"
                              disabled={roleSavingUid === u.uid}
                              onClick={() => handleUserRoleUpdate(u, safeRole, 'active')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351] disabled:opacity-50 whitespace-nowrap"
                            >
                              <Check className="w-3.5 h-3.5" />
                              {language === 'om' ? 'Mirkaneessi' : 'Approve'}
                            </button>
                          )}
                          {u.status === 'pending' && (
                            <button
                              type="button"
                              disabled={roleSavingUid === u.uid}
                              onClick={() => handleUserRoleUpdate(u, safeRole, 'inactive')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-rose-200 text-rose-700 text-xs font-medium rounded-lg hover:bg-rose-50 disabled:opacity-50 whitespace-nowrap"
                            >
                              {language === 'om' ? 'Haqi' : 'Decline'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={roleSavingUid === u.uid}
                            onClick={() => grantAdminAccess(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#e8f5f1] text-[#0b5546] text-xs font-semibold rounded-lg hover:bg-[#d5ece5] whitespace-nowrap"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Make Admin
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Separated Administrator Permissions Panel */}
      <section className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e2e8e5] bg-[#0b3936] text-white flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#6ee7b7] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold font-heading">
                {language === 'om'
                  ? 'Eeyyama Bulchaa (Administrator Access Control)'
                  : 'Administrator Access Control (System Governance)'}
              </h3>
              <p className="text-xs text-emerald-100/90 mt-0.5 max-w-2xl">
                {language === 'om'
                  ? 'Bulchaan (Admin) guutuu mana barumsaa to’ata, namoota barbaachisoo ta’aniif eeyyama Admin ni kenna, akkasumas suuraawwan ni maxxansa.'
                  : 'Admins govern classes, approve accounts, post campus photos, and grant Admin permissions to trusted staff. Standard user roles are managed separately above.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={adminCandidateUid}
              onChange={(e) => setAdminCandidateUid(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium bg-white text-[#0f2422] rounded-lg border border-emerald-200 min-w-[210px]"
            >
              <option value="">
                {language === 'om'
                  ? 'Nama barbaachisaa Admin gochuuf filadhu...'
                  : 'Select trusted user to grant Admin...'}
              </option>
              {nonAdminUsers.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.displayName} ({u.role})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!adminCandidateUid || adminBusy}
              onClick={() => {
                const candidate = nonAdminUsers.find((u) => u.uid === adminCandidateUid);
                if (candidate) void grantAdminAccess(candidate);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#10947a] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Shield className="w-3.5 h-3.5" />
              {adminBusy ? 'Granting...' : language === 'om' ? 'Eeyyama Admin Kenni' : 'Grant Admin Access'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#e2e8e5] bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Administrator</th>
                <th className="py-3 px-4">Authority Scope</th>
                <th className="py-3 px-4">Access Status</th>
                <th className="py-3 px-4 text-right">Manage Permission</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {adminUsers.map((adm) => {
                const isBootstrap = adm.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
                const isSelf = Boolean(currentUser && adm.uid === currentUser.uid);
                const hasMarkerDoc = admins.some((a) => a.uid === adm.uid);
                return (
                  <tr key={adm.id} className="hover:bg-[#f6f8f7]/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0f2422]">{adm.displayName}</div>
                      <div className="text-xs text-slate-500">{adm.email}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      {isBootstrap
                        ? 'Primary Super Admin · Full Campus & Security Governance'
                        : 'Authorized Co-Administrator · Campus, Staff & Photo Governance'}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className="font-semibold text-[#0d7c66]">
                        {hasMarkerDoc || isBootstrap ? 'Verified Admin' : 'Sync Needed'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isBootstrap || isSelf ? (
                        <span className="text-xs text-slate-400">
                          {isBootstrap ? 'Protected Owner' : 'Current Session'}
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          {!hasMarkerDoc && (
                            <button
                              type="button"
                              disabled={roleSavingUid === adm.uid}
                              onClick={() => grantAdminAccess(adm)}
                              className="px-2.5 py-1 bg-[#e8f5f1] text-[#0b5546] text-xs font-semibold rounded-lg hover:bg-[#d5ece5] whitespace-nowrap"
                            >
                              Verify Marker
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={roleSavingUid === adm.uid}
                            onClick={() => revokeAdminAccess(adm, 'teacher')}
                            className="px-2.5 py-1 border border-rose-200 text-rose-700 text-xs font-medium rounded-lg hover:bg-rose-50 whitespace-nowrap"
                          >
                            Revoke Admin
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function ParentsModule({ globalSearch }: { globalSearch: string }) {
  const { students, classes, marks } = useSchoolData();
  const [classFilter, setClassFilter] = useState('all');
  const [selectedParentKey, setSelectedParentKey] = useState<string | null>(null);
  const [showParentContact, setShowParentContact] = useState(false);

  const parentGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        parentName: string;
        parentEmail: string;
        parentPhone: string;
        children: Student[];
      }
    >();

    for (const st of students) {
      if (classFilter !== 'all' && st.classId !== classFilter) continue;
      if (!st.parentName && !st.parentEmail && !st.parentPhone) continue;
      const key = (st.parentEmail || st.parentPhone || st.parentName || st.id).toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.children.push(st);
      } else {
        map.set(key, {
          key,
          parentName: st.parentName || 'Guardian',
          parentEmail: st.parentEmail || '',
          parentPhone: st.parentPhone || '',
          children: [st],
        });
      }
    }

    const q = globalSearch.trim().toLowerCase();
    return Array.from(map.values()).filter((p) => {
      if (!q) return true;
      return (
        p.parentName.toLowerCase().includes(q) ||
        p.parentEmail.toLowerCase().includes(q) ||
        p.children.some((c) => c.fullName.toLowerCase().includes(q))
      );
    });
  }, [students, classFilter, globalSearch]);

  const activeParent = parentGroups.find((p) => p.key === selectedParentKey) || null;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-3">
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
        >
          <option value="all">All Classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="text-xs text-slate-500 tabular-nums">
          {parentGroups.length} guardian households
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Parent / Guardian</th>
                <th className="py-3 px-4">Linked Students</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {parentGroups.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    No parent records found.
                  </td>
                </tr>
              ) : (
                parentGroups.map((p) => (
                  <tr key={p.key} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-semibold text-slate-900">{p.parentName}</td>
                    <td className="py-3 px-4 text-slate-700">
                      {p.children.map((c) => `${c.fullName} (${c.className || c.classId})`).join(', ')}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{maskEmail(p.parentEmail)}</td>
                    <td className="py-3 px-4 text-slate-600 tabular-nums">{maskPhone(p.parentPhone)}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setShowParentContact(false);
                          setSelectedParentKey(p.key);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 rounded-lg"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Children
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {activeParent && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-lg">
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="text-xs text-slate-500">Parent / Guardian Profile</div>
                <h3 className="text-lg font-bold text-slate-900 font-heading">{activeParent.parentName}</h3>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5 tabular-nums">
                  <span>
                    {showParentContact ? activeParent.parentEmail || 'No email' : maskEmail(activeParent.parentEmail)}
                    {' · '}
                    {showParentContact ? activeParent.parentPhone || 'No phone' : maskPhone(activeParent.parentPhone)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowParentContact((v) => !v)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {showParentContact ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{showParentContact ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedParentKey(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              {activeParent.children.map((child) => {
                const childMarks = marks.filter((m) => m.studentId === child.id);
                return (
                  <div key={child.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="flex items-center justify-between">
                      <div className="font-semibold text-sm text-slate-900">{child.fullName}</div>
                      <div className="text-xs font-mono text-slate-600 tabular-nums">{child.rollNo}</div>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {child.className || child.classId} · {childMarks.length} mark records
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
