import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Calendar as CalendarIcon,
  Camera,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  Database,
  Download,
  FileText,
  GraduationCap,
  IdCard,
  Landmark,
  ScrollText,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { formatEthiopianDate, getEthiopianClock, toEthiopianDate } from '../../lib/ethiopianCalendar';
import { isSafeImageDataUrl } from '../../lib/imageUtils';
import { loadStarterSchoolData, syncPrimaryClassesAndMaterials } from '../../lib/seedData';
import { ROLE_LABELS, UI_COPY } from '../../i18n/translations';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  sortClassesByGrade,
  type CommunityPost,
  type NavSection,
} from '../../types/school';

interface DashboardModuleProps {
  onNavigate: (section: NavSection) => void;
}

interface CalendarItem {
  id: string;
  kind: 'event' | 'exam' | 'leave';
  title: string;
  dateLabel: string;
  description: string;
  targetSection: NavSection;
}

export function DashboardModule({ onNavigate }: DashboardModuleProps) {
  const { user, settings, effectiveRole, language } = useAuth();
  const {
    classes,
    students,
    teachers,
    exams,
    events,
    notifications,
    leaves,
    marks,
    attendance,
    payments,
    documents,
    teacherSubmissions,
    supportRequests,
    registrationRequests,
    users,
    posts,
  } = useSchoolData();

  const copy = UI_COPY[language];
  const roleLabels = ROLE_LABELS[language];
  const isAdminView = effectiveRole === 'admin';
  const [seeding, setSeeding] = useState(false);
  const [seedFeedback, setSeedFeedback] = useState<string | null>(null);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedItem, setSelectedItem] = useState<CalendarItem | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<CommunityPost | null>(null);
  const [calendarFilter, setCalendarFilter] = useState<'all' | 'event' | 'exam' | 'leave'>('all');

  const handleLoadStarter = async () => {
    if (!user || seeding) return;
    setSeeding(true);
    setSeedFeedback(null);
    try {
      const created = await loadStarterSchoolData(user.uid);
      setSeedFeedback(
        created
          ? 'KG-1 to Grade 8 starter school data has been loaded into Gefersa Academy.'
          : 'Starter school data is already loaded.'
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleSyncPrimaryGrades = async () => {
    if (!user || seeding) return;
    setSeeding(true);
    setSeedFeedback(null);
    try {
      const count = await syncPrimaryClassesAndMaterials(user.uid);
      setSeedFeedback(
        count > 0
          ? `Added ${count} KG-1 to Grade 8 classes, subjects, and grade reading materials.`
          : 'All KG-1 through Grade 8 classes and starter reading materials are already present.'
      );
    } finally {
      setSeeding(false);
    }
  };

  const exportStudentsCsv = () => {
    if (students.length === 0) return;
    const headers = ['Roll No', 'Full Name', 'Class', 'Gender', 'Phone', 'Parent Name', 'Parent Phone'];
    const rows = students.map((s) => [
      s.rollNo,
      s.fullName,
      s.className || '',
      s.gender,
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

  const monthMeta = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const monthLabel = currentMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return { year, month, monthLabel, cells };
  }, [currentMonth]);

  const calendarItemsByDate = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    const pushItem = (dateStr: string, item: CalendarItem) => {
      if (!dateStr) return;
      const list = map.get(dateStr) || [];
      list.push(item);
      map.set(dateStr, list);
    };

    for (const ev of events) {
      pushItem(ev.startDate, {
        id: `ev_${ev.id}`,
        kind: 'event',
        title: ev.title,
        dateLabel: `${ev.startDate}${ev.endDate && ev.endDate !== ev.startDate ? ` – ${ev.endDate}` : ''}${ev.startTime ? ` · ${ev.startTime}` : ''}`,
        description: ev.description || 'School calendar event.',
        targetSection: 'events',
      });
    }

    for (const ex of exams) {
      pushItem(ex.startDate, {
        id: `ex_${ex.id}`,
        kind: 'exam',
        title: `${ex.name} (${ex.className || 'Class'})`,
        dateLabel: `${ex.startDate} – ${ex.endDate}`,
        description: `Scheduled examination for ${ex.className || ex.classId}.`,
        targetSection: 'exams',
      });
    }

    for (const lv of leaves) {
      pushItem(lv.fromDate, {
        id: `lv_${lv.id}`,
        kind: 'leave',
        title: lv.reason || `Holiday (${lv.className || 'All'})`,
        dateLabel: `${lv.fromDate} – ${lv.toDate}`,
        description: `Class scope: ${lv.className || lv.classId}.`,
        targetSection: 'leaves',
      });
    }

    return map;
  }, [events, exams, leaves]);

  const feeSummary = useMemo(() => {
    let collected = 0;
    let pending = 0;
    let paidCount = 0;
    let unpaidCount = 0;
    for (const p of payments) {
      const amt = Number(p.amount) || 0;
      if (p.status === 'paid') {
        collected += amt;
        paidCount += 1;
      } else {
        pending += amt;
        unpaidCount += 1;
      }
    }
    return { collected, pending, paidCount, unpaidCount };
  }, [payments]);

  const feeByMonthData = useMemo(() => {
    const bucket = new Map<string, { label: string; collected: number; pending: number }>();
    for (const p of payments) {
      const rawDate = p.paidDate || '';
      const ym = rawDate.length >= 7 ? rawDate.slice(0, 7) : 'Current';
      const label =
        ym === 'Current'
          ? language === 'om'
            ? 'Amma'
            : 'Current'
          : new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-US', {
              month: 'short',
              year: '2-digit',
            });
      const prev = bucket.get(ym) || { label, collected: 0, pending: 0 };
      const amt = Number(p.amount) || 0;
      if (p.status === 'paid') prev.collected += amt;
      else prev.pending += amt;
      bucket.set(ym, prev);
    }
    return Array.from(bucket.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([, v]) => v);
  }, [payments, language]);

  const studentsByClassData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of students) {
      counts.set(s.classId, (counts.get(s.classId) || 0) + 1);
    }
    const sorted = sortClassesByGrade(classes);
    return sorted.map((c) => {
      const base = c.name.split('—')[0].trim();
      const label =
        language === 'om' ? base.replace(/^Grade\s+/i, 'Kutaa ') : base;
      return {
        id: c.id,
        name: label,
        fullName: c.name,
        count: counts.get(c.id) || 0,
      };
    });
  }, [classes, students, language]);

  const maxMonthFee = useMemo(
    () => Math.max(1, ...feeByMonthData.map((row) => Math.max(row.collected, row.pending))),
    [feeByMonthData]
  );

  const todayAttendanceSummary = useMemo(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const todaySheets = attendance.filter((a) => a.type === 'student' && a.date === todayKey);
    const totalStudentsCount = students.length;
    if (todaySheets.length === 0 || totalStudentsCount === 0) {
      return {
        sheetCount: attendance.filter((a) => a.type === 'student').length,
        rate: null as number | null,
      };
    }
    const absentSet = new Set<string>();
    for (const sheet of todaySheets) {
      for (const id of sheet.absentIds || []) absentSet.add(id);
    }
    const present = Math.max(0, totalStudentsCount - absentSet.size);
    return {
      sheetCount: todaySheets.length,
      rate: Math.round((present / totalStudentsCount) * 100),
    };
  }, [attendance, students]);

  const unpaidPayments = useMemo(
    () => payments.filter((p) => p.status === 'unpaid' || p.status === 'partial' || p.status === 'rejected'),
    [payments]
  );

  const pendingVerificationPayments = useMemo(
    () => payments.filter((p) => p.status === 'pending_verification'),
    [payments]
  );

  const pendingTeacherSubmissions = useMemo(
    () => teacherSubmissions.filter((s) => s.status === 'submitted'),
    [teacherSubmissions]
  );

  const openStaffReports = useMemo(
    () => supportRequests.filter((r) => r.status === 'open'),
    [supportRequests]
  );

  const pendingRegistrations = useMemo(
    () => registrationRequests.filter((r) => r.status === 'pending'),
    [registrationRequests]
  );

  const pendingDirectUsers = useMemo(() => {
    const pendingReqUids = new Set(pendingRegistrations.map((r) => r.applicantUid));
    return users.filter(
      (u) =>
        u.status === 'pending' &&
        u.role !== 'admin' &&
        u.email.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL &&
        !pendingReqUids.has(u.uid)
    );
  }, [users, pendingRegistrations]);

  const totalPendingApprovals = pendingRegistrations.length + pendingDirectUsers.length;

  const myRevisionSubmissions = useMemo(
    () =>
      user
        ? teacherSubmissions.filter(
            (s) => s.submittedBy === user.uid && s.status === 'revision_requested'
          )
        : [],
    [teacherSubmissions, user]
  );

  const recentPhotos = useMemo(
    () => posts.filter((p) => isSafeImageDataUrl(p.imageDataUrl)).slice(0, 4),
    [posts]
  );

  const personalAttendanceSummary = useMemo(() => {
    const classIds = new Set(students.map((s) => s.classId));
    const studentIds = new Set(students.map((s) => s.id));
    const relevantSheets = attendance.filter(
      (a) => a.type === 'student' && (!a.classId || classIds.size === 0 || classIds.has(a.classId))
    );
    const totalDays = relevantSheets.length;
    const absentDays = relevantSheets.filter((a) =>
      a.absentIds.some((id) => studentIds.has(id))
    ).length;
    const presentDays = Math.max(0, totalDays - absentDays);
    const rate = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 100;
    return { totalDays, presentDays, absentDays, rate };
  }, [attendance, students]);

  const showStarterCta = isAdminView && !settings?.seeded && classes.length === 0 && students.length === 0;
  const missingPrimaryGrades =
    isAdminView &&
    !showStarterCta &&
    (!classes.some((c) => c.id === 'cls_kg1') || !classes.some((c) => c.id === 'cls_grade1'));

  const isFinanceOrAdmin = isAdminView || effectiveRole === 'finance';

  const overviewSeries = useMemo(() => {
    if (isFinanceOrAdmin) {
      return {
        title:
          language === 'om'
            ? `Galii & Kaffaltii · ${settings?.academicYear || '2025–2026'}`
            : `Income & Fees Overview · ${settings?.academicYear || '2025–2026'}`,
        kpis: [
          {
            value: `${feeSummary.collected.toLocaleString()}`,
            sub: language === 'om' ? 'Galii Kaffalame (ETB)' : 'Total collected (ETB)',
          },
          {
            value: `${feeSummary.pending.toLocaleString()}`,
            sub: language === 'om' ? 'Kaffaltii Hafe (ETB)' : 'Total pending (ETB)',
          },
          {
            value: `${(feeSummary.collected + feeSummary.pending).toLocaleString()}`,
            sub: language === 'om' ? 'Walii Gala (ETB)' : 'Total billed (ETB)',
          },
          {
            value: `${feeSummary.paidCount}`,
            sub: language === 'om' ? 'Nagahee Mirkanaa’e' : 'Verified receipts',
          },
        ],
        maxVal: Math.max(
          1000,
          ...feeByMonthData.map((r) => Math.max(r.collected, r.pending))
        ),
        bars: feeByMonthData.map((r) => ({
          label: r.label,
          primary: r.collected,
          secondary: r.pending,
          primaryTitle: `Collected: ${r.collected.toLocaleString()} ETB`,
          secondaryTitle: `Pending: ${r.pending.toLocaleString()} ETB`,
        })),
        primaryLabel: language === 'om' ? 'Kaffalame' : 'Collected',
        secondaryLabel: language === 'om' ? 'Hafe' : 'Pending',
      };
    }
    if (effectiveRole === 'teacher') {
      return {
        title:
          language === 'om'
            ? `Barattoota Kutaawwaniin (KG-1 – 8)`
            : `Students by Class Overview (KG-1 – 8)`,
        kpis: [
          {
            value: `${students.length}`,
            sub: language === 'om' ? 'Barattoota' : 'Active students',
          },
          {
            value: `${exams.length}`,
            sub: language === 'om' ? 'Qormaata' : 'Scheduled exams',
          },
          {
            value: `${marks.length}`,
            sub: language === 'om' ? 'Qabxii Galmaa’e' : 'Marks recorded',
          },
          {
            value: `${attendance.length}`,
            sub: language === 'om' ? 'Hordoffii' : 'Attendance sheets',
          },
        ],
        maxVal: Math.max(10, ...studentsByClassData.map((r) => r.count)),
        bars: studentsByClassData.slice(0, 10).map((r) => ({
          label: r.name,
          primary: r.count,
          secondary: 0,
          primaryTitle: `${r.fullName}: ${r.count} students`,
          secondaryTitle: '',
        })),
        primaryLabel: language === 'om' ? 'Barattoota' : 'Students',
        secondaryLabel: '',
      };
    }
    return {
      title:
        language === 'om'
          ? `Cuunfaa Kaffaltii & Hordoffii Koo`
          : `My Fees & Attendance Overview`,
      kpis: [
        {
          value: `${feeSummary.collected.toLocaleString()}`,
          sub: language === 'om' ? 'Kaffalame (ETB)' : 'Paid fees (ETB)',
        },
        {
          value: `${feeSummary.pending.toLocaleString()}`,
          sub: language === 'om' ? 'Hafe (ETB)' : 'Balance due (ETB)',
        },
        {
          value: personalAttendanceSummary.totalDays > 0 ? `${personalAttendanceSummary.rate}%` : '—',
          sub: language === 'om' ? 'Hordoffii' : 'Attendance rate',
        },
        {
          value: `${marks.length}`,
          sub: language === 'om' ? 'Qabxii Qormaataa' : 'Exam marks',
        },
      ],
      maxVal: Math.max(
        1000,
        ...feeByMonthData.map((r) => Math.max(r.collected, r.pending))
      ),
      bars: feeByMonthData.map((r) => ({
        label: r.label,
        primary: r.collected,
        secondary: r.pending,
        primaryTitle: `Paid: ${r.collected.toLocaleString()} ETB`,
        secondaryTitle: `Due: ${r.pending.toLocaleString()} ETB`,
      })),
      primaryLabel: language === 'om' ? 'Kaffalame' : 'Paid',
      secondaryLabel: language === 'om' ? 'Hafe' : 'Balance Due',
    };
  }, [
    isFinanceOrAdmin,
    effectiveRole,
    language,
    settings?.academicYear,
    feeSummary,
    feeByMonthData,
    students.length,
    exams.length,
    marks.length,
    attendance.length,
    studentsByClassData,
    personalAttendanceSummary,
  ]);

  const yTicks = useMemo(() => {
    const m = overviewSeries.maxVal;
    return [m, Math.round(m * 0.75), Math.round(m * 0.5), Math.round(m * 0.25), 0];
  }, [overviewSeries.maxVal]);

  const topStatCards: {
    title: string;
    subtitle: string;
    value: string | number;
    highlighted?: boolean;
    onClick: () => void;
  }[] = [
    {
      title: language === 'om' ? 'Barattoota' : 'Student',
      subtitle:
        effectiveRole === 'student' || effectiveRole === 'parent'
          ? language === 'om'
            ? 'Barataa walqabate'
            : 'Linked students'
          : language === 'om'
            ? 'Barattoota hunda'
            : 'Total students',
      value: students.length,
      onClick: () =>
        onNavigate(
          effectiveRole === 'student'
            ? 'marks'
            : effectiveRole === 'finance'
              ? 'payments'
              : 'students'
        ),
    },
    {
      title:
        effectiveRole === 'student' || effectiveRole === 'parent'
          ? language === 'om'
            ? 'Kutaawwan'
            : 'Classes'
          : language === 'om'
            ? 'Barsiisota'
            : 'Teachers',
      subtitle:
        effectiveRole === 'student' || effectiveRole === 'parent'
          ? 'KG-1 – Grade 8'
          : language === 'om'
            ? 'Barsiisota hunda'
            : 'Total teachers',
      value:
        effectiveRole === 'student' || effectiveRole === 'parent'
          ? classes.length
          : teachers.length,
      onClick: () =>
        onNavigate(
          effectiveRole === 'student' || effectiveRole === 'parent'
            ? 'classes'
            : effectiveRole === 'finance'
              ? 'payments'
              : 'teachers'
        ),
    },
    {
      title:
        effectiveRole === 'finance'
          ? language === 'om'
            ? 'Nagahee'
            : 'Invoices'
          : language === 'om'
            ? 'Kitaabota & Dubbisa'
            : 'Library',
      subtitle:
        effectiveRole === 'finance'
          ? language === 'om'
            ? 'Galmee kaffaltii'
            : 'Fee records'
          : language === 'om'
            ? 'Maatiriyaalii hunda'
            : 'Total materials',
      value: effectiveRole === 'finance' ? payments.length : documents.length,
      highlighted: true,
      onClick: () => onNavigate(effectiveRole === 'finance' ? 'payments' : 'documents'),
    },
    {
      title:
        effectiveRole === 'student' || effectiveRole === 'parent'
          ? language === 'om'
            ? 'Hordoffii'
            : 'Attendance'
          : language === 'om'
            ? 'Kutaawwan'
            : 'Classes',
      subtitle:
        effectiveRole === 'student' || effectiveRole === 'parent'
          ? language === 'om'
            ? 'Argamuu barataa'
            : 'Attendance rate'
          : language === 'om'
            ? 'KG-1 hanga Kutaa 8'
            : 'Total classes',
      value:
        effectiveRole === 'student' || effectiveRole === 'parent'
          ? personalAttendanceSummary.totalDays > 0
            ? `${personalAttendanceSummary.rate}%`
            : '—'
          : classes.length,
      onClick: () =>
        onNavigate(
          effectiveRole === 'student' || effectiveRole === 'parent'
            ? 'student_attendance'
            : 'classes'
        ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Signature 4-Card KPI Strip matching reference dashboard */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {topStatCards.map((card) => (
          <button
            key={card.title}
            type="button"
            onClick={card.onClick}
            className={`rounded-xl px-5 py-4 flex items-center justify-between gap-3 text-left transition-all cursor-pointer ${
              card.highlighted
                ? 'bg-[#3ea2f4] text-white shadow-[0_8px_20px_rgba(62,162,244,0.32)] hover:bg-[#2a93ea]'
                : 'bg-[#e3f0fc] text-[#1f3b57] border border-[#d1e5fa] shadow-[0_4px_14px_rgba(14,130,224,0.06)] hover:border-[#3ea2f4] hover:bg-[#d8ebfc]'
            }`}
          >
            <div className="min-w-0">
              <div
                className={`text-sm font-bold truncate ${
                  card.highlighted ? 'text-white' : 'text-[#243b53]'
                }`}
              >
                {card.title}
              </div>
              <div
                className={`text-[11px] truncate mt-0.5 ${
                  card.highlighted ? 'text-sky-50/90' : 'text-[#5b7188]'
                }`}
              >
                {card.subtitle}
              </div>
            </div>
            <div
              className={`text-xl font-extrabold tabular-nums shrink-0 ${
                card.highlighted ? 'text-white' : 'text-[#0e82e0]'
              }`}
            >
              {card.value}
            </div>
          </button>
        ))}
      </section>

      {/* Main Signature Ice-Blue Income / Overview Panel with Thin Bar Chart */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-bold text-[#243b53] font-heading">
            {overviewSeries.title}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {showStarterCta && (
              <button
                type="button"
                onClick={handleLoadStarter}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0e82e0] text-white text-xs font-semibold rounded-lg hover:bg-[#0b6fc2] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                {seeding ? 'Loading Data...' : copy.loadStarterData}
              </button>
            )}
            {missingPrimaryGrades && (
              <button
                type="button"
                onClick={handleSyncPrimaryGrades}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#3ea2f4] text-white text-xs font-semibold rounded-lg hover:bg-[#0e82e0] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                {seeding ? 'Syncing...' : 'Add KG-1 – Grade 8 Classes & Materials'}
              </button>
            )}
            {isAdminView && (
              <button
                type="button"
                onClick={() => onNavigate('admin_reports')}
                className="text-xs font-semibold text-[#0e82e0] hover:underline cursor-pointer"
              >
                {language === 'om' ? 'Wiirtuu Gabaasaalee Bani' : 'Open Reports Hub'}
              </button>
            )}
          </div>
        </div>

        <div className="bg-[#edf5fd] border border-[#d6e8fb] rounded-2xl p-5 sm:p-6 shadow-[0_6px_22px_rgba(14,130,224,0.06)] space-y-6">
          {/* 4 Clean Inline Totals matching reference */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 px-1">
            {overviewSeries.kpis.map((k) => (
              <div key={k.sub} className="min-w-0">
                <div className="text-xl sm:text-2xl font-bold text-[#2f4358] tabular-nums truncate">
                  {k.value}
                </div>
                <div className="text-xs text-[#647b92] mt-0.5 truncate">{k.sub}</div>
              </div>
            ))}
          </div>

          {/* Crisp Thin Vertical Bar Chart (Royal Blue #1f4898 vs Crimson #d63649) */}
          <div className="pt-2">
            {overviewSeries.secondaryLabel && (
              <div className="flex items-center justify-end gap-4 text-[11px] font-medium text-[#52687e] mb-2">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#1f4898]" />
                  {overviewSeries.primaryLabel}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#d63649]" />
                  {overviewSeries.secondaryLabel}
                </span>
              </div>
            )}

            <div className="relative h-52 flex gap-3">
              {/* Y-Axis Labels */}
              <div className="w-11 shrink-0 flex flex-col justify-between text-right text-[11px] text-[#52687e] tabular-nums pb-6">
                {yTicks.map((val, i) => (
                  <span key={`${val}-${i}`}>
                    {val >= 1000 ? `${Math.round(val / 100) / 10}k` : val}
                  </span>
                ))}
              </div>

              {/* Gridlines + Bars */}
              <div className="relative flex-1 flex flex-col justify-end pb-6">
                <div className="pointer-events-none absolute inset-0 bottom-6 flex flex-col justify-between">
                  {yTicks.map((_, i) => (
                    <div key={i} className="w-full border-t border-[#cde0f3]" />
                  ))}
                </div>

                {overviewSeries.bars.length === 0 ? (
                  <div className="relative z-10 h-full flex items-center justify-center text-xs text-[#52687e]">
                    {language === 'om'
                      ? 'Ragaan yommuu galmaa’u chaartiin asitti mul’ata.'
                      : 'Bars appear automatically as fees or student records are added.'}
                  </div>
                ) : (
                  <div className="relative z-10 h-full flex items-end justify-around gap-2 px-2">
                    {overviewSeries.bars.map((bar) => {
                      const pHeight =
                        bar.primary > 0
                          ? Math.max(4, Math.round((bar.primary / overviewSeries.maxVal) * 100))
                          : 0;
                      const sHeight =
                        bar.secondary > 0
                          ? Math.max(4, Math.round((bar.secondary / overviewSeries.maxVal) * 100))
                          : 0;
                      return (
                        <div
                          key={bar.label}
                          className="flex-1 h-full flex flex-col items-center justify-end group relative"
                        >
                          <div className="w-full h-full flex items-end justify-center gap-1.5">
                            {pHeight > 0 && (
                              <div
                                className="w-1.5 sm:w-2 bg-[#1f4898] rounded-t-xs transition-all group-hover:opacity-85"
                                style={{ height: `${pHeight}%` }}
                                title={bar.primaryTitle}
                              />
                            )}
                            {sHeight > 0 && (
                              <div
                                className="w-1.5 sm:w-2 bg-[#d63649] rounded-t-xs transition-all group-hover:opacity-85"
                                style={{ height: `${sHeight}%` }}
                                title={bar.secondaryTitle}
                              />
                            )}
                          </div>
                          <span className="absolute -bottom-6 text-[10px] sm:text-[11px] font-medium text-[#52687e] whitespace-nowrap tabular-nums">
                            {bar.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Action Button Strip harmonized to clean blue/white theme */}
      <section className="flex flex-wrap items-center gap-2 no-print">
        {isAdminView && (
          <button
            type="button"
            onClick={() => onNavigate('registration_requests')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0e82e0] text-white text-xs font-semibold rounded-lg hover:bg-[#0b6fc2] transition-colors whitespace-nowrap cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {language === 'om' ? 'Galmee Haaraa' : 'New Admission'}
          </button>
        )}

        {(isFinanceOrAdmin || effectiveRole === 'student' || effectiveRole === 'parent') && (
          <button
            type="button"
            onClick={() => onNavigate('payments')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#d2e6fa] text-[#1d3449] text-xs font-semibold rounded-lg hover:bg-[#edf5fd] transition-colors whitespace-nowrap cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5 text-[#0e82e0]" />
            {isFinanceOrAdmin
              ? language === 'om'
                ? 'Kaffaltii Sassaabi'
                : 'Collect Fee'
              : language === 'om'
                ? 'Kaffaltii Manaa'
                : 'Pay Fee Now'}
          </button>
        )}

        {isFinanceOrAdmin && (
          <button
            type="button"
            onClick={() => onNavigate('finance_manager')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#d2e6fa] text-[#1d3449] text-xs font-semibold rounded-lg hover:bg-[#edf5fd] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Landmark className="w-3.5 h-3.5 text-[#0e82e0]" />
            {language === 'om' ? 'Faayinaansii, Galii & Excel' : 'Finance, Revenue & Excel'}
          </button>
        )}

        {effectiveRole !== 'finance' && (
          <button
            type="button"
            onClick={() => onNavigate('id_cards')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#d2e6fa] text-[#1d3449] text-xs font-semibold rounded-lg hover:bg-[#edf5fd] transition-colors whitespace-nowrap cursor-pointer"
          >
            <IdCard className="w-3.5 h-3.5 text-[#0e82e0]" />
            {language === 'om' ? 'ID Barataa (2-Fuula)' : 'Student ID Cards'}
          </button>
        )}

        {effectiveRole !== 'finance' && (
          <button
            type="button"
            onClick={() => onNavigate('student_attendance')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#d2e6fa] text-[#1d3449] text-xs font-semibold rounded-lg hover:bg-[#edf5fd] transition-colors whitespace-nowrap cursor-pointer"
          >
            <ClipboardCheck className="w-3.5 h-3.5 text-[#0e82e0]" />
            {language === 'om' ? 'Hordoffii' : 'Attendance'}
          </button>
        )}

        {effectiveRole !== 'finance' && (
          <button
            type="button"
            onClick={() => onNavigate('documents')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#d2e6fa] text-[#1d3449] text-xs font-semibold rounded-lg hover:bg-[#edf5fd] transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#0e82e0]" />
            {language === 'om' ? 'Maatiriyaalii Dubbisaa' : 'Learning Materials'}
          </button>
        )}

        <button
          type="button"
          onClick={() =>
            onNavigate(
              isAdminView
                ? 'admin_reports'
                : effectiveRole === 'teacher' || effectiveRole === 'finance'
                  ? 'submit_report'
                  : 'marks'
            )
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#d2e6fa] text-[#1d3449] text-xs font-semibold rounded-lg hover:bg-[#edf5fd] transition-colors whitespace-nowrap cursor-pointer"
        >
          <BarChart3 className="w-3.5 h-3.5 text-[#0e82e0]" />
          {isAdminView
            ? language === 'om'
              ? 'Gabaasaalee'
              : 'Reports'
            : effectiveRole === 'teacher' || effectiveRole === 'finance'
              ? language === 'om'
                ? 'Gabaasa Ergi'
                : 'Send Report'
              : language === 'om'
                ? 'Qabxii'
                : 'Report Cards'}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('school_forms')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#d2e6fa] text-[#1d3449] text-xs font-semibold rounded-lg hover:bg-[#edf5fd] transition-colors whitespace-nowrap cursor-pointer"
        >
          <ClipboardList className="w-3.5 h-3.5 text-[#0e82e0]" />
          {language === 'om' ? 'Unkaalee Fayyadamaa' : 'School Forms'}
        </button>

        {isAdminView && (
          <button
            type="button"
            onClick={() => onNavigate('letterhead')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#d2e6fa] text-[#1d3449] text-xs font-semibold rounded-lg hover:bg-[#edf5fd] transition-colors whitespace-nowrap cursor-pointer"
          >
            <ScrollText className="w-3.5 h-3.5 text-[#0e82e0]" />
            {language === 'om' ? 'Xalayaa A4' : 'A4 Letterhead'}
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigate('notify')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#d2e6fa] text-[#1d3449] text-xs font-semibold rounded-lg hover:bg-[#edf5fd] transition-colors whitespace-nowrap cursor-pointer"
        >
          <Bell className="w-3.5 h-3.5 text-[#0e82e0]" />
          {isAdminView || effectiveRole === 'teacher'
            ? language === 'om'
              ? 'Beeksisa Maxxansi'
              : 'Post Notice'
            : language === 'om'
              ? 'Beeksisa'
              : 'Notices'}
        </button>

        {(isAdminView || effectiveRole === 'teacher') && students.length > 0 && (
          <button
            type="button"
            onClick={exportStudentsCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#d2e6fa] text-[#1d3449] text-xs font-semibold rounded-lg hover:bg-[#edf5fd] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#0e82e0]" />
            {language === 'om' ? 'Barattoota CSV Buusi' : 'Export Students'}
          </button>
        )}
      </section>

      {seedFeedback && (
        <div className="p-3.5 bg-[#e3f0fc] border border-[#b9d9f7] rounded-xl text-sm text-[#17365d] flex items-center justify-between">
          <span>{seedFeedback}</span>
          <button type="button" onClick={() => setSeedFeedback(null)} className="font-semibold">
            ×
          </button>
        </div>
      )}

      {/* Actionable Review Alerts */}
      {isFinanceOrAdmin && pendingVerificationPayments.length > 0 && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-amber-900">
            <CreditCard className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="font-medium">
              {pendingVerificationPayments.length} remote fee payment
              {pendingVerificationPayments.length > 1 ? 's' : ''} awaiting verification.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('payments')}
            className="px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Verify Payments
          </button>
        </div>
      )}

      {isAdminView && (pendingTeacherSubmissions.length > 0 || openStaffReports.length > 0) && (
        <div className="p-3.5 bg-[#e3f0fc] border border-[#b9d9f7] rounded-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-[#17365d]">
            <ClipboardCheck className="w-4 h-4 text-[#0e82e0] shrink-0" />
            <span className="font-medium">
              {pendingTeacherSubmissions.length} teacher mark/count report
              {pendingTeacherSubmissions.length === 1 ? '' : 's'} &amp; {openStaffReports.length}{' '}
              staff operational report{openStaffReports.length === 1 ? '' : 's'} waiting in Admin Reports Hub.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('admin_reports')}
            className="px-3 py-1.5 bg-[#0e82e0] text-white text-xs font-semibold rounded-lg hover:bg-[#0b6fc2] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Review Incoming Reports
          </button>
        </div>
      )}

      {isAdminView && totalPendingApprovals > 0 && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-amber-950">
            <UserCheck className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="font-medium">
              {language === 'om'
                ? `Fayyadamtoonni ${totalPendingApprovals} eeyyama Adimiinii eegaa jiru.`
                : `${totalPendingApprovals} user account${totalPendingApprovals > 1 ? 's' : ''} (${pendingRegistrations.length} registration form${pendingRegistrations.length === 1 ? '' : 's'}, ${pendingDirectUsers.length} direct sign-in) waiting for Admin approval.`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('registration_requests')}
            className="px-3 py-1.5 bg-[#0e82e0] text-white text-xs font-semibold rounded-lg hover:bg-[#0b6fc2] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {language === 'om' ? 'Fayyadamtoota Mirkaneessi' : 'Approve Pending Users'}
          </button>
        </div>
      )}

      {effectiveRole === 'teacher' && myRevisionSubmissions.length > 0 && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-rose-900">
            <ClipboardCheck className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="font-medium">
              Admin requested revisions on {myRevisionSubmissions.length} of your sent reports.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('submit_report')}
            className="px-3 py-1.5 bg-rose-600 text-white text-xs font-semibold rounded-lg hover:bg-rose-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Feedback
          </button>
        </div>
      )}

      {(effectiveRole === 'parent' || effectiveRole === 'teacher') &&
        supportRequests.some((r) => Boolean(r.adminReply)) && (
          <div className="p-3.5 bg-[#e3f0fc] border border-[#b9d9f7] rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm text-[#17365d]">
              <Send className="w-4 h-4 text-[#0e82e0] shrink-0" />
              <span className="font-medium">
                {language === 'om'
                  ? 'Adimiiniin ergaa keessaniif deebii kenneera.'
                  : 'School Administration replied to your submitted message/report.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('submit_report')}
              className="px-3 py-1.5 bg-[#0e82e0] text-white text-xs font-semibold rounded-lg hover:bg-[#0b6fc2] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {language === 'om' ? 'Deebii Ilaali' : 'Read Admin Reply'}
            </button>
          </div>
        )}

      {(effectiveRole === 'student' || effectiveRole === 'parent') && unpaidPayments.length > 0 && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-amber-900">
            <CreditCard className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="font-medium">
              You have {unpaidPayments.length} pending or unpaid fee record
              {unpaidPayments.length > 1 ? 's' : ''}. Pay directly from home with Telebirr or CBE
              Birr.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('payments')}
            className="px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Pay Fee Now
          </button>
        </div>
      )}

      {/* Secondary Breakdown Row scoped cleanly by Role */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* Finance Verification Queue Card (Finance Portal only) */}
        {effectiveRole === 'finance' && (
          <div className="bg-white border border-[#d2e6fa] rounded-xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#0e82e0]" />
                <h3 className="text-sm font-bold text-[#17365d] font-heading">
                  {language === 'om' ? 'Kaffaltii Mirkaneessuu Eegu' : 'Remote Payment Verification Queue'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('payments')}
                className="text-xs font-semibold text-[#0e82e0] hover:underline cursor-pointer"
              >
                {language === 'om' ? 'Mirkaneessi' : 'Open Ledger'}
              </button>
            </div>
            {pendingVerificationPayments.length === 0 ? (
              <div className="h-44 flex flex-col items-center justify-center text-center border border-dashed border-[#d2e6fa] rounded-lg bg-[#f4f9fe] px-4">
                <CreditCard className="w-6 h-6 text-slate-400 mb-2" />
                <p className="text-xs text-slate-500">
                  All remote Telebirr / CBE Birr transfers are verified.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
                {pendingVerificationPayments.slice(0, 5).map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#1d3449] truncate">{p.studentName || p.studentId}</div>
                      <div className="text-slate-500 truncate">
                        {p.paymentMethod || 'Mobile'} · {p.referenceNo || 'No ref'}
                      </div>
                    </div>
                    <div className="font-bold text-amber-700 tabular-nums shrink-0">
                      {Number(p.amount).toLocaleString()} ETB
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Students by Class: Admin & Teacher ONLY */}
        {(isAdminView || effectiveRole === 'teacher') && (
          <div className="bg-white border border-[#d2e6fa] rounded-xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#0e82e0]" />
                <h3 className="text-sm font-bold text-[#17365d] font-heading">
                  {language === 'om' ? 'Barattoota Kutaawwaniin (KG-1 – 8)' : 'Students by class'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('classes')}
                className="text-xs font-semibold text-[#0e82e0] hover:underline cursor-pointer"
              >
                {language === 'om' ? 'Kutaawwan ilaali' : 'Manage Classes'}
              </button>
            </div>

            {studentsByClassData.length === 0 ? (
              <div className="h-44 flex flex-col items-center justify-center text-center border border-dashed border-[#d2e6fa] rounded-lg bg-[#f4f9fe] px-4">
                <BookOpen className="w-6 h-6 text-slate-400 mb-2" />
                <p className="text-xs text-slate-500">
                  {language === 'om'
                    ? 'Kutaawwan KG-1 hanga Kutaa 8 yommuu dabalaman baay’inni barattootaa asitti mul’ata.'
                    : 'KG-1 through Grade 8 student counts appear once classes and students are loaded.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {studentsByClassData.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => onNavigate('students')}
                    className="flex items-center justify-between rounded-lg border border-[#d2e6fa] bg-[#f4f9fe] px-3 py-2 text-left hover:border-[#0e82e0]/60 hover:bg-[#edf5fd]/60 transition-colors cursor-pointer"
                    title={row.fullName}
                  >
                    <span className="text-xs font-medium text-slate-800 truncate">
                      {row.name}
                    </span>
                    <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#17365d] ring-1 ring-slate-200 tabular-nums shrink-0">
                      {row.count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Teacher Academic Submissions Card (Teacher Portal only) */}
        {effectiveRole === 'teacher' && (
          <div className="bg-white border border-[#d2e6fa] rounded-xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-[#0e82e0]" />
                <h3 className="text-sm font-bold text-[#17365d] font-heading">
                  {language === 'om' ? 'Gabaasa Adimiiniif Ergame' : 'My Reports to Admin'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('submit_report')}
                className="text-xs font-semibold text-[#0e82e0] hover:underline cursor-pointer"
              >
                {language === 'om' ? 'Gabaasa Haaraa Ergi' : 'Send Report'}
              </button>
            </div>
            {teacherSubmissions.length === 0 ? (
              <div className="h-44 flex flex-col items-center justify-center text-center border border-dashed border-[#d2e6fa] rounded-lg bg-[#f4f9fe] px-4">
                <Send className="w-6 h-6 text-slate-400 mb-2" />
                <p className="text-xs text-slate-500">
                  Submit class roster counts or exam mark summaries to Admin anytime.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
                {teacherSubmissions.slice(0, 5).map((sub) => (
                  <div key={sub.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#1d3449] truncate">
                        {sub.className || sub.classId} · {sub.submissionType}
                      </div>
                      <div className="text-slate-500 truncate">
                        {sub.examName || `${sub.studentCount} students`}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#edf5fd] text-[#0e82e0] font-semibold capitalize shrink-0">
                      {sub.status.replace('_', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Student & Parent Personal Attendance + Exam Marks Cards */}
        {(effectiveRole === 'student' || effectiveRole === 'parent') && (
          <>
            <div className="bg-white border border-[#d2e6fa] rounded-xl p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-[#0e82e0]" />
                  <h3 className="text-sm font-bold text-[#17365d] font-heading">
                    {language === 'om' ? 'Hordoffii Barataa' : 'My Attendance Summary'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('student_attendance')}
                  className="text-xs font-semibold text-[#0e82e0] hover:underline cursor-pointer"
                >
                  {language === 'om' ? 'Guutuu ilaali' : 'View Attendance'}
                </button>
              </div>
              {personalAttendanceSummary.totalDays === 0 ? (
                <div className="h-36 flex flex-col items-center justify-center text-center border border-dashed border-[#d2e6fa] rounded-lg bg-[#f4f9fe] px-4">
                  <ClipboardCheck className="w-6 h-6 text-slate-400 mb-2" />
                  <p className="text-xs text-slate-500">
                    Attendance records for your linked class will appear here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-3 text-center py-3">
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100">
                    <div className="text-xl font-bold text-emerald-700 tabular-nums">
                      {personalAttendanceSummary.presentDays}
                    </div>
                    <div className="text-[11px] text-emerald-800 mt-0.5">Present Days</div>
                  </div>
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-100">
                    <div className="text-xl font-bold text-rose-700 tabular-nums">
                      {personalAttendanceSummary.absentDays}
                    </div>
                    <div className="text-[11px] text-rose-800 mt-0.5">Absent Days</div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#edf5fd] border border-[#d2e6fa]">
                    <div className="text-xl font-bold text-[#17365d] tabular-nums">
                      {personalAttendanceSummary.rate}%
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">Attendance Rate</div>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white border border-[#d2e6fa] rounded-xl p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#0e82e0]" />
                  <h3 className="text-sm font-bold text-[#17365d] font-heading">
                    {language === 'om' ? 'Qabxii Qormaata Dhiyoo' : 'Recent Exam Results'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('marks')}
                  className="text-xs font-semibold text-[#0e82e0] hover:underline cursor-pointer"
                >
                  {language === 'om' ? 'Qabxii Hunda' : 'Open Report Card'}
                </button>
              </div>
              {marks.length === 0 ? (
                <div className="h-36 flex flex-col items-center justify-center text-center border border-dashed border-[#d2e6fa] rounded-lg bg-[#f4f9fe] px-4">
                  <Award className="w-6 h-6 text-slate-400 mb-2" />
                  <p className="text-xs text-slate-500">
                    Published exam scores and grades will appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-44 overflow-y-auto">
                  {marks.slice(0, 5).map((m) => (
                    <div key={m.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#1d3449] truncate">
                          {m.studentName || 'Student'}
                        </div>
                        <div className="text-slate-500 truncate">{m.remarks || 'Exam result'}</div>
                      </div>
                      <div className="font-bold text-[#0e82e0] tabular-nums shrink-0">
                        {m.score}/{m.maxScore} ({m.grade || '—'})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Main Split: Interactive School Calendar + Notices & Upcoming Exams */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 bg-white border border-[#d2e6fa] rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-[#0e82e0]" />
                <div>
                  <h3 className="text-base font-semibold text-[#1d3449] font-heading">
                    {copy.calendarEvents}
                  </h3>
                  <div className="text-[11px] font-medium text-[#0e82e0] tabular-nums">
                    {formatEthiopianDate(new Date(), language, true)} · {getEthiopianClock(new Date(), language).ethTimeLabel}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {(
                  [
                    { id: 'all', dot: 'bg-slate-400', en: 'All', om: 'Hunda' },
                    { id: 'event', dot: 'bg-[#0e82e0]', en: 'Events', om: 'Qophiiwwan' },
                    { id: 'exam', dot: 'bg-rose-600', en: 'Exams', om: 'Qormaatawwan' },
                    { id: 'leave', dot: 'bg-amber-600', en: 'Holidays', om: 'Ayyaanota' },
                  ] as const
                ).map((item) => {
                  const active = calendarFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCalendarFilter(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#0e82e0] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {item.id !== 'all' && (
                        <span
                          className={`w-2 h-2 rounded-xs inline-block ${
                            active ? 'bg-white' : item.dot
                          }`}
                        />
                      )}
                      {language === 'om' ? item.om : item.en}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setCurrentMonth(new Date(monthMeta.year, monthMeta.month - 1, 1))
                }
                className="p-1.5 border border-[#d2e6fa] rounded-lg text-slate-600 hover:bg-[#f5f9fe]"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="min-w-[160px] text-center">
                <div className="text-sm font-semibold text-[#1d3449]">{monthMeta.monthLabel}</div>
                <div className="text-[10px] font-medium text-[#0e82e0]">
                  {(() => {
                    const mid = toEthiopianDate(new Date(monthMeta.year, monthMeta.month, 15));
                    return `${mid.monthNameOm} ${mid.year} ALH`;
                  })()}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setCurrentMonth(new Date(monthMeta.year, monthMeta.month + 1, 1))
                }
                className="p-1.5 border border-[#d2e6fa] rounded-lg text-slate-600 hover:bg-[#f5f9fe]"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500 pb-2 border-b border-slate-100">
            {(language === 'om'
              ? ['Dil', 'Wix', 'Kib', 'Rob', 'Kam', 'Jim', 'San']
              : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
            ).map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 pt-2">
            {monthMeta.cells.map((day, idx) => {
              if (!day) {
                return <div key={`empty-${idx}`} className="h-20 rounded-lg bg-[#f5f9fe]/60" />;
              }
              const mm = String(monthMeta.month + 1).padStart(2, '0');
              const dd = String(day).padStart(2, '0');
              const dateKey = `${monthMeta.year}-${mm}-${dd}`;
              const ethCell = toEthiopianDate(dateKey);
              const dayItems = (calendarItemsByDate.get(dateKey) || []).filter((item) =>
                calendarFilter === 'all' ? true : item.kind === calendarFilter
              );
              const todayKey = new Date().toISOString().slice(0, 10);
              const isToday = dateKey === todayKey;

              return (
                <div
                  key={dateKey}
                  className={`h-20 p-1.5 rounded-lg border text-left flex flex-col ${
                    isToday ? 'border-[#0e82e0] bg-[#edf5fd]/50' : 'border-slate-100 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs font-medium tabular-nums ${
                        isToday ? 'text-[#0e82e0] font-bold' : 'text-slate-600'
                      }`}
                    >
                      {day}
                    </span>
                    <span className="text-[9px] text-[#0e82e0]/80 tabular-nums truncate">
                      {isToday
                        ? language === 'om'
                          ? 'Har’a'
                          : 'Today'
                        : `${ethCell.monthNameOm.slice(0, 3)} ${ethCell.day}`}
                    </span>
                  </div>
                  <div className="mt-1 space-y-0.5 overflow-y-auto">
                    {dayItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedItem(item)}
                        className={`w-full text-left text-[10px] leading-tight font-medium px-1.5 py-0.5 rounded text-white truncate ${
                          item.kind === 'exam'
                            ? 'bg-rose-600 hover:bg-rose-700'
                            : item.kind === 'leave'
                              ? 'bg-amber-600 hover:bg-amber-700'
                              : 'bg-[#0e82e0] hover:bg-[#0b6fc2]'
                        }`}
                        title={item.title}
                      >
                        {item.title}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="space-y-6">
          <div className="bg-white border border-[#d2e6fa] rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#0e82e0]" />
                <h3 className="text-base font-semibold text-[#1d3449] font-heading">
                  {copy.recentNotices}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('notify')}
                className="text-xs font-medium text-[#0e82e0] hover:underline cursor-pointer"
              >
                {language === 'om' ? 'Hunda Ilaali' : 'View all'}
              </button>
            </div>

            {notifications.length === 0 ? (
              <p className="text-sm text-slate-500">{copy.noDataYet}</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {notifications.slice(0, 4).map((n) => (
                  <div key={n.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="text-sm font-semibold text-[#1d3449]">{n.subject}</div>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                      {n.message}
                    </p>
                    <div className="text-[11px] text-slate-400 mt-1.5">
                      {n.senderName || (language === 'om' ? 'Bulchiinsa' : 'Administration')} ·{' '}
                      {language === 'om' ? 'Kan ilaalu' : 'Audience'}: {n.receiverType}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#d2e6fa] rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#1d3449] font-heading">
                {copy.upcomingExams}
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('exams')}
                className="text-xs font-medium text-[#0e82e0] hover:underline cursor-pointer"
              >
                {language === 'om' ? 'Sagantaa' : 'Schedule'}
              </button>
            </div>

            {exams.length === 0 ? (
              <p className="text-sm text-slate-500">{copy.noDataYet}</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {exams.slice(0, 4).map((ex) => (
                  <div key={ex.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="text-sm font-semibold text-[#1d3449]">{ex.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {ex.className || 'Class'} · {ex.startDate} to {ex.endDate}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Campus Photos & Highlights Strip */}
      {(recentPhotos.length > 0 || isAdminView) && (
        <section className="bg-white border border-[#d2e6fa] rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#0e82e0]" />
              <h3 className="text-base font-semibold text-[#1d3449] font-heading">
                {language === 'om' ? 'Suuraawwan Mana Barumsaa' : 'Campus Photos & Highlights'}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {isAdminView && (
                <button
                  type="button"
                  onClick={() => onNavigate('posts')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#17365d] text-white text-xs font-semibold rounded-lg hover:bg-[#0e82e0] whitespace-nowrap cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {language === 'om' ? 'Suuraa Maxxansi' : 'Post Photo'}
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('posts')}
                className="text-xs font-medium text-[#0e82e0] hover:underline whitespace-nowrap cursor-pointer"
              >
                {language === 'om' ? 'Gaalerii Bani' : 'Open Gallery'}
              </button>
            </div>
          </div>

          {recentPhotos.length === 0 ? (
            <p className="text-sm text-slate-500">
              {language === 'om' ? (
                <>
                  Suuraawwan mana barumsaa ammaaf hin maxxanfamne. Suuraa jalqabaa maxxansuuf{' '}
                  <strong className="font-semibold text-slate-700">Suuraa Maxxansi</strong>{' '}
                  fayyadamaa.
                </>
              ) : (
                'No campus photos posted yet. Use Post Photo in Community Posts to share school highlights.'
              )}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {recentPhotos.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setLightboxPhoto(photo)}
                  className="text-left border border-[#d2e6fa] rounded-xl overflow-hidden hover:border-[#0e82e0]/60 transition-colors bg-[#f5f9fe]"
                >
                  <img
                    src={photo.imageDataUrl}
                    alt={photo.title}
                    className="w-full h-36 object-cover"
                  />
                  <div className="p-3 bg-white">
                    <div className="text-xs font-semibold text-[#0e82e0]">{photo.category}</div>
                    <div className="text-sm font-bold text-[#1d3449] truncate mt-0.5">{photo.title}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {lightboxPhoto && isSafeImageDataUrl(lightboxPhoto.imageDataUrl) && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxPhoto.imageDataUrl}
              alt={lightboxPhoto.title}
              className="w-full max-h-[70vh] object-contain bg-slate-900"
            />
            <div className="p-4 flex items-start justify-between gap-4">
              <div>
                <h4 className="font-bold text-[#1d3449] font-heading">{lightboxPhoto.title}</h4>
                <p className="text-xs text-slate-600 mt-1">{lightboxPhoto.content}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Calendar Item Details Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#d2e6fa] rounded-2xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-start justify-between gap-4 mb-3">
              <div>
                <div className="text-xs font-medium text-[#0e82e0] tabular-nums capitalize">
                  {selectedItem.kind} · {selectedItem.dateLabel}
                </div>
                <h4 className="text-lg font-bold text-[#1d3449] font-heading mt-1">
                  {selectedItem.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed mb-5">
              {selectedItem.description}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = selectedItem.targetSection;
                  setSelectedItem(null);
                  onNavigate(target);
                }}
                className="px-4 py-2 text-sm font-medium text-[#0e82e0] bg-[#edf5fd] rounded-lg hover:bg-[#d8ebfc] cursor-pointer"
              >
                {language === 'om' ? 'Kutaa Bani' : 'Open Module'}
              </button>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-[#d2e6fa] rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                {language === 'om' ? 'Cufi' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
