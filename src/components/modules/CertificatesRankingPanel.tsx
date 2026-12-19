import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  MessageSquare,
  Printer,
  Search,
  Trophy,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { formatEthiopianDate } from '../../lib/ethiopianCalendar';
import { downloadExcelWorkbook } from '../../lib/excelTemplates';
import { ReportCardModal } from './ReportCardModal';
import {
  LOGO_ASSET_PATH,
  parseGradingScale,
  sortClassesByGrade,
  type GradeBand,
} from '../../types/school';

interface SubjectScoreItem {
  subjectId: string;
  subjectName: string;
  score: number;
  maxScore: number;
  pct: number;
  grade: string;
}

interface RankedStudentRow {
  studentId: string;
  rollNo: string;
  fullName: string;
  classId: string;
  className: string;
  parentName: string;
  parentPhone: string;
  subjects: SubjectScoreItem[];
  subjectCount: number;
  totalScore: number;
  totalMax: number;
  averagePct: number;
  letterGrade: string;
  rank: number;
}

function getLetterGrade(pct: number, bands: GradeBand[]): string {
  const sorted = [...bands].sort((a, b) => b.minPercent - a.minPercent);
  for (const band of sorted) {
    if (pct >= band.minPercent) return band.grade;
  }
  return 'F';
}

function formatOrdinal(rank: number, lang: 'en' | 'om'): string {
  if (lang === 'om') return `${rank}ffaa`;
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
  switch (rank % 10) {
    case 1:
      return `${rank}st`;
    case 2:
      return `${rank}nd`;
    case 3:
      return `${rank}rd`;
    default:
      return `${rank}th`;
  }
}

const CERT_PRESETS = [
  {
    id: 'excellence',
    titleOm: 'Sertifikettii Gahumsa Barnootaa',
    titleEn: 'Certificate of Academic Excellence',
    citationOm:
      'Barnoota isaa/ishee irratti cichoomina, naamusa gaarii fi bu’aa olaanaa galmeessisuudhaan fakkeenya gaarii waan ta’eef/taateef sertifikettiin kun badhaasameera.',
    citationEn:
      'In recognition of outstanding academic performance, exemplary discipline, and dedication to learning at Gefersa Academy.',
  },
  {
    id: 'rank',
    titleOm: 'Badhaasa Sadarkaa Olaanaa',
    titleEn: 'Certificate of Top Class Ranking',
    citationOm:
      'Qormaata bara barnootaa kanaa irratti kutaa isaa/ishee keessatti sadarkaa olaanaa qabachuun milkaa’ina guddaa waan galmeessiseef/galmeessifteef.',
    citationEn:
      'Awarded for achieving top academic ranking in the class examinations through consistent effort and excellence.',
  },
  {
    id: 'merit',
    titleOm: 'Sertifikettii Galateeffannaa fi Naamusaa',
    titleEn: 'Certificate of Merit & Good Conduct',
    citationOm:
      'Amala gaarii, kabaja barsiisotaa fi hiriyootaa, akkasumas hirmaannaa barnootaa cimaa agarsiisuusaatiin/isheetiin.',
    citationEn:
      'Presented for exemplary character, respect, leadership, and active participation within the school community.',
  },
  {
    id: 'completion',
    titleOm: 'Sertifikettii Xumura Kutaa',
    titleEn: 'Certificate of Grade Completion',
    citationOm:
      'Sagantaa barnootaa kutaa kanaa bara barnootaa kana keessatti milkaa’inaan xumuruun gara kutaa itti aanuutti darbuusaatiin/isheetiin.',
    citationEn:
      'This certifies the successful completion of all academic requirements for this grade level and promotion to the next class.',
  },
] as const;

