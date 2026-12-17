import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Download,
  FileText,
  MessageSquare,
  Printer,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import {
  VALIDATION_LIMITS,
  type NavSection,
  type SupportRequest,
  type TeacherSubmission,
} from '../../types/school';

interface AdminReportsHubProps {
  onNavigate: (section: NavSection) => void;
}

export function AdminReportsHubModule({ onNavigate }: AdminReportsHubProps) {
  const { user, userProfile, language } = useAuth();
  const {
    classes,
    students,
    teachers,
    attendance,
    payments,
    teacherSubmissions,
    supportRequests,
    registrationRequests,
    posts,
  } = useSchoolData();

  const [activeTab, setActiveTab] = useState<'academic' | 'roster' | 'finance' | 'staff'>('academic');
  const [statusFilter, setStatusFilter] = useState<'all' | 'submitted' | 'approved' | 'revision_requested'>('all');
  const [classFilter, setClassFilter] = useState('all');
  const [inboxRoleFilter, setInboxRoleFilter] = useState<'all' | 'parent' | 'teacher' | 'finance'>('all');
  const [reviewingItem, setReviewingItem] = useState<TeacherSubmission | null>(null);
  const [reviewNotesInput, setReviewNotesInput] = useState('');
  const [replyingSupport, setReplyingSupport] = useState<SupportRequest | null>(null);
  const [supportReplyInput, setSupportReplyInput] = useState('');
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const pendingSubmissionsCount = useMemo(
    () => teacherSubmissions.filter((s) => s.status === 'submitted').length,
    [teacherSubmissions]
  );
  const openStaffReportsCount = useMemo(
    () => supportRequests.filter((r) => r.status === 'open').length,
    [supportRequests]
  );
  const flaggedPosts = useMemo(() => posts.filter((p) => p.reported), [posts]);
  const pendingAdmissions = useMemo(
    () => registrationRequests.filter((r) => r.status === 'pending'),
    [registrationRequests]
  );

  const financeSummary = useMemo(() => {
    let verified = 0;
    let pending = 0;
    let pendingCount = 0;
    let unpaid = 0;
    for (const p of payments) {
      const amt = Number(p.amount) || 0;
      if (p.status === 'paid') verified += amt;
      else if (p.status === 'pending_verification') {
        pending += amt;
        pendingCount += 1;
      } else {
        unpaid += amt;
      }
    }
    return { verified, pending, pendingCount, unpaid };
  }, [payments]);

  const filteredSubmissions = useMemo(() => {
    return teacherSubmissions.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (classFilter !== 'all' && s.classId !== classFilter) return false;
      return true;
    });
  }, [teacherSubmissions, statusFilter, classFilter]);

  const filteredSupportRequests = useMemo(() => {
    return supportRequests.filter((r) => {
      if (inboxRoleFilter === 'all') return true;
      const role = r.senderRole || 'teacher';
      return role === inboxRoleFilter;
    });
  }, [supportRequests, inboxRoleFilter]);

  const gradeRosterReport = useMemo(() => {
    const studentSheets = attendance.filter((a) => a.type === 'student');
    return classes.map((cls) => {
      const enrolled = students.filter((s) => s.classId === cls.id).length;
      const clsSheets = studentSheets.filter((a) => a.classId === cls.id);
      const latestSheet = clsSheets[0] || null;
      const latestAbsent = latestSheet ? latestSheet.absentIds.length : 0;
      const latestPresent = latestSheet ? Math.max(0, enrolled - latestAbsent) : enrolled;
      const attendanceRate =
        latestSheet && enrolled > 0 ? Math.round((latestPresent / enrolled) * 100) : null;
      const capacityRate =
        cls.capacity > 0 ? Math.round((enrolled / cls.capacity) * 100) : 0;
      return {
        id: cls.id,
        name: cls.name,
        teacherName: cls.teacherName || 'Unassigned',
        enrolled,
        capacity: cls.capacity,
        capacityRate,
        sheetsCount: clsSheets.length,
        latestDate: latestSheet?.date || '—',
        attendanceRate,
      };
    });
  }, [classes, students, attendance]);

  const totalCapacity = useMemo(
    () => classes.reduce((acc, c) => acc + (Number(c.capacity) || 0), 0),
    [classes]
  );

  const exportRosterCsv = () => {
    const header = 'Grade,Homeroom Teacher,Enrolled Students,Capacity,Utilization %,Attendance Logs,Latest Date,Latest Attendance %\n';
    const rows = gradeRosterReport
      .map(
        (r) =>
          `"${r.name}","${r.teacherName}",${r.enrolled},${r.capacity},${r.capacityRate}%,${r.sheetsCount},"${r.latestDate}",${r.attendanceRate !== null ? `${r.attendanceRate}%` : 'N/A'}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gefersa_admin_grade_report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleApproveSubmission = async (subm: TeacherSubmission) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'teacher_submissions', subm.id), {
        status: 'approved',
        reviewedBy: user.uid,
        reviewedByName: (userProfile?.displayName || 'Administrator').slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      setActionBanner(`Approved ${subm.className || subm.classId} report from ${subm.submittedByName || 'Teacher'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `teacher_submissions/${subm.id}`);
    }
  };

  const handleToggleSupportStatus = async (id: string, current: 'open' | 'reviewed') => {
    try {
      await updateDoc(doc(db, 'support_requests', id), {
        status: current === 'open' ? 'reviewed' : 'open',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `support_requests/${id}`);
    }
  };

  const handleDismissPostFlag = async (postId: string) => {
    try {
      await updateDoc(doc(db, 'posts', postId), {
        reported: false,
        reportReason: '',
        reportedBy: '',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
    }
  };

  const handleDeleteFlaggedPost = async (postId: string) => {
    try {
      await deleteDoc(doc(db, 'posts', postId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Reports Header */}
      <section className="bg-[#0b3936] text-white rounded-2xl p-5 md:p-6 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-6 h-6 text-[#6ee7b7] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-lg font-bold font-heading">
              {language === 'om'
                ? 'Wiirtuu Gabaasaalee Adimiinii (Admin Reports Hub)'
                : 'Administration Reports & Governance Hub'}
            </h2>
            <p className="text-xs text-emerald-100/90 mt-1 max-w-2xl">
              {language === 'om'
                ? 'Gabaasaaleen barsiisotaa, hojjettoota faayinaansii, hordoffii barattootaa fi galmeewwan hundi kutaa Adimiinii kana keessatti to’atamu.'
                : 'Centralized institutional inbox for teacher mark & count submissions, KG-1–Grade 8 attendance rosters, finance audits, and staff operational reports.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={exportRosterCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white/10 border border-white/20 text-white text-xs font-semibold rounded-lg hover:bg-white/20 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#10947a] whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
        </div>
      </section>

      {actionBanner && (
        <div className="p-3.5 rounded-xl bg-[#e8f5f1] border border-[#b9ddd2] text-xs text-[#0b5546] flex items-center justify-between no-print">
          <span>{actionBanner}</span>
          <button type="button" onClick={() => setActionBanner(null)} className="font-semibold">
            ×
          </button>
        </div>
      )}

      {/* 4 Admin Summary Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setActiveTab('academic')}
          className="bg-white border border-[#e2e8e5] rounded-xl p-5 text-left hover:border-[#0d7c66]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Teacher Reports</span>
            <ClipboardCheck className="w-4 h-4 text-[#0d7c66]" />
          </div>
          <div className="text-2xl font-bold text-[#0f2422] tabular-nums">
            {teacherSubmissions.length}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {pendingSubmissionsCount} awaiting review
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('roster')}
          className="bg-white border border-[#e2e8e5] rounded-xl p-5 text-left hover:border-[#0d7c66]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">KG-1 – Grade 8 Enrollment</span>
            <BarChart3 className="w-4 h-4 text-[#0d7c66]" />
          </div>
          <div className="text-2xl font-bold text-[#0f2422] tabular-nums">{students.length}</div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {classes.length} grades · {totalCapacity} total seats · {teachers.length} teachers
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('finance')}
          className="bg-white border border-[#e2e8e5] rounded-xl p-5 text-left hover:border-[#0d7c66]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Verified Tuition</span>
            <CreditCard className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-[#0f2422] tabular-nums">
            {financeSummary.verified.toLocaleString()} ETB
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {financeSummary.pendingCount} pending verification ({financeSummary.pending.toLocaleString()} ETB)
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('staff')}
          className="bg-white border border-[#e2e8e5] rounded-xl p-5 text-left hover:border-[#0d7c66]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">
              {language === 'om' ? 'Ergaa Maatii & Hojjettootaa' : 'Parents & Staff Inbox'}
            </span>
            <UserCheck className="w-4 h-4 text-[#0d7c66]" />
          </div>
          <div className="text-2xl font-bold text-[#0f2422] tabular-nums">
            {openStaffReportsCount + pendingAdmissions.length + flaggedPosts.length}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {openStaffReportsCount} messages · {pendingAdmissions.length} admissions · {flaggedPosts.length} flags
          </div>
        </button>
      </section>

      {/* Segmented Report Tabs */}
      <div className="bg-white border border-[#e2e8e5] rounded-xl p-2 flex flex-wrap items-center gap-1.5 no-print">
        {(
          [
            { id: 'academic', label: `Teacher Marks & Counts (${teacherSubmissions.length})` },
            { id: 'roster', label: `Grade Roster & Attendance (${classes.length})` },
            { id: 'finance', label: `Finance & Tuition Audit (${payments.length})` },
            {
              id: 'staff',
              label:
                language === 'om'
                  ? `Ergaa Maatii & Barsiisotaa (${supportRequests.length + flaggedPosts.length})`
                  : `Parents, Teachers & Staff Inbox (${supportRequests.length + flaggedPosts.length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-[#0b3936] text-white'
                : 'text-slate-600 hover:bg-[#f6f8f7] hover:text-[#0f2422]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Teacher Marks & Student Count Reports */}
      {activeTab === 'academic' && (
        <section className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden print-reset">
          <div className="px-5 py-4 border-b border-[#e2e8e5] bg-[#f6f8f7] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0b3936] font-heading">
                Teacher Marks &amp; Student Count Reports
              </h3>
              <p className="text-xs text-slate-500">
                Review class student counts and exam averages submitted by teachers.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 no-print">
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
              >
                <option value="all">All Grades (KG-1 – 8)</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as 'all' | 'submitted' | 'approved' | 'revision_requested'
                  )
                }
                className="px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="submitted">Submitted (Pending)</option>
                <option value="approved">Approved</option>
                <option value="revision_requested">Revision Requested</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e2e8e5] bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Teacher</th>
                  <th className="py-3 px-4">Grade</th>
                  <th className="py-3 px-4">Student Count</th>
                  <th className="py-3 px-4">Report Details</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right no-print">Admin Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredSubmissions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No teacher reports match the current filters.
                    </td>
                  </tr>
                ) : (
                  filteredSubmissions.map((subm) => (
                    <tr key={subm.id} className="hover:bg-[#f6f8f7]/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0f2422]">
                          {subm.submittedByName || 'Teacher'}
                        </div>
                        <div className="text-xs text-slate-500 capitalize">
                          {subm.submissionType.replace('_', ' ')}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">
                        {subm.className || subm.classId}
                      </td>
                      <td className="py-3 px-4 tabular-nums font-semibold text-[#0b3936]">
                        {subm.studentCount} students
                        {typeof subm.presentCount === 'number'
                          ? ` (${subm.presentCount} present)`
                          : ''}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {subm.subjectName ? (
                          <div>
                            <span className="font-semibold text-slate-800">{subm.subjectName}</span>
                            {subm.examName ? ` · ${subm.examName}` : ''}
                            <div className="tabular-nums text-slate-500">
                              {subm.marksCount || 0} marks · Avg: {subm.averageScore ?? '—'}%
                            </div>
                          </div>
                        ) : (
                          <span>Class roster count report</span>
                        )}
                        {subm.notes && <div className="text-slate-500 mt-0.5">{subm.notes}</div>}
                        {subm.reviewNotes && (
                          <div className="text-amber-800 mt-0.5 font-medium">
                            Admin Note: {subm.reviewNotes}
                          </div>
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
                      <td className="py-3 px-4 text-right no-print">
                        <div className="inline-flex items-center gap-1.5">
                          {subm.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleApproveSubmission(subm)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351] whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setReviewingItem(subm);
                              setReviewNotesInput(subm.reviewNotes || '');
                            }}
                            className="px-2.5 py-1 border border-[#dce4e0] text-slate-700 text-xs font-medium rounded-lg hover:bg-[#f6f8f7] whitespace-nowrap"
                          >
                            Request Revision
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: Grade Roster & Attendance Report */}
      {activeTab === 'roster' && (
        <section className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden print-reset">
          <div className="px-5 py-4 border-b border-[#e2e8e5] bg-[#f6f8f7] flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0b3936] font-heading">
                School-Wide Grade Enrollment &amp; Attendance Report (KG-1 – Grade 8)
              </h3>
              <p className="text-xs text-slate-500">
                Real-time student enrollment counts, classroom capacity, and latest daily roll call rate.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#0d7c66] tabular-nums">
              {students.length} total students
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e2e8e5] bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Grade / Class</th>
                  <th className="py-3 px-4">Homeroom Teacher</th>
                  <th className="py-3 px-4 text-right">Enrolled</th>
                  <th className="py-3 px-4 text-right">Capacity</th>
                  <th className="py-3 px-4 text-right">Attendance Sheets</th>
                  <th className="py-3 px-4 text-right">Latest Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {gradeRosterReport.map((row) => (
                  <tr key={row.id} className="hover:bg-[#f6f8f7]/70">
                    <td className="py-3 px-4 font-semibold text-[#0f2422]">{row.name}</td>
                    <td className="py-3 px-4 text-slate-600">{row.teacherName}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#0b3936]">
                      {row.enrolled}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-600">
                      {row.capacity} ({row.capacityRate}%)
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-600">
                      {row.sheetsCount} · {row.latestDate}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#0d7c66]">
                      {row.attendanceRate !== null ? `${row.attendanceRate}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: Finance & Tuition Audit Report */}
      {activeTab === 'finance' && (
        <section className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden print-reset">
          <div className="px-5 py-4 border-b border-[#e2e8e5] bg-[#f6f8f7] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0b3936] font-heading">
                Tuition Collection &amp; Verification Report
              </h3>
              <p className="text-xs text-slate-500">
                Summary of verified Telebirr / CBE Birr / office payments and pending verifications.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="px-3.5 py-1.5 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351] no-print"
            >
              Open Payment Verifications
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-5 border-b border-[#e2e8e5]">
            <div className="p-4 rounded-xl bg-[#e8f5f1] border border-[#cbe7de]">
              <div className="text-xs font-medium text-[#0b5546]">Verified Collected</div>
              <div className="text-xl font-bold text-[#0b3936] tabular-nums mt-1">
                {financeSummary.verified.toLocaleString()} ETB
              </div>
            </div>
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-xs font-medium text-amber-800">Pending Review</div>
              <div className="text-xl font-bold text-amber-900 tabular-nums mt-1">
                {financeSummary.pending.toLocaleString()} ETB ({financeSummary.pendingCount})
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-medium text-slate-600">Unpaid / Returned</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                {financeSummary.unpaid.toLocaleString()} ETB
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e2e8e5] bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Grade</th>
                  <th className="py-3 px-4">Fee / Method</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No tuition payment records logged yet.
                    </td>
                  </tr>
                ) : (
                  payments.slice(0, 40).map((p) => (
                    <tr key={p.id} className="hover:bg-[#f6f8f7]/70">
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {p.studentName || p.studentId}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{p.className || p.classId}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {p.title} · {p.paymentMethod || 'Pending'}
                        {p.referenceNo ? ` (${p.referenceNo})` : ''}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#0b3936]">
                        {Number(p.amount).toLocaleString()} {p.currency || 'ETB'}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold capitalize">
                        <span
                          className={
                            p.status === 'paid'
                              ? 'text-emerald-700'
                              : p.status === 'pending_verification'
                                ? 'text-amber-700'
                                : 'text-rose-600'
                          }
                        >
                          {p.status.replace('_', ' ')}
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

      {/* TAB 4: Parents, Teachers & Staff Inbox, Admissions & Flagged Posts */}
      {activeTab === 'staff' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#e2e8e5] bg-[#f6f8f7] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#0d7c66]" />
                <h3 className="text-sm font-bold text-[#0b3936] font-heading">
                  {language === 'om'
                    ? 'Ergaa Maatii, Barsiisotaa fi Hojjettootaa'
                    : 'Parent, Teacher & Staff Messages'}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={inboxRoleFilter}
                  onChange={(e) =>
                    setInboxRoleFilter(e.target.value as 'all' | 'parent' | 'teacher' | 'finance')
                  }
                  className="px-2.5 py-1 text-xs border border-[#dce4e0] rounded-lg bg-white"
                >
                  <option value="all">{language === 'om' ? 'Hunda' : 'All Senders'}</option>
                  <option value="parent">{language === 'om' ? 'Maatii' : 'Parents'}</option>
                  <option value="teacher">{language === 'om' ? 'Barsiisota' : 'Teachers'}</option>
                  <option value="finance">{language === 'om' ? 'Faayinaansii' : 'Finance'}</option>
                </select>
                <span className="text-xs font-semibold text-[#0d7c66] tabular-nums">
                  {openStaffReportsCount} {language === 'om' ? 'banaa' : 'open'}
                </span>
              </div>
            </div>
            <div className="divide-y divide-slate-100 p-5">
              {filteredSupportRequests.length === 0 ? (
                <p className="text-sm text-slate-500">
                  {language === 'om'
                    ? 'Ergaan ykn gabaasni ergame hin jiru.'
                    : 'No parent inquiries or staff operational reports match this filter.'}
                </p>
              ) : (
                filteredSupportRequests.map((req) => {
                  const senderRoleLabel =
                    req.senderRole === 'parent'
                      ? language === 'om'
                        ? 'Maatii'
                        : 'Parent'
                      : req.senderRole === 'finance'
                        ? language === 'om'
                          ? 'Faayinaansii'
                          : 'Finance'
                        : req.senderRole === 'admin'
                          ? 'Admin'
                          : language === 'om'
                            ? 'Barsiisaa'
                            : 'Teacher';
                  return (
                    <div key={req.id} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                              req.senderRole === 'parent'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-[#e8f5f1] text-[#0b5546] border border-[#cbe7de]'
                            }`}
                          >
                            {senderRoleLabel}
                          </span>
                          <span className="text-sm font-semibold text-[#0f2422] truncate">
                            {req.requestType}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 no-print">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingSupport(req);
                              setSupportReplyInput(req.adminReply || '');
                            }}
                            className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-[#0d7c66]/30 text-[#0b5546] bg-[#e8f5f1] hover:bg-[#d5ece5]"
                          >
                            {req.adminReply
                              ? language === 'om'
                                ? 'Deebii Gulaali'
                                : 'Edit Reply'
                              : language === 'om'
                                ? 'Deebii Kenni'
                                : 'Reply'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleSupportStatus(req.id, req.status)}
                            className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${
                              req.status === 'reviewed'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                            }`}
                          >
                            {req.status === 'reviewed'
                              ? language === 'om'
                                ? 'Ilaalame'
                                : 'Reviewed'
                              : language === 'om'
                                ? 'Ilaalame Godhi'
                                : 'Mark Reviewed'}
                          </button>
                        </div>
                      </div>
                      {req.studentName && (
                        <div className="text-xs font-medium text-[#0d7c66] mt-1">
                          {language === 'om' ? 'Barataa' : 'Student'}: {req.studentName}
                        </div>
                      )}
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{req.description}</p>
                      {req.adminReply && (
                        <div className="mt-2 p-2.5 rounded-lg bg-[#f4f9f6] border border-[#cbe7de] text-xs text-[#0b3936]">
                          <span className="font-semibold">
                            {language === 'om' ? 'Deebii Adimiinii' : 'Admin Reply'}:{' '}
                          </span>
                          {req.adminReply}
                        </div>
                      )}
                      <div className="text-[11px] text-slate-400 mt-1.5">
                        {language === 'om' ? 'Ergaan' : 'Sent by'} {req.name} ({req.email})
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="space-y-6">
            <div className="bg-white border border-[#e2e8e5] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <h3 className="text-sm font-bold text-[#0b3936] font-heading">
                    Flagged Community Posts ({flaggedPosts.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('posts')}
                  className="text-xs font-semibold text-[#0d7c66] hover:underline"
                >
                  Open Posts
                </button>
              </div>
              {flaggedPosts.length === 0 ? (
                <p className="text-sm text-slate-500">No community posts flagged for review.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {flaggedPosts.map((post) => (
                    <div key={post.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{post.title}</div>
                          <div className="text-xs text-rose-700 mt-0.5">
                            Reason: {post.reportReason || 'Flagged'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDismissPostFlag(post.id)}
                            className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-lg hover:bg-emerald-100"
                          >
                            Dismiss Flag
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFlaggedPost(post.id)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                            title="Delete post"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#e2e8e5] rounded-xl p-5 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#0b3936]">
                  Home Enrollment Queue ({pendingAdmissions.length} pending)
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Review new KG-1 to Grade 8 student, parent, and teacher account requests.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('registration_requests')}
                className="px-3.5 py-2 bg-[#0b3936] text-white text-xs font-semibold rounded-lg hover:bg-[#0d7c66] whitespace-nowrap"
              >
                Open Admissions
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Admin Revision Request Modal */}
      {reviewingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0b3936] font-heading">
                Request Submission Revision
              </h3>
              <button type="button" onClick={() => setReviewingItem(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!user || !reviewingItem) return;
                try {
                  await updateDoc(doc(db, 'teacher_submissions', reviewingItem.id), {
                    status: 'revision_requested',
                    reviewedBy: user.uid,
                    reviewedByName: (userProfile?.displayName || 'Administrator').slice(0, 120),
                    reviewNotes:
                      reviewNotesInput.trim().slice(0, 400) || 'Please review counts and marks.',
                    updatedAt: serverTimestamp(),
                  });
                  setReviewingItem(null);
                  setActionBanner('Revision feedback sent to teacher.');
                } catch (err) {
                  handleFirestoreError(
                    err,
                    OperationType.UPDATE,
                    `teacher_submissions/${reviewingItem.id}`
                  );
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Admin Feedback *</label>
                <textarea
                  rows={3}
                  required
                  maxLength={400}
                  value={reviewNotesInput}
                  onChange={(e) => setReviewNotesInput(e.target.value)}
                  placeholder="Describe what needs correction..."
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewingItem(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700"
                >
                  Send Revision Note
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Reply to Parent / Teacher / Staff Message Modal */}
      {replyingSupport && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-[#0b3936] font-heading">
                {language === 'om' ? 'Deebii Adimiinii Ergi' : 'Reply to Sender'}
              </h3>
              <button type="button" onClick={() => setReplyingSupport(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 rounded-lg bg-[#f6f8f7] border border-[#dce4e0] text-xs text-slate-700 mb-4 space-y-1">
              <div className="font-semibold text-[#0b3936]">
                {replyingSupport.name} · {replyingSupport.requestType}
              </div>
              {replyingSupport.studentName && (
                <div className="text-[#0d7c66]">Student: {replyingSupport.studentName}</div>
              )}
              <p className="text-slate-600">{replyingSupport.description}</p>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!replyingSupport || !supportReplyInput.trim()) return;
                try {
                  await updateDoc(doc(db, 'support_requests', replyingSupport.id), {
                    status: 'reviewed',
                    adminReply: supportReplyInput.trim().slice(0, 1000),
                  });
                  setActionBanner(
                    language === 'om'
                      ? `Deebiin gara ${replyingSupport.name} tti ergameera.`
                      : `Reply sent to ${replyingSupport.name} and marked reviewed.`
                  );
                  setReplyingSupport(null);
                  setSupportReplyInput('');
                } catch (err) {
                  handleFirestoreError(err, OperationType.UPDATE, `support_requests/${replyingSupport.id}`);
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {language === 'om' ? 'Deebii Keessan *' : 'Admin Reply *'}
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={1000}
                  value={supportReplyInput}
                  onChange={(e) => setSupportReplyInput(e.target.value)}
                  placeholder={
                    language === 'om'
                      ? 'Deebii fi tarkaanfii fudhatame barressi...'
                      : 'Write a clear reply for the parent or teacher...'
                  }
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReplyingSupport(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  {language === 'om' ? 'Haqi' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0d7c66] rounded-lg hover:bg-[#0a6351]"
                >
                  {language === 'om' ? 'Deebii Ergi & Mirkaneessi' : 'Send Reply & Mark Reviewed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const PARENT_REQUEST_CATEGORIES = [
  {
    value: 'Absence / Excuse Note',
    en: 'Absence / Excuse Note',
    om: 'Beeksisa Hafuu Barataa (Excuse)',
  },
  {
    value: 'Child Academic & Marks Inquiry',
    en: 'Child Academic & Marks Inquiry',
    om: 'Gaaffii Qabxii & Barnootaa',
  },
  {
    value: 'Fee / Payment Receipt Question',
    en: 'Fee / Payment Receipt Question',
    om: 'Gaaffii Kaffaltii & Nagahee',
  },
  {
    value: 'Bus / Transport Request',
    en: 'Bus / Transport Request',
    om: 'Gaaffii Geejjibaa (Bus)',
  },
  {
    value: 'Complaint / Feedback to Principal',
    en: 'Complaint / Feedback to Principal',
    om: 'Yaada & Komii Bulchaa Mana Barumsaaf',
  },
] as const;

const STAFF_REQUEST_CATEGORIES = [
  {
    value: 'Academic Progress Report',
    en: 'Academic Progress Report',
    om: 'Gabaasa Adeemsa Barnootaa',
  },
  {
    value: 'Daily Fee Collection Summary',
    en: 'Daily Fee Collection Summary',
    om: 'Gabaasa Kaffaltii Guyyaa',
  },
  {
    value: 'Attendance & Student Welfare',
    en: 'Attendance & Student Welfare',
    om: 'Hordoffii fi Haala Barattootaa',
  },
  {
    value: 'Learning Material Request',
    en: 'Learning Material Request',
    om: 'Gaaffii Maatiriyaalii Barnootaa',
  },
  {
    value: 'Campus & Transport Issue',
    en: 'Campus & Transport Issue',
    om: 'Dhimmoota Mooraa fi Geejjibaa',
  },
] as const;

export function SubmitReportToAdminModule() {
  const { user, userProfile, effectiveRole, language } = useAuth();
  const { classes, students, teacherSubmissions, supportRequests } = useSchoolData();

  const isParent = effectiveRole === 'parent';
  const isFinance = effectiveRole === 'finance';
  const isTeacherOrAdmin = effectiveRole === 'teacher' || effectiveRole === 'admin';

  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || 'cls_kg1');
  const [classNotes, setClassNotes] = useState('');
  const [sendingClass, setSendingClass] = useState(false);

  const defaultReportType = isParent
    ? PARENT_REQUEST_CATEGORIES[0].value
    : isFinance
      ? 'Daily Fee Collection Summary'
      : 'Academic Progress Report';

  const [reportType, setReportType] = useState<string>(defaultReportType);
  const [selectedStudentName, setSelectedStudentName] = useState<string>('');
  const [description, setDescription] = useState('');
  const [sendingOp, setSendingOp] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const categoryOptions = isParent ? PARENT_REQUEST_CATEGORIES : STAFF_REQUEST_CATEGORIES;
  const activeReportType = categoryOptions.some((c) => c.value === reportType)
    ? reportType
    : defaultReportType;

  const classStudentCount = useMemo(
    () => students.filter((s) => s.classId === selectedClassId).length,
    [students, selectedClassId]
  );

  const myClassSubmissions = useMemo(
    () =>
      user
        ? teacherSubmissions.filter((s) => s.submittedBy === user.uid)
        : [],
    [teacherSubmissions, user]
  );

  const myOpReports = useMemo(
    () => (user ? supportRequests.filter((r) => r.createdBy === user.uid) : []),
    [supportRequests, user]
  );

  const handleSendClassCount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedClassId) return;
    const cls = classes.find((c) => c.id === selectedClassId);
    setSendingClass(true);
    setBanner(null);
    try {
      await setDoc(doc(db, 'teacher_submissions', generateDocId('subm')), {
        submissionType: 'roster_count',
        classId: selectedClassId,
        className: cls?.name || '',
        studentCount: classStudentCount,
        notes: classNotes.trim().slice(0, 500),
        status: 'submitted',
        submittedBy: user.uid,
        submittedByName: (userProfile?.displayName || 'Teacher').slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setClassNotes('');
      setBanner(
        language === 'om'
          ? `Gabaasni baay’ina barattootaa ${cls?.name || ''} gara Adimiiniitti ergameera.`
          : `Sent ${cls?.name || 'class'} student count report (${classStudentCount} students) to the Admin Reports Hub.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'teacher_submissions');
    } finally {
      setSendingClass(false);
    }
  };

  const handleSendOperationalReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !description.trim()) return;
    setSendingOp(true);
    setBanner(null);
    try {
      const payload: Record<string, unknown> = {
        name: (userProfile?.displayName || (isParent ? 'Parent' : 'Staff Member')).slice(0, 120),
        email: (userProfile?.email || user.email || 'user@gefersa.edu').slice(0, 200),
        requestType: activeReportType.slice(0, 60),
        description: description.trim().slice(0, VALIDATION_LIMITS.supportDescMax),
        status: 'open',
        senderRole: effectiveRole === 'student' ? 'parent' : effectiveRole,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      };
      const cleanStudent = selectedStudentName.trim().slice(0, 180);
      if (cleanStudent) {
        payload.studentName = cleanStudent;
      }
      await setDoc(doc(db, 'support_requests', generateDocId('rep')), payload);
      setDescription('');
      setSelectedStudentName('');
      setBanner(
        language === 'om'
          ? isParent
            ? 'Ergaan ykn gaaffiin keessan gara Kutaa Adimiiniitti sirriitti ergameera.'
            : 'Gabaasni keessan gara Kutaa Adimiiniitti ergameera.'
          : isParent
            ? 'Your message has been delivered to School Administration.'
            : 'Your report has been delivered to the Administration Portal.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'support_requests');
    } finally {
      setSendingOp(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#e2e8e5] rounded-xl p-5">
        <h2 className="text-base font-bold text-[#0b3936] font-heading">
          {isParent
            ? language === 'om'
              ? 'Ergaa fi Gaaffii Maatii Gara Adimiiniitti Ergi'
              : 'Send Parent Request or Message to School Admin'
            : language === 'om'
              ? 'Gabaasaa fi Ergaa Gara Kutaa Adimiiniitti Ergi'
              : 'Send Report to School Administration'}
        </h2>
        <p className="text-xs text-slate-600 mt-1">
          {isParent
            ? language === 'om'
              ? 'Beeksisa hafuu barataa, gaaffii qabxii, dhimmoota kaffaltii ykn yaada bulchaa mana barumsaatiif ergaa; deebii Adimiiniis asirratti hordofaa.'
              : 'Send absence notes, academic questions, fee inquiries, or feedback directly to School Administration and track Admin replies here.'
            : language === 'om'
              ? 'Gabaasaaleen kutaa, baay’ina barattootaa fi dhimmoota barnootaa gara kutaa Adimiiniitti ergamu; deebii Adimiiniis asirraa hordoftu.'
              : 'Submit class counts, academic updates, or operational reports directly to the Admin Reports Hub. Only your own submitted reports are visible here.'}
        </p>
      </div>

      {banner && (
        <div className="p-3.5 rounded-xl bg-[#e8f5f1] border border-[#b9ddd2] text-xs text-[#0b5546] flex items-center justify-between">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-semibold">
            ×
          </button>
        </div>
      )}

      <div className={`grid grid-cols-1 ${isTeacherOrAdmin ? 'lg:grid-cols-2' : ''} gap-6`}>
        {isTeacherOrAdmin && (
          <form
            onSubmit={handleSendClassCount}
            className="bg-white border border-[#e2e8e5] rounded-xl p-5 space-y-4"
          >
            <div>
              <h3 className="text-sm font-bold text-[#0b3936] font-heading">
                {language === 'om'
                  ? 'Gabaasa Baay’ina Barattoota Kutaa (KG-1 – 8)'
                  : 'Class Student Count Report (KG-1 – Grade 8)'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {language === 'om'
                  ? 'Baay’ina barattoota kutaa keessanii gara Bulchiinsa Adimiiniitti ergaa.'
                  : "Report your grade's current enrolled student count to Administration."}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {language === 'om' ? 'Kutaa Filadhu *' : 'Select Class *'}
                </label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {language === 'om' ? 'Baay’ina Galmaa’e' : 'Enrolled Count'}
                </label>
                <div className="px-3 py-2 text-sm font-bold text-[#0b3936] bg-[#f6f8f7] border border-[#dce4e0] rounded-lg tabular-nums">
                  {classStudentCount} {language === 'om' ? 'barattoota' : 'students'}
                </div>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {language === 'om' ? 'Yaada Adimiiniif (Filannoo)' : 'Notes for Admin (Optional)'}
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={classNotes}
                onChange={(e) => setClassNotes(e.target.value)}
                placeholder={
                  language === 'om'
                    ? 'Hordoffii guyyaa, barattoota haaraa ykn haala daree...'
                    : 'Attendance notes, new arrivals, or classroom observations...'
                }
                className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={sendingClass}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0b3936] text-white text-xs font-semibold rounded-lg hover:bg-[#0d7c66] disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {sendingClass
                  ? language === 'om'
                    ? 'Ergaa jira...'
                    : 'Sending...'
                  : language === 'om'
                    ? 'Gabaasa Kutaa Ergi'
                    : 'Send Class Report to Admin'}
              </button>
            </div>
          </form>
        )}

        <form
          onSubmit={handleSendOperationalReport}
          className="bg-white border border-[#e2e8e5] rounded-xl p-5 space-y-4"
        >
          <div>
            <h3 className="text-sm font-bold text-[#0b3936] font-heading">
              {isParent
                ? language === 'om'
                  ? 'Unka Ergaa Maatii (Gara Bulchiinsaa)'
                  : 'Parent Message / Inquiry to Admin'
                : language === 'om'
                  ? 'Gabaasa Barsiisaa / Hojjetaa Gara Adimiiniitti'
                  : 'Staff / Operational Report to Admin'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isParent
                ? language === 'om'
                  ? 'Dhimma barataa keessanii bulchaa mana barumsaatiif kallattiin ergaa.'
                  : 'Message the school principal or administration office regarding your child.'
                : language === 'om'
                  ? 'Haala barnootaa, hordoffii barattootaa, meeshaalee ykn dhimmoota kaffaltii Adimiiniif ergaa.'
                  : 'Send academic, attendance, student welfare, or teaching support reports to the Principal/Admin.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {isParent
                  ? language === 'om'
                    ? 'Mata-duree Ergaa *'
                    : 'Inquiry Category *'
                  : language === 'om'
                    ? 'Gosa Gabaasaa *'
                    : 'Report Type *'}
              </label>
              <select
                value={activeReportType}
                onChange={(e) => setReportType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
              >
                {categoryOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {language === 'om' ? opt.om : opt.en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {isParent
                  ? language === 'om'
                    ? 'Maqaa Barataa (Filannoo)'
                    : 'Child / Student Name (Optional)'
                  : language === 'om'
                    ? 'Barataa / Kutaa Qabame (Filannoo)'
                    : 'Related Student / Class (Optional)'}
              </label>
              {isParent && students.length > 0 ? (
                <select
                  value={selectedStudentName}
                  onChange={(e) => setSelectedStudentName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                >
                  <option value="">
                    {language === 'om' ? '-- Waliigala / Filadhu --' : '-- General / Select Child --'}
                  </option>
                  {students.map((st) => (
                    <option key={st.id} value={`${st.fullName} (${st.className || st.classId})`}>
                      {st.fullName} ({st.className || st.classId})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  maxLength={180}
                  value={selectedStudentName}
                  onChange={(e) => setSelectedStudentName(e.target.value)}
                  placeholder={
                    isParent
                      ? language === 'om'
                        ? 'Maqaa barataa & kutaa...'
                        : 'e.g. Chaltu Tolosa (Grade 4)'
                      : language === 'om'
                        ? 'Maqaa barataa ykn kutaa...'
                        : 'e.g. Grade 5 or Student Name'
                  }
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {isParent
                ? language === 'om'
                  ? 'Ergaa Guutuu *'
                  : 'Message Details *'
                : language === 'om'
                  ? 'Bal’ina Gabaasaa *'
                  : 'Report Details *'}
            </label>
            <textarea
              rows={4}
              required
              maxLength={1500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isParent
                  ? language === 'om'
                    ? 'Sababa barataan hafe, gaaffii qabxii ykn yaada keessan barressaa...'
                    : 'Write your absence note, question, or message for School Administration...'
                  : language === 'om'
                    ? 'Cuunfaa gabaasaa keessanii Bulchiinsa Adimiiniitiif barressaa...'
                    : 'Write your report summary for School Administration...'
              }
              className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sendingOp}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351] disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {sendingOp
                ? language === 'om'
                  ? 'Ergaa jira...'
                  : 'Sending...'
                : isParent
                  ? language === 'om'
                    ? 'Ergaa Adminiif Ergi'
                    : 'Send Message to Admin'
                  : language === 'om'
                    ? 'Gabaasa Adminiif Ergi'
                    : 'Deliver Report to Admin'}
            </button>
          </div>
        </form>
      </div>

      {/* Personal Sent Reports & Messages History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {isTeacherOrAdmin && (
          <section className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#e2e8e5] bg-[#f6f8f7]">
              <h3 className="text-sm font-bold text-[#0b3936] font-heading">
                {language === 'om'
                  ? `Gabaasaaleen Kutaa & Qabxii Erge (${myClassSubmissions.length})`
                  : `My Sent Class & Marks Reports (${myClassSubmissions.length})`}
              </h3>
            </div>
            <div className="divide-y divide-slate-100 p-5">
              {myClassSubmissions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {language === 'om'
                    ? 'Hanga ammaatti gabaasni kutaa ergame hin jiru.'
                    : 'You have not sent any class reports yet.'}
                </p>
              ) : (
                myClassSubmissions.map((s) => (
                  <div key={s.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0f2422]">
                        {s.className || s.classId} · {s.studentCount} {language === 'om' ? 'barattoota' : 'students'}
                      </span>
                      <span
                        className={`text-xs font-semibold capitalize ${
                          s.status === 'approved'
                            ? 'text-emerald-700'
                            : s.status === 'revision_requested'
                              ? 'text-rose-600'
                              : 'text-amber-700'
                        }`}
                      >
                        {s.status.replace('_', ' ')}
                      </span>
                    </div>
                    {s.subjectName && (
                      <div className="text-xs text-slate-600 mt-0.5">
                        {s.subjectName} · {s.marksCount || 0} marks (Avg {s.averageScore ?? '—'}%)
                      </div>
                    )}
                    {s.reviewNotes && (
                      <div className="text-xs text-amber-800 mt-1 font-medium">
                        {language === 'om' ? 'Yaada Adimiinii' : 'Admin Note'}: {s.reviewNotes}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        <section className={`bg-white border border-[#e2e8e5] rounded-xl overflow-hidden ${!isTeacherOrAdmin ? 'lg:col-span-2' : ''}`}>
          <div className="px-5 py-3.5 border-b border-[#e2e8e5] bg-[#f6f8f7]">
            <h3 className="text-sm font-bold text-[#0b3936] font-heading">
              {isParent
                ? language === 'om'
                  ? `Ergaawwan Ani Adimiiniif Erge (${myOpReports.length})`
                  : `My Messages & Requests to Admin (${myOpReports.length})`
                : language === 'om'
                  ? `Gabaasaalee Hojii Ani Erge (${myOpReports.length})`
                  : `My Operational Reports Sent to Admin (${myOpReports.length})`}
            </h3>
          </div>
          <div className="divide-y divide-slate-100 p-5">
            {myOpReports.length === 0 ? (
              <p className="text-xs text-slate-500">
                {language === 'om'
                  ? 'Hanga ammaatti ergaan gara Adimiiniitti ergame hin jiru.'
                  : 'No messages or reports sent yet.'}
              </p>
            ) : (
              myOpReports.map((r) => (
                <div key={r.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0f2422]">{r.requestType}</span>
                    <span
                      className={`text-xs font-semibold capitalize px-2 py-0.5 rounded-md ${
                        r.status === 'reviewed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {r.status === 'reviewed'
                        ? language === 'om'
                          ? 'Ilaalameera'
                          : 'Reviewed'
                        : language === 'om'
                          ? 'Eeggataa'
                          : 'Open'}
                    </span>
                  </div>
                  {r.studentName && (
                    <div className="text-xs font-medium text-[#0d7c66] mt-0.5">
                      {language === 'om' ? 'Barataa' : 'Student'}: {r.studentName}
                    </div>
                  )}
                  <p className="text-xs text-slate-600 mt-1">{r.description}</p>
                  {r.adminReply && (
                    <div className="mt-2 p-2.5 rounded-lg bg-[#e8f5f1] border border-[#b9ddd2] text-xs text-[#0b3936]">
                      <span className="font-semibold">
                        {language === 'om' ? 'Deebii Adimiinii' : 'Admin Reply'}:{' '}
                      </span>
                      {r.adminReply}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