export function CertificatesRankingPanel() {
  const { language, settings, userProfile } = useAuth();
  const { students, classes, subjects, exams, marks, teacherSubmissions } = useSchoolData();

  const sortedClasses = useMemo(() => sortClassesByGrade(classes), [classes]);
  const gradeScale = useMemo(
    () => parseGradingScale(settings?.gradingScaleJson),
    [settings?.gradingScaleJson]
  );

  const [classFilter, setClassFilter] = useState<string>('all');
  const [examFilter, setExamFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [breakdownStudent, setBreakdownStudent] = useState<RankedStudentRow | null>(null);
  const [reportCardRow, setReportCardRow] = useState<RankedStudentRow | null>(null);

  // Certificate studio modal state
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [certPresetId, setCertPresetId] = useState<string>('excellence');
  const [certData, setCertData] = useState({
    studentName: '',
    rollNo: '',
    className: '',
    totalText: '',
    averageText: '',
    rankText: '',
    gradeLetter: '',
    customTitleOm: CERT_PRESETS[0].titleOm as string,
    customTitleEn: CERT_PRESETS[0].titleEn as string,
    citationOm: CERT_PRESETS[0].citationOm as string,
    citationEn: CERT_PRESETS[0].citationEn as string,
    directorName: userProfile?.displayName || 'School Director',
    teacherName: '',
    showMetrics: true,
    subjects: [] as SubjectScoreItem[],
  });

  const pendingMarkSubmissionsCount = useMemo(
    () =>
      teacherSubmissions.filter(
        (s) => s.assessmentType !== 'Student Admission' && s.status === 'submitted'
      ).length,
    [teacherSubmissions]
  );

  const availableExams = useMemo(() => {
    if (classFilter === 'all') return exams;
    return exams.filter((e) => e.classId === classFilter);
  }, [exams, classFilter]);

  const rankedRows = useMemo<RankedStudentRow[]>(() => {
    const classMap = new Map(classes.map((c) => [c.id, c.name]));
    const subjectMap = new Map(subjects.map((s) => [s.id, s.name]));
    const studentMap = new Map(students.map((s) => [s.id, s]));

    // Filter marks by selected class and exam
    const relevantMarks = marks.filter((m) => {
      if (classFilter !== 'all' && m.classId !== classFilter) return false;
      if (examFilter !== 'all' && m.examId !== examFilter) return false;
      const numeric = Number(m.score);
      return Number.isFinite(numeric);
    });

    // Aggregate marks per student
    const byStudent = new Map<
      string,
      {
        studentId: string;
        classId: string;
        fallbackName: string;
        fallbackRoll: string;
        subjectTotals: Map<string, { score: number; maxScore: number }>;
      }
    >();

    for (const m of relevantMarks) {
      const score = Number(m.score);
      const maxScore = Number(m.maxScore) > 0 ? Number(m.maxScore) : 100;
      const entry = byStudent.get(m.studentId) || {
        studentId: m.studentId,
        classId: m.classId,
        fallbackName: m.studentName || m.studentId,
        fallbackRoll: m.rollNo || m.studentId,
        subjectTotals: new Map<string, { score: number; maxScore: number }>(),
      };
      const prevSubj = entry.subjectTotals.get(m.subjectId) || { score: 0, maxScore: 0 };
      entry.subjectTotals.set(m.subjectId, {
        score: prevSubj.score + score,
        maxScore: prevSubj.maxScore + maxScore,
      });
      byStudent.set(m.studentId, entry);
    }

    // Group by classId for fair ranking within each grade
    const builtRows: RankedStudentRow[] = [];
    for (const agg of byStudent.values()) {
      const st = studentMap.get(agg.studentId);
      const subjItems: SubjectScoreItem[] = [];
      let totalScore = 0;
      let totalMax = 0;
      for (const [subjectId, totals] of agg.subjectTotals.entries()) {
        const pct = totals.maxScore > 0 ? Math.round((totals.score / totals.maxScore) * 1000) / 10 : 0;
        totalScore += totals.score;
        totalMax += totals.maxScore;
        subjItems.push({
          subjectId,
          subjectName: subjectMap.get(subjectId) || subjectId,
          score: Math.round(totals.score * 10) / 10,
          maxScore: totals.maxScore,
          pct,
          grade: getLetterGrade(pct, gradeScale),
        });
      }
      subjItems.sort((a, b) => a.subjectName.localeCompare(b.subjectName));
      const averagePct = totalMax > 0 ? Math.round((totalScore / totalMax) * 1000) / 10 : 0;
      builtRows.push({
        studentId: agg.studentId,
        rollNo: st?.rollNo || agg.fallbackRoll,
        fullName: st?.fullName || agg.fallbackName,
        classId: st?.classId || agg.classId,
        className: st?.className || classMap.get(agg.classId) || agg.classId,
        parentName: st?.parentName || '',
        parentPhone: (st?.parentPhone || st?.phone || '').trim(),
        subjects: subjItems,
        subjectCount: subjItems.length,
        totalScore: Math.round(totalScore * 10) / 10,
        totalMax,
        averagePct,
        letterGrade: getLetterGrade(averagePct, gradeScale),
        rank: 0,
      });
    }

    // Assign standard competition ranking (1, 1, 3...) within each class when viewing All, or across the selected class
    const groups = new Map<string, RankedStudentRow[]>();
    for (const row of builtRows) {
      const key = classFilter === 'all' ? row.classId : 'selected';
      const list = groups.get(key) || [];
      list.push(row);
      groups.set(key, list);
    }

    const ranked: RankedStudentRow[] = [];
    for (const list of groups.values()) {
      list.sort((a, b) => {
        if (b.averagePct !== a.averagePct) return b.averagePct - a.averagePct;
        if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
        return a.fullName.localeCompare(b.fullName);
      });
      let prevAvg: number | null = null;
      let prevTotal: number | null = null;
      let currentRank = 0;
      list.forEach((row, index) => {
        if (prevAvg === row.averagePct && prevTotal === row.totalScore) {
          row.rank = currentRank;
        } else {
          currentRank = index + 1;
          row.rank = currentRank;
          prevAvg = row.averagePct;
          prevTotal = row.totalScore;
        }
        ranked.push(row);
      });
    }

    ranked.sort((a, b) => {
      if (classFilter === 'all' && a.className !== b.className) {
        return a.className.localeCompare(b.className);
      }
      if (a.rank !== b.rank) return a.rank - b.rank;
      return a.fullName.localeCompare(b.fullName);
    });

    return ranked;
  }, [marks, students, classes, subjects, classFilter, examFilter, gradeScale]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rankedRows;
    return rankedRows.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        r.rollNo.toLowerCase().includes(q) ||
        r.className.toLowerCase().includes(q) ||
        r.parentName.toLowerCase().includes(q)
    );
  }, [rankedRows, searchQuery]);

  const summaryStats = useMemo(() => {
    if (filteredRows.length === 0) {
      return { count: 0, classAvg: 0, topRow: null as RankedStudentRow | null };
    }
    const avgSum = filteredRows.reduce((acc, r) => acc + r.averagePct, 0);
    const topRow = [...filteredRows].sort((a, b) => b.averagePct - a.averagePct)[0];
    return {
      count: filteredRows.length,
      classAvg: Math.round((avgSum / filteredRows.length) * 10) / 10,
      topRow,
    };
  }, [filteredRows]);

  const buildParentResultSms = (row: RankedStudentRow) => {
    const school = settings?.schoolName || 'Gefersa Academy';
    const ord = formatOrdinal(row.rank, language);
    if (language === 'om') {
      return `Baga gammaddan! Bu’aan qabxii barataa ${row.fullName} (${row.className}): Ida’ama ${row.totalScore}/${row.totalMax}, Aveerejjii ${row.averagePct}%, Sadarkaa ${ord} (${row.letterGrade}). — ${school}`;
    }
    return `Result Notice (${school}): ${row.fullName} (${row.className}) — Total: ${row.totalScore}/${row.totalMax}, Average: ${row.averagePct}%, Rank: ${ord} (${row.letterGrade}).`;
  };

  const handleCopySms = async (row: RankedStudentRow) => {
    const text = buildParentResultSms(row);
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
    setCopiedId(row.studentId);
    window.setTimeout(() => setCopiedId((prev) => (prev === row.studentId ? null : prev)), 2000);
  };

  const openCertificateForRow = (row: RankedStudentRow) => {
    const preset = row.rank <= 3 ? CERT_PRESETS[1] : CERT_PRESETS[0];
    setCertPresetId(preset.id);
    setCertData({
      studentName: row.fullName,
      rollNo: row.rollNo,
      className: row.className,
      totalText: `${row.totalScore} / ${row.totalMax}`,
      averageText: `${row.averagePct}%`,
      rankText: formatOrdinal(row.rank, language),
      gradeLetter: row.letterGrade,
      customTitleOm: preset.titleOm,
      customTitleEn: preset.titleEn,
      citationOm: preset.citationOm,
      citationEn: preset.citationEn,
      directorName: userProfile?.displayName || 'School Director',
      teacherName: classes.find((c) => c.id === row.classId)?.teacherName || '',
      showMetrics: true,
      subjects: row.subjects,
    });
    setCertModalOpen(true);
  };

  const openBlankCertificate = () => {
    const firstClass = sortedClasses.find((c) => c.id === classFilter) || sortedClasses[0];
    const preset = CERT_PRESETS[0];
    setCertPresetId(preset.id);
    setCertData({
      studentName: '',
      rollNo: '',
      className: firstClass?.name || 'KG-1',
      totalText: '',
      averageText: '',
      rankText: '1ffaa',
      gradeLetter: 'A',
      customTitleOm: preset.titleOm,
      customTitleEn: preset.titleEn,
      citationOm: preset.citationOm,
      citationEn: preset.citationEn,
      directorName: userProfile?.displayName || 'School Director',
      teacherName: firstClass?.teacherName || '',
      showMetrics: true,
      subjects: [],
    });
    setCertModalOpen(true);
  };

  const applyCertPreset = (presetId: string) => {
    const preset = CERT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setCertPresetId(presetId);
    setCertData((prev) => ({
      ...prev,
      customTitleOm: preset.titleOm,
      customTitleEn: preset.titleEn,
      citationOm: preset.citationOm,
      citationEn: preset.citationEn,
    }));
  };

  const exportRankedExcel = () => {
    if (filteredRows.length === 0) return;
    const clsLabel =
      classFilter === 'all'
        ? 'All Grades'
        : classes.find((c) => c.id === classFilter)?.name || classFilter;
    downloadExcelWorkbook({
      filename: 'Gefersa_Student_Ranking_Summary.xls',
      sheetName: 'Student Ranking',
      title: `${settings?.schoolName || 'Gefersa Academy'} — Student Ranking, Total & Average`,
      subtitle: `${clsLabel} · ${formatEthiopianDate(new Date(), language, true)}`,
      headers: [
        'Rank (Sadarkaa)',
        'Adm No',
        'Student Full Name',
        'Grade / Class',
        'Subjects',
        'Total Score (Ida’ama)',
        'Max Total',
        'Average (%)',
        'Letter Grade',
        'Parent Name',
        'Parent Phone',
      ],
      rows: filteredRows.map((r) => [
        formatOrdinal(r.rank, language),
        r.rollNo,
        r.fullName,
        r.className,
        r.subjectCount,
        r.totalScore,
        r.totalMax,
        `${r.averagePct}%`,
        r.letterGrade,
        r.parentName || '—',
        r.parentPhone || '—',
      ]),
    });
  };

  const issueDateEth = formatEthiopianDate(new Date(), language, true);
  const academicYear = settings?.academicYear || '2026–27';
  const schoolName = settings?.schoolName || 'Gefersa Academy Primary School';

  return (
    <div className="space-y-4">
      {/* Top KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 no-print">
        <div className="bg-white border border-[#dce4e0] rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {language === 'om' ? 'Barattoota Madaalaman' : 'Ranked Students'}
          </div>
          <div className="text-xl sm:text-2xl font-bold text-[#0b3936] mt-1 tabular-nums">
            {summaryStats.count}
          </div>
        </div>
        <div className="bg-white border border-[#dce4e0] rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {language === 'om' ? 'Aveerejjii Waliigalaa' : 'Class Average'}
          </div>
          <div className="text-xl sm:text-2xl font-bold text-[#0d7c66] mt-1 tabular-nums">
            {summaryStats.classAvg}%
          </div>
        </div>
        <div className="bg-white border border-[#dce4e0] rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {language === 'om' ? 'Sadarkaa 1ffaa' : 'Top Ranked'}
          </div>
          <div className="text-sm sm:text-base font-bold text-[#0f2422] mt-1 truncate">
            {summaryStats.topRow ? summaryStats.topRow.fullName : '—'}
          </div>
          {summaryStats.topRow && (
            <div className="text-[11px] text-amber-700 font-semibold tabular-nums">
              {summaryStats.topRow.averagePct}% · {summaryStats.topRow.className}
            </div>
          )}
        </div>
        <div className="bg-white border border-[#dce4e0] rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {language === 'om' ? 'Qabxii Eegu' : 'Pending Marks Reports'}
          </div>
          <div className="text-xl sm:text-2xl font-bold text-amber-700 mt-1 tabular-nums">
            {pendingMarkSubmissionsCount}
          </div>
        </div>
      </div>

      {/* Filters & Actions */}
      <div className="bg-white border border-[#dce4e0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[160px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={language === 'om' ? 'Barbaadi...' : 'Search student or adm no...'}
              className="w-full pl-9 pr-3 py-2 text-xs border border-[#dce4e0] rounded-lg bg-[#f8fbf9] focus:bg-white focus:outline-none focus:border-[#0d7c66]"
            />
          </div>
          <select
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setExamFilter('all');
            }}
            className="px-3 py-2 text-xs border border-[#dce4e0] rounded-lg bg-white"
          >
            <option value="all">
              {language === 'om' ? 'Kutaa Hunda (KG-1 – 8)' : 'All Grades (KG-1 – 8)'}
            </option>
            {sortedClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-[#dce4e0] rounded-lg bg-white"
          >
            <option value="all">
              {language === 'om' ? 'Qormaata Hunda (Waliigala)' : 'All Exams (Cumulative)'}
            </option>
            {availableExams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={exportRankedExcel}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#dce4e0] text-[#0b3936] text-xs font-semibold rounded-lg hover:bg-[#f4f9f6] disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#0d7c66]" />
            {language === 'om' ? 'Excel Buufadhu' : 'Export Excel'}
          </button>
          <button
            type="button"
            onClick={openBlankCertificate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0b3936] text-white text-xs font-semibold rounded-lg hover:bg-[#0d7c66] whitespace-nowrap cursor-pointer"
          >
            <Award className="w-3.5 h-3.5 text-amber-300" />
            {language === 'om' ? 'Sertifikettii Qopheessi' : 'New Certificate'}
          </button>
        </div>
      </div>

      {/* Ranking Table */}
      <div className="bg-white border border-[#dce4e0] rounded-xl overflow-hidden print-reset">
        <div className="px-4 py-3 border-b border-[#e2e8e5] bg-[#f8fbf9] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0b3936]">
            <Trophy className="w-4 h-4 text-amber-600" />
            <span>
              {language === 'om'
                ? 'Sadarkaa Barattootaa, Ida’ama fi Aveerejjii'
                : 'Student Ranking, Total Score & Average'}
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            {language === 'om'
              ? 'Qabxiiwwan barattootaa galmaa’an irraa ofumaan shallagama.'
              : 'Computed automatically from recorded exam marks.'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#e2e8e5] bg-[#f6f8f7] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">{language === 'om' ? 'Sadarkaa' : 'Rank'}</th>
                <th className="py-3 px-4">{language === 'om' ? 'Barataa' : 'Student'}</th>
                <th className="py-3 px-4">{language === 'om' ? 'Kutaa' : 'Grade'}</th>
                <th className="py-3 px-4 text-center">
                  {language === 'om' ? 'Gosa Barnootaa' : 'Subjects'}
                </th>
                <th className="py-3 px-4 text-right">
                  {language === 'om' ? 'Ida’ama' : 'Total'}
                </th>
                <th className="py-3 px-4 text-right">
                  {language === 'om' ? 'Aveerejjii' : 'Average'}
                </th>
                <th className="py-3 px-4 text-center">{language === 'om' ? 'Qabxii' : 'Grade'}</th>
                <th className="py-3 px-4 text-right no-print">
                  {language === 'om' ? 'Gocha' : 'Actions'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 px-4 text-center text-slate-500 space-y-2">
                    <div className="font-medium text-slate-700">
                      {language === 'om'
                        ? 'Qabxiin barattootaa madaallii sadarkaaf galmaa’e ammaaf hin jiru.'
                        : 'No student exam marks available to rank yet.'}
                    </div>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      {language === 'om'
                        ? 'Barsiisaan ykn Adimiiniin qabxii yeroo galmeessu, Ida’amni, Aveerejjiin fi Sadarkaan ofumaan asitti bahu. Ammas "Sertifikettii Qopheessi" cuqaasuun sertifikettii maxxansuu dandeessu.'
                        : 'Once teachers or Admin record exam marks, Total, Average, and Rank calculate automatically here. You can still issue custom certificates via New Certificate.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const smsHref = row.parentPhone
                    ? `sms:${encodeURIComponent(row.parentPhone)}?body=${encodeURIComponent(buildParentResultSms(row))}`
                    : '';
                  return (
                    <tr key={`${row.studentId}-${row.classId}`} className="hover:bg-[#f6f8f7]/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                            row.rank === 1
                              ? 'bg-amber-100 text-amber-900'
                              : row.rank === 2
                                ? 'bg-slate-200 text-slate-800'
                                : row.rank === 3
                                  ? 'bg-orange-100 text-orange-800'
                                  : 'bg-[#f4f9f6] text-[#0b3936]'
                          }`}
                        >
                          {row.rank <= 3 && <Trophy className="w-3 h-3" />}
                          {formatOrdinal(row.rank, language)}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0f2422]">{row.fullName}</div>
                        <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {row.rollNo}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#0b3936] whitespace-nowrap">
                        {row.className}
                      </td>
                      <td className="py-3 px-4 text-center tabular-nums text-slate-600">
                        {row.subjectCount}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-[#0f2422] tabular-nums whitespace-nowrap">
                        {row.totalScore} / {row.totalMax}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-[#0d7c66] tabular-nums whitespace-nowrap">
                        {row.averagePct}%
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="inline-block rounded px-2 py-0.5 text-xs font-bold bg-[#e8f5f1] text-[#0b5546]">
                          {row.letterGrade}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right no-print whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setBreakdownStudent(row)}
                            className="p-1.5 text-slate-500 hover:text-[#0b3936] hover:bg-[#e8f5f1] rounded-md cursor-pointer"
                            title={language === 'om' ? 'Qabxii gosa barnootaan' : 'Subject breakdown'}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {smsHref && (
                            <a
                              href={smsHref}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[#dce4e0] bg-white text-[#0b3936] rounded-md hover:bg-[#e8f5f1]"
                              title={language === 'om' ? 'Bu’aa kana SMS dhaan maatiif ergi' : 'Send result via SMS'}
                            >
                              <MessageSquare className="w-3 h-3 text-[#0d7c66]" />
                              <span>SMS</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopySms(row)}
                            className="p-1.5 text-slate-500 hover:text-[#0b3936] hover:bg-slate-100 rounded-md cursor-pointer"
                            title={language === 'om' ? 'Ergaa SMS koppii godhi' : 'Copy result SMS'}
                          >
                            {copiedId === row.studentId ? (
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openCertificateForRow(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0d7c66] text-white text-[11px] font-semibold rounded-md hover:bg-[#0a6351] cursor-pointer"
                          >
                            <Award className="w-3 h-3" />
                            {language === 'om' ? 'Sertifikettii' : 'Certificate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setReportCardRow(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0b3936] text-white text-[11px] font-semibold rounded-md hover:bg-[#0d7c66] cursor-pointer"
                            title={language === 'om' ? 'Kardii Gabaasaa (A4 Report Card)' : 'Open Printable A4 Report Card'}
                          >
                            <FileText className="w-3 h-3" />
                            {language === 'om' ? 'Kardii' : 'Report Card'}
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
      </div>

      {/* Subject Breakdown Modal */}
      {breakdownStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#dce4e0] rounded-2xl max-w-lg w-full p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-base font-bold text-[#0b3936] font-heading">
                  {breakdownStudent.fullName}
                </h4>
                <p className="text-xs text-slate-500 tabular-nums">
                  {breakdownStudent.className} · ID: {breakdownStudent.rollNo} ·{' '}
                  {language === 'om' ? 'Sadarkaa' : 'Rank'}:{' '}
                  {formatOrdinal(breakdownStudent.rank, language)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBreakdownStudent(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs">
              {breakdownStudent.subjects.map((sub) => (
                <div key={sub.subjectId} className="py-2.5 flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-800">{sub.subjectName}</span>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="text-slate-600">
                      {sub.score} / {sub.maxScore}
                    </span>
                    <span className="font-semibold text-[#0d7c66]">{sub.pct}%</span>
                    <span className="w-7 text-center font-bold bg-[#e8f5f1] text-[#0b5546] rounded py-0.5">
                      {sub.grade}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-bold text-[#0b3936] tabular-nums">
                {language === 'om' ? 'Ida’ama' : 'Total'}: {breakdownStudent.totalScore}/
                {breakdownStudent.totalMax} · {language === 'om' ? 'Aveerejjii' : 'Average'}:{' '}
                {breakdownStudent.averagePct}%
              </div>
              <button
                type="button"
                onClick={() => {
                  const target = breakdownStudent;
                  setBreakdownStudent(null);
                  openCertificateForRow(target);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0d7c66] text-white font-semibold rounded-lg hover:bg-[#0a6351] cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" />
                {language === 'om' ? 'Sertifikettii Qopheessi' : 'Prepare Certificate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Official Printable A4 Landscape Certificate Studio Modal */}
      {certModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-5xl w-full shadow-2xl my-4 overflow-hidden">
            {/* Modal Controls (hidden when printing) */}
            <div className="px-5 py-3.5 border-b border-[#dce4e0] bg-[#f8fbf9] flex flex-wrap items-center justify-between gap-3 no-print">
              <div>
                <h3 className="text-base font-bold text-[#0b3936] font-heading">
                  {language === 'om'
                    ? 'Sertifikettii Barataa Qopheessi (A4)'
                    : 'Student Certificate Studio (A4 Printable)'}
                </h3>
                <p className="text-xs text-slate-500">
                  {language === 'om'
                    ? 'Odeeffannoo sirreessuun "Maxxansi / Save PDF" cuqaasi.'
                    : 'Customize the certificate details below and click Print / Save PDF.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351] cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  {language === 'om' ? 'Maxxansi / PDF' : 'Print / Save PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => setCertModalOpen(false)}
                  className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Customization Inputs (hidden when printing) */}
            <div className="p-4 border-b border-[#e2e8e5] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs no-print">
              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  {language === 'om' ? 'Gosa Badhaasaa' : 'Certificate Type'}
                </label>
                <select
                  value={certPresetId}
                  onChange={(e) => applyCertPreset(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[#dce4e0] rounded-lg bg-white"
                >
                  {CERT_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {language === 'om' ? p.titleOm : p.titleEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  {language === 'om' ? 'Maqaa Guutuu Barataa' : 'Student Full Name'}
                </label>
                <input
                  type="text"
                  value={certData.studentName}
                  onChange={(e) => setCertData((prev) => ({ ...prev, studentName: e.target.value }))}
                  placeholder="Fkn: Caaltuu Tolosaa"
                  className="w-full px-2.5 py-1.5 border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  {language === 'om' ? 'Kutaa & ID' : 'Grade / Class'}
                </label>
                <input
                  type="text"
                  value={certData.className}
                  onChange={(e) => setCertData((prev) => ({ ...prev, className: e.target.value }))}
                  className="w-full px-2.5 py-1.5 border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  {language === 'om' ? 'Hogganaa Mana Barumsaa' : 'Director Name'}
                </label>
                <input
                  type="text"
                  value={certData.directorName}
                  onChange={(e) => setCertData((prev) => ({ ...prev, directorName: e.target.value }))}
                  className="w-full px-2.5 py-1.5 border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  {language === 'om' ? 'Ida’ama (Total)' : 'Total Score'}
                </label>
                <input
                  type="text"
                  value={certData.totalText}
                  onChange={(e) => setCertData((prev) => ({ ...prev, totalText: e.target.value }))}
                  placeholder="890 / 1000"
                  className="w-full px-2.5 py-1.5 border border-[#dce4e0] rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  {language === 'om' ? 'Aveerejjii (%)' : 'Average (%)'}
                </label>
                <input
                  type="text"
                  value={certData.averageText}
                  onChange={(e) => setCertData((prev) => ({ ...prev, averageText: e.target.value }))}
                  placeholder="89.0%"
                  className="w-full px-2.5 py-1.5 border border-[#dce4e0] rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  {language === 'om' ? 'Sadarkaa (Rank)' : 'Rank'}
                </label>
                <input
                  type="text"
                  value={certData.rankText}
                  onChange={(e) => setCertData((prev) => ({ ...prev, rankText: e.target.value }))}
                  placeholder="1ffaa"
                  className="w-full px-2.5 py-1.5 border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  {language === 'om' ? 'Barsiisaa Kutaa' : 'Homeroom Teacher'}
                </label>
                <input
                  type="text"
                  value={certData.teacherName}
                  onChange={(e) => setCertData((prev) => ({ ...prev, teacherName: e.target.value }))}
                  className="w-full px-2.5 py-1.5 border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block font-medium text-slate-600 mb-1">
                  {language === 'om' ? 'Yaada Sertifikettii (Afaan Oromoo)' : 'Citation Text'}
                </label>
                <textarea
                  rows={2}
                  value={language === 'om' ? certData.citationOm : certData.citationEn}
                  onChange={(e) =>
                    setCertData((prev) =>
                      language === 'om'
                        ? { ...prev, citationOm: e.target.value }
                        : { ...prev, citationEn: e.target.value }
                    )
                  }
                  className="w-full px-2.5 py-1.5 border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div className="flex items-end">
                <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer pb-2">
                  <input
                    type="checkbox"
                    checked={certData.showMetrics}
                    onChange={(e) =>
                      setCertData((prev) => ({ ...prev, showMetrics: e.target.checked }))
                    }
                  />
                  <span>
                    {language === 'om'
                      ? 'Ida’ama & Sadarkaa agarsiisi'
                      : 'Show Total, Average & Rank'}
                  </span>
                </label>
              </div>
            </div>

            {/* Printable A4 Certificate Canvas */}
            <div className="p-4 sm:p-8 bg-slate-100 flex justify-center overflow-x-auto">
              <div
                className="a4-sheet bg-white relative w-full max-w-[920px] p-4 sm:p-6 shadow-md"
                style={{ minHeight: '580px' }}
              >
                <div className="border-[6px] border-[#0b3936] p-2 h-full">
                  <div className="border-2 border-[#d97706] px-6 sm:px-10 py-7 h-full flex flex-col justify-between text-center bg-gradient-to-b from-[#fcfefd] via-white to-[#f7fbf9]">
                    {/* Masthead */}
                    <div className="space-y-2">
                      <div className="flex justify-center">
                        <div className="h-[78px] w-[166px] px-2 py-1 bg-white border border-slate-200 rounded-xl shadow-xs flex items-center justify-center">
                          <img
                            src={LOGO_ASSET_PATH}
                            alt="Gefersa Academy Logo"
                            className="w-full h-full object-contain"
                          />
                        </div>
                      </div>
                      <div className="text-xs font-bold uppercase tracking-[0.22em] text-[#0d7c66]">
                        {schoolName} · Burayu / Oromia
                      </div>
                      <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0b3936] font-heading tracking-tight uppercase">
                        {certData.customTitleOm}
                      </h1>
                      <div className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700">
                        {certData.customTitleEn}
                      </div>
                    </div>

                    {/* Award Body */}
                    <div className="my-5 space-y-3">
                      <div className="text-xs uppercase tracking-[0.18em] text-slate-500 font-medium">
                        {language === 'om'
                          ? 'Sertifikettiin kun kabajaan kan kennamuuf'
                          : 'This certificate is proudly presented to'}
                      </div>
                      <div className="text-3xl sm:text-4xl font-extrabold text-[#0b3936] font-heading border-b-2 border-[#d97706] inline-block px-8 pb-1.5 min-w-[280px]">
                        {certData.studentName || '____________________'}
                      </div>
                      <div className="text-xs sm:text-sm font-semibold text-slate-700 tabular-nums">
                        {language === 'om' ? 'Kutaa' : 'Grade'}: {certData.className || '—'}
                        {certData.rollNo ? ` · ID: ${certData.rollNo}` : ''}
                        {' · '}
                        {language === 'om' ? 'Bara Barnootaa' : 'Academic Year'}: {academicYear}
                      </div>

                      <p className="text-xs sm:text-sm text-slate-600 max-w-2xl mx-auto leading-relaxed pt-1">
                        {language === 'om' ? certData.citationOm : certData.citationEn}
                      </p>

                      {certData.showMetrics && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto pt-3">
                          <div className="border border-[#dce4e0] bg-white rounded-lg p-2.5">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                              {language === 'om' ? 'Ida’ama' : 'Total'}
                            </div>
                            <div className="text-base font-extrabold text-[#0b3936] tabular-nums mt-0.5">
                              {certData.totalText || '—'}
                            </div>
                          </div>
                          <div className="border border-[#dce4e0] bg-white rounded-lg p-2.5">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                              {language === 'om' ? 'Aveerejjii' : 'Average'}
                            </div>
                            <div className="text-base font-extrabold text-[#0d7c66] tabular-nums mt-0.5">
                              {certData.averageText || '—'}
                            </div>
                          </div>
                          <div className="border border-amber-300 bg-amber-50 rounded-lg p-2.5">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-800">
                              {language === 'om' ? 'Sadarkaa' : 'Rank'}
                            </div>
                            <div className="text-base font-extrabold text-amber-900 tabular-nums mt-0.5">
                              {certData.rankText || '—'}
                            </div>
                          </div>
                          <div className="border border-[#dce4e0] bg-white rounded-lg p-2.5">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                              {language === 'om' ? 'Qabxii' : 'Grade'}
                            </div>
                            <div className="text-base font-extrabold text-[#0b3936] mt-0.5">
                              {certData.gradeLetter || '—'}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Footer Signatures & Seal */}
                    <div className="pt-5 border-t border-slate-200 grid grid-cols-3 gap-4 items-end text-xs">
                      <div className="text-center">
                        <div className="border-b border-slate-400 pb-1 min-h-[22px] font-semibold text-slate-800">
                          {certData.teacherName || '\u00A0'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">
                          {language === 'om' ? 'Barsiisaa Kutaa' : 'Class Teacher'}
                        </div>
                      </div>

                      <div className="flex flex-col items-center">
                        <div className="w-16 h-16 rounded-full border-2 border-dashed border-amber-600/70 flex items-center justify-center text-[9px] font-bold uppercase tracking-wider text-amber-800 text-center leading-tight p-1">
                          {language === 'om' ? 'Chaappaa Mana Barumsaa' : 'Official School Seal'}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-1 tabular-nums">
                          {issueDateEth}
                        </div>
                      </div>

                      <div className="text-center">
                        <div className="border-b border-slate-400 pb-1 min-h-[22px] font-semibold text-slate-800">
                          {certData.directorName || '\u00A0'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">
                          {language === 'om' ? 'Hogganaa Mana Barumsaa' : 'School Director'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Official Printable A4 Student Report Card */}
      {reportCardRow && (
        <ReportCardModal
          data={{
            studentId: reportCardRow.studentId,
            rollNo: reportCardRow.rollNo,
            fullName: reportCardRow.fullName,
            classId: reportCardRow.classId,
            className: reportCardRow.className,
            parentName: reportCardRow.parentName,
            rank: reportCardRow.rank,
            totalStudentsInClass: rankedRows.filter((x) => x.classId === reportCardRow.classId).length || 1,
            subjects: reportCardRow.subjects,
            totalScore: reportCardRow.totalScore,
            totalMax: reportCardRow.totalMax,
            averagePct: reportCardRow.averagePct,
            letterGrade: reportCardRow.letterGrade,
          }}
          onClose={() => setReportCardRow(null)}
        />
      )}
    </div>
  );
}
