import React, { useMemo, useState } from 'react';
import { AlertTriangle, Award, Printer, ShieldAlert, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { formatEthiopianDate } from '../../lib/ethiopianCalendar';
import { LOGO_ASSET_PATH, parseGradingScale, type GradeBand } from '../../types/school';

export interface ReportCardSubjectLine {
  subjectId: string;
  subjectName: string;
  score: number;
  maxScore: number;
  pct: number;
  grade: string;
}

export interface ReportCardStudentData {
  studentId: string;
  rollNo: string;
  fullName: string;
  classId: string;
  className: string;
  parentName: string;
  rank: number;
  totalStudentsInClass: number;
  subjects: ReportCardSubjectLine[];
  totalScore: number;
  totalMax: number;
  averagePct: number;
  letterGrade: string;
  termLabel?: 'Semester 1' | 'Semester 2' | 'Annual Summary';
}

interface ReportCardModalProps {
  data: ReportCardStudentData;
  onClose: () => void;
  readOnly?: boolean;
}

function getRemark(pct: number, bands: GradeBand[], lang: 'en' | 'om'): string {
  const sorted = [...bands].sort((a, b) => b.minPercent - a.minPercent);
  const match = sorted.find((b) => pct >= b.minPercent);
  if (!match) return lang === 'om' ? 'Gargaarsa Barbaada' : 'Needs Support';
  if (lang === 'om') {
    switch (match.grade) {
      case 'A+':
        return 'Baay’ee Olaanaa';
      case 'A':
        return 'Baay’ee Gaarii';
      case 'B+':
        return 'Gaarii';
      case 'B':
        return 'Gahaa';
      case 'C':
        return 'Darbeera';
      case 'D':
        return 'Gargaarsa Barbaada';
      default:
        return 'Hin Darbine';
    }
  }
  return match.remark;
}

export function ReportCardModal({ data, onClose, readOnly = false }: ReportCardModalProps) {
  const { language, settings, userProfile, effectiveRole } = useAuth();
  const { attendance, documents, classes, marks, exams, subjects } = useSchoolData();
  const isReadOnly = readOnly || effectiveRole === 'student' || effectiveRole === 'parent';
  const [docMode, setDocMode] = useState<'report_card' | 'transcript'>('report_card');
  const schoolName = settings?.schoolName || 'Gefersa Academy';
  const defaultYear = settings?.academicYear || '2018 E.C.';
  const bands = useMemo(() => parseGradingScale(settings?.gradingScaleJson), [settings?.gradingScaleJson]);

  const behaviorSummary = useMemo(() => {
    let merit = 0;
    let discipline = 0;
    let count = 0;
    for (const d of documents) {
      if (!d.title.startsWith('[BEH] ')) continue;
      try {
        const meta = JSON.parse(d.contentBody || '{}') as {
          studentId?: string;
          kind?: string;
          points?: number;
        };
        if (meta.studentId !== data.studentId) continue;
        count += 1;
        const pts = Number(meta.points) || 0;
        if (meta.kind === 'discipline' || d.subjectName === 'Discipline') {
          discipline += pts;
        } else {
          merit += pts;
        }
      } catch {
        // ignore malformed record
      }
    }
    const net = merit - discipline;
    const suggested: 'Excellent' | 'Very Good' | 'Good' | 'Needs Improvement' =
      count === 0
        ? 'Very Good'
        : net >= 10
          ? 'Excellent'
          : net >= 3
            ? 'Very Good'
            : net >= -2
              ? 'Good'
              : 'Needs Improvement';
    return { merit, discipline, net, count, suggested };
  }, [documents, data.studentId]);

  const defaultHomeroom = useMemo(() => {
    if (!isReadOnly && userProfile?.displayName) return userProfile.displayName;
    return classes.find((c) => c.id === data.classId)?.teacherName || '';
  }, [isReadOnly, userProfile?.displayName, classes, data.classId]);

  const [termLabel, setTermLabel] = useState<'Semester 1' | 'Semester 2' | 'Annual Summary'>(
    data.termLabel || 'Annual Summary'
  );
  const [academicYear, setAcademicYear] = useState(defaultYear);
  const [conduct, setConduct] = useState<'Excellent' | 'Very Good' | 'Good' | 'Needs Improvement'>(
    () => behaviorSummary.suggested
  );
  const [homeroomTeacher, setHomeroomTeacher] = useState(defaultHomeroom);
  const [directorName, setDirectorName] = useState(
    language === 'om' ? 'Hogganaa Mana Barumsaa' : 'School Director'
  );
  const [teacherComment, setTeacherComment] = useState(
    language === 'om'
      ? 'Barataan kun hirmaannaa fi naamusa gaarii qaba. Qophii itti aanu irrattis akka jabaatu jajjabeessina.'
      : 'Demonstrates strong classroom participation and steady academic progress. Keep up the great effort.'
  );
  const [passMark, setPassMark] = useState(50);

  // Deduplicate unique recorded and absent dates so counts are never duplicated
  const attendanceStats = useMemo(() => {
    const classDates = new Set<string>();
    const absentDates = new Set<string>();
    for (const sheet of attendance) {
      if (sheet.type !== 'student' || sheet.classId !== data.classId || !sheet.date) continue;
      classDates.add(sheet.date);
      if (sheet.absentIds.includes(data.studentId)) {
        absentDates.add(sheet.date);
      }
    }
    const totalDays = classDates.size;
    const absentDays = absentDates.size;
    const presentDays = Math.max(0, totalDays - absentDays);
    const rate = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : null;
    const disqualified = absentDays > 20;
    const warning = absentDays >= 10 && absentDays <= 20;
    return { totalDays, presentDays, absentDays, rate, disqualified, warning };
  }, [attendance, data.classId, data.studentId]);

  const transcriptRows = useMemo(() => {
    const examMap = new Map(exams.map((e) => [e.id, e.name]));
    const subMap = new Map(subjects.map((s) => [s.id, s.name]));
    const studentMarks = marks.filter((m) => m.studentId === data.studentId);
    return studentMarks
      .map((m) => {
        const isAb = m.score.trim().toUpperCase() === 'AB';
        const scoreNum = isAb ? 0 : Number(m.score) || 0;
        const maxNum = Number(m.maxScore) > 0 ? Number(m.maxScore) : 100;
        const pct = isAb ? 0 : Math.round((scoreNum / maxNum) * 1000) / 10;
        return {
          id: m.id,
          examName: examMap.get(m.examId) || m.examId,
          subjectName: subMap.get(m.subjectId) || m.subjectId,
          scoreText: isAb ? 'AB' : String(scoreNum),
          maxScore: isAb ? 0 : maxNum,
          pct,
          isAb,
          grade: m.grade || (isAb ? 'AB' : ''),
        };
      })
      .sort((a, b) => a.examName.localeCompare(b.examName) || a.subjectName.localeCompare(b.subjectName));
  }, [marks, exams, subjects, data.studentId]);

  const isPromoted = data.averagePct >= passMark && !attendanceStats.disqualified;
  const ethDate = useMemo(() => formatEthiopianDate(new Date(), language, false), [language]);
  const gregDate = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const termLabelDisplay =
    termLabel === 'Semester 1'
      ? language === 'om'
        ? 'Semisteera 1ffaa'
        : 'Semester 1'
      : termLabel === 'Semester 2'
        ? language === 'om'
          ? 'Semisteera 2ffaa'
          : 'Semester 2'
        : language === 'om'
          ? 'Cuunfaa Waggaa'
          : 'Annual Summary';

  const conductLabel =
    conduct === 'Excellent'
      ? language === 'om'
        ? 'Baay’ee Olaanaa (A)'
        : 'Excellent (A)'
      : conduct === 'Very Good'
        ? language === 'om'
          ? 'Baay’ee Gaarii (B)'
          : 'Very Good (B)'
        : conduct === 'Good'
          ? language === 'om'
            ? 'Gaarii (C)'
            : 'Good (C)'
          : language === 'om'
            ? 'Fooyya’uu Qaba (D)'
            : 'Needs Improvement (D)';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-[#d2e6fa] overflow-hidden my-auto">
        {/* Controls Header (hidden when printing) */}
        <div className="px-5 py-3.5 bg-[#0e82e0] text-white flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-white" />
            <div>
              <h3 className="text-sm font-bold font-heading">
                {language === 'om'
                  ? 'Kaardii Gabaasaa Barataa (Automated A4 Report Card)'
                  : 'Official Automated Student Report Card (A4)'}
              </h3>
              <p className="text-[11px] text-sky-100">
                {data.fullName} · {data.className}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-white/15 rounded-lg p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setDocMode('report_card')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  docMode === 'report_card' ? 'bg-white text-[#0e82e0]' : 'text-white hover:bg-white/10'
                }`}
              >
                {language === 'om' ? 'Kaardii Gabaasaa' : 'Report Card'}
              </button>
              <button
                type="button"
                onClick={() => setDocMode('transcript')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  docMode === 'transcript' ? 'bg-white text-[#0e82e0]' : 'text-white hover:bg-white/10'
                }`}
              >
                {language === 'om' ? 'Tiraanskiriippii' : 'Transcript'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white text-[#0e82e0] text-xs font-bold rounded-lg hover:bg-[#edf5fd]"
            >
              <Printer className="w-3.5 h-3.5" />
              {language === 'om' ? 'Printii Godhi (A4)' : 'Print'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-white hover:bg-white/15 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Editable Options Bar (hidden for student/parent read-only view and when printing) */}
        {!isReadOnly && (
          <div className="p-4 bg-[#edf5fd] border-b border-[#d2e6fa] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs no-print">
            <div>
              <label className="block font-semibold text-[#17365d] mb-1">
                {language === 'om' ? 'Semisteera / Yeroo' : 'Term / Period'}
              </label>
              <select
                value={termLabel}
                onChange={(e) => setTermLabel(e.target.value as typeof termLabel)}
                className="w-full px-2.5 py-1.5 border border-[#d2e6fa] rounded-lg bg-white text-[#17365d]"
              >
                <option value="Semester 1">{language === 'om' ? 'Semisteera 1ffaa' : 'Semester 1'}</option>
                <option value="Semester 2">{language === 'om' ? 'Semisteera 2ffaa' : 'Semester 2'}</option>
                <option value="Annual Summary">{language === 'om' ? 'Cuunfaa Waggaa' : 'Annual Summary'}</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#17365d] mb-1">
                {language === 'om' ? 'Bara Barumsaa' : 'Academic Year'}
              </label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-[#d2e6fa] rounded-lg bg-white text-[#17365d]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#17365d] mb-1">
                {language === 'om' ? 'Naamusa (Conduct)' : 'Student Conduct'}
              </label>
              <select
                value={conduct}
                onChange={(e) => setConduct(e.target.value as typeof conduct)}
                className="w-full px-2.5 py-1.5 border border-[#d2e6fa] rounded-lg bg-white text-[#17365d]"
              >
                <option value="Excellent">{language === 'om' ? 'Baay’ee Olaanaa' : 'Excellent'}</option>
                <option value="Very Good">{language === 'om' ? 'Baay’ee Gaarii' : 'Very Good'}</option>
                <option value="Good">{language === 'om' ? 'Gaarii' : 'Good'}</option>
                <option value="Needs Improvement">{language === 'om' ? 'Fooyya’uu Qaba' : 'Needs Improvement'}</option>
              </select>
              {behaviorSummary.count > 0 && (
                <div className="text-[10px] text-[#0e82e0] mt-1 tabular-nums">
                  {language === 'om'
                    ? `Galmee Naamusaa: +${behaviorSummary.merit} / -${behaviorSummary.discipline} (Net ${behaviorSummary.net >= 0 ? '+' : ''}${behaviorSummary.net})`
                    : `Behavior log: +${behaviorSummary.merit} / -${behaviorSummary.discipline} (Net ${behaviorSummary.net >= 0 ? '+' : ''}${behaviorSummary.net})`}
                </div>
              )}
            </div>
            <div>
              <label className="block font-semibold text-[#17365d] mb-1">
                {language === 'om' ? 'Daangaa Darbiinsaa (%)' : 'Pass Threshold (%)'}
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={passMark}
                onChange={(e) => setPassMark(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                className="w-full px-2.5 py-1.5 border border-[#d2e6fa] rounded-lg bg-white tabular-nums text-[#17365d]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#17365d] mb-1">
                {language === 'om' ? 'Yaada Barsiisaa Kutaa' : 'Homeroom Teacher Comment'}
              </label>
              <input
                type="text"
                value={teacherComment}
                onChange={(e) => setTeacherComment(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-[#d2e6fa] rounded-lg bg-white text-[#17365d]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#17365d] mb-1">
                {language === 'om' ? 'Barsiisaa Kutaa' : 'Homeroom Teacher'}
              </label>
              <input
                type="text"
                value={homeroomTeacher}
                onChange={(e) => setHomeroomTeacher(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-[#d2e6fa] rounded-lg bg-white text-[#17365d]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#17365d] mb-1">
                {language === 'om' ? 'Hogganaa / Director' : 'School Director'}
              </label>
              <input
                type="text"
                value={directorName}
                onChange={(e) => setDirectorName(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-[#d2e6fa] rounded-lg bg-white text-[#17365d]"
              />
            </div>
          </div>
        )}

        {/* Printable A4 Report Card Sheet */}
        <div className="p-6 sm:p-8 print-reset max-h-[75vh] overflow-y-auto print:max-h-none print:overflow-visible">
          <div className="border-2 border-[#0e82e0] rounded-xl p-5 sm:p-7 space-y-5 relative">
            {/* School Header */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b-2 border-[#43a5ee] pb-4">
              <div className="flex items-center gap-4">
                <img
                  src={LOGO_ASSET_PATH}
                  alt={schoolName}
                  className="h-16 sm:h-20 w-auto object-contain"
                />
                <div className="text-center sm:text-left">
                  <h2 className="text-xl font-extrabold text-[#17365d] font-heading tracking-tight">
                    {schoolName}
                  </h2>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#0e82e0]">
                    {language === 'om'
                      ? 'KAARDII GABAASAA BARATAA (STUDENT REPORT CARD)'
                      : 'OFFICIAL STUDENT ACADEMIC REPORT CARD'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {termLabelDisplay} · {academicYear}
                  </div>
                </div>
              </div>
              <div className="text-center sm:text-right text-[11px] text-slate-600 tabular-nums">
                <div className="font-semibold text-[#17365d]">{ethDate}</div>
                <div>{gregDate}</div>
                {settings?.phone && <div>Tel: {settings.phone}</div>}
              </div>
            </div>

            {/* Student Identity Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#edf5fd] border border-[#d2e6fa] rounded-lg p-3.5 text-xs">
              <div>
                <div className="text-[#17365d]/70 uppercase tracking-wider text-[10px] font-semibold">
                  {language === 'om' ? 'Maqaa Barataa' : 'Student Name'}
                </div>
                <div className="font-bold text-[#17365d] text-sm mt-0.5">{data.fullName}</div>
              </div>
              <div>
                <div className="text-[#17365d]/70 uppercase tracking-wider text-[10px] font-semibold">
                  {language === 'om' ? 'ID / Lakkoofsa Galmee' : 'Student ID / Roll No'}
                </div>
                <div className="font-mono font-bold text-[#0e82e0] text-sm mt-0.5">
                  {data.rollNo || '—'}
                </div>
              </div>
              <div>
                <div className="text-[#17365d]/70 uppercase tracking-wider text-[10px] font-semibold">
                  {language === 'om' ? 'Kutaa' : 'Grade / Class'}
                </div>
                <div className="font-bold text-[#17365d] text-sm mt-0.5">{data.className}</div>
              </div>
              <div>
                <div className="text-[#17365d]/70 uppercase tracking-wider text-[10px] font-semibold">
                  {language === 'om' ? 'Maqaa Maatii' : 'Parent / Guardian'}
                </div>
                <div className="font-semibold text-[#17365d] text-sm mt-0.5">
                  {data.parentName || '—'}
                </div>
              </div>
            </div>

            {/* Attendance Exam Eligibility Banner (only when warning/disqualified) */}
            {(attendanceStats.disqualified || attendanceStats.warning) && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                  attendanceStats.disqualified
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                {attendanceStats.disqualified ? (
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {attendanceStats.disqualified
                    ? language === 'om'
                      ? `Hafinsa dheeraa (${attendanceStats.absentDays} guyyaa): Barataan kun guyyaa 20 ol waan hafeef ulaagaa qormaata xumuraa hin guutu (NOT_ELIGIBLE_FINAL_EXAM).`
                      : `Chronic absenteeism (${attendanceStats.absentDays} absent days): Exceeds the 20-day limit for final exam eligibility (NOT_ELIGIBLE_FINAL_EXAM).`
                    : language === 'om'
                      ? `Akeekkachiisa Hafinsaa: Barataan kun guyyaa ${attendanceStats.absentDays} hafeera (daangaan qormaata xumuraa guyyaa 20).`
                      : `Attendance Warning: ${attendanceStats.absentDays} absent days recorded (20-day final exam limit).`}
                </span>
              </div>
            )}

            {/* Subject Marks Table (Report Card vs Official Transcript) */}
            <div className="overflow-x-auto border border-[#d2e6fa] rounded-lg">
              {docMode === 'transcript' ? (
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[#0e82e0] text-white text-[11px] uppercase tracking-wider">
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">{language === 'om' ? 'Qormaata / Sem.' : 'Exam / Term'}</th>
                      <th className="py-2.5 px-3">{language === 'om' ? 'Gosa Barnootaa' : 'Subject'}</th>
                      <th className="py-2.5 px-3 text-right">{language === 'om' ? 'Qabxii' : 'Score'}</th>
                      <th className="py-2.5 px-3 text-right">{language === 'om' ? 'Olaanaa' : 'Max'}</th>
                      <th className="py-2.5 px-3 text-right">%</th>
                      <th className="py-2.5 px-3 text-center">{language === 'om' ? 'Qubee' : 'Grade'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#d2e6fa]/60">
                    {transcriptRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-slate-500">
                          {language === 'om'
                            ? 'Seenaan qabxii tiraanskiriippiif galmaa’e ammaaf hin jiru.'
                            : 'No exam history recorded yet for this transcript.'}
                        </td>
                      </tr>
                    ) : (
                      transcriptRows.map((row, idx) => (
                        <tr key={row.id} className={idx % 2 === 1 ? 'bg-[#f5f9fe]' : 'bg-white'}>
                          <td className="py-2 px-3 tabular-nums text-slate-500">{idx + 1}</td>
                          <td className="py-2 px-3 text-slate-600">{row.examName}</td>
                          <td className="py-2 px-3 font-semibold text-[#17365d]">{row.subjectName}</td>
                          <td className="py-2 px-3 text-right tabular-nums font-bold text-[#17365d]">
                            {row.scoreText}
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums text-slate-500">
                            {row.isAb ? '—' : row.maxScore}
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums font-semibold">
                            {row.isAb ? 'AB' : `${row.pct.toFixed(1)}%`}
                          </td>
                          <td className="py-2 px-3 text-center font-bold text-[#0e82e0]">{row.grade}</td>
                        </tr>
                      ))
                    )}
                    <tr className="bg-[#e3f0fc] font-bold text-[#17365d] border-t-2 border-[#0e82e0]">
                      <td colSpan={3} className="py-2.5 px-3">
                        {language === 'om' ? 'Cuunfaa Tiraanskiriippii (Cumulative)' : 'Cumulative Academic Summary'}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{data.totalScore}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{data.totalMax}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {data.averagePct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-center text-[#0e82e0]">{data.letterGrade}</td>
                    </tr>
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[#0e82e0] text-white text-[11px] uppercase tracking-wider">
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">
                        {language === 'om' ? 'Gosa Barnootaa' : 'Subject'}
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        {language === 'om' ? 'Qabxii' : 'Score'}
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        {language === 'om' ? 'Olaanaa' : 'Max'}
                      </th>
                      <th className="py-2.5 px-3 text-right">%</th>
                      <th className="py-2.5 px-3 text-center">
                        {language === 'om' ? 'Qubee' : 'Grade'}
                      </th>
                      <th className="py-2.5 px-3">
                        {language === 'om' ? 'Yaada' : 'Remark'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#d2e6fa]/60">
                    {data.subjects.map((subj, idx) => (
                      <tr key={subj.subjectId} className={idx % 2 === 1 ? 'bg-[#f5f9fe]' : 'bg-white'}>
                        <td className="py-2 px-3 tabular-nums text-slate-500">{idx + 1}</td>
                        <td className="py-2 px-3 font-semibold text-[#17365d]">{subj.subjectName}</td>
                        <td className="py-2 px-3 text-right tabular-nums font-bold text-[#17365d]">
                          {subj.score}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums text-slate-500">
                          {subj.maxScore}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums font-semibold">
                          {subj.pct.toFixed(1)}%
                        </td>
                        <td className="py-2 px-3 text-center font-bold text-[#0e82e0]">{subj.grade}</td>
                        <td className="py-2 px-3 text-xs text-slate-600">
                          {getRemark(subj.pct, bands, language)}
                        </td>
                      </tr>
                    ))}
                    {/* Summary Footer Rows */}
                    <tr className="bg-[#e3f0fc] font-bold text-[#17365d] border-t-2 border-[#0e82e0]">
                      <td colSpan={2} className="py-2.5 px-3">
                        {language === 'om' ? 'Ida’ama Waliigalaa (Total)' : 'Total Score'}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{data.totalScore}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{data.totalMax}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {data.averagePct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-center text-[#0e82e0]">{data.letterGrade}</td>
                      <td className="py-2.5 px-3 text-xs">
                        {getRemark(data.averagePct, bands, language)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>

            {/* Key Summary Strip: Average, Rank, Attendance, Conduct, Promotion */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
              <div className="p-2.5 rounded-lg border border-[#d2e6fa] bg-[#edf5fd]">
                <div className="text-[10px] font-semibold uppercase text-[#17365d]/70">
                  {language === 'om' ? 'Aveerejjii' : 'Average'}
                </div>
                <div className="text-lg font-extrabold text-[#0e82e0] tabular-nums">
                  {data.averagePct.toFixed(1)}%
                </div>
              </div>
              <div className="p-2.5 rounded-lg border border-[#d2e6fa] bg-[#edf5fd]">
                <div className="text-[10px] font-semibold uppercase text-[#17365d]/70">
                  {language === 'om' ? 'Sadarkaa' : 'Class Rank'}
                </div>
                <div className="text-lg font-extrabold text-[#17365d] tabular-nums">
                  {data.rank > 0 ? `${data.rank} / ${data.totalStudentsInClass}` : '—'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg border border-[#d2e6fa] bg-[#edf5fd]">
                <div className="text-[10px] font-semibold uppercase text-[#17365d]/70">
                  {language === 'om' ? 'Hordoffii' : 'Attendance'}
                </div>
                <div
                  className={`text-lg font-extrabold tabular-nums ${
                    attendanceStats.disqualified ? 'text-rose-700' : 'text-[#0e82e0]'
                  }`}
                >
                  {attendanceStats.rate !== null ? `${attendanceStats.rate}%` : '—'}
                </div>
                <div className="text-[10px] text-slate-500 tabular-nums">
                  {attendanceStats.presentDays}/{attendanceStats.totalDays}{' '}
                  {language === 'om' ? 'guyyaa' : 'days'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg border border-[#d2e6fa] bg-[#edf5fd]">
                <div className="text-[10px] font-semibold uppercase text-[#17365d]/70">
                  {language === 'om' ? 'Naamusa' : 'Conduct'}
                </div>
                <div className="text-xs font-bold text-[#17365d] mt-1">{conductLabel}</div>
              </div>
              <div
                className={`p-2.5 rounded-lg border col-span-2 sm:col-span-1 ${
                  isPromoted
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-rose-300 bg-rose-50 text-rose-900'
                }`}
              >
                <div className="text-[10px] font-semibold uppercase opacity-80">
                  {language === 'om' ? 'Murtii Darbiinsaa' : 'Status'}
                </div>
                <div className="text-sm font-extrabold mt-0.5">
                  {attendanceStats.disqualified
                    ? language === 'om'
                      ? 'Hafinsa (>20)'
                      : 'Hold (>20 Abs)'
                    : isPromoted
                      ? language === 'om'
                        ? 'Darbeera'
                        : 'Promoted'
                      : language === 'om'
                        ? 'Irra Deebi’a'
                        : 'Needs Support'}
                </div>
              </div>
            </div>

            {/* Teacher Comment */}
            <div className="p-3.5 rounded-lg border border-[#d2e6fa] bg-[#f5f9fe] text-xs">
              <span className="font-bold text-[#17365d]">
                {language === 'om' ? 'Yaada Barsiisaa Kutaa:' : 'Homeroom Teacher Remark:'}{' '}
              </span>
              <span className="text-slate-700 leading-relaxed">{teacherComment}</span>
            </div>

            {/* Signatures & Official Stamp Box */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-6 text-xs text-center">
              <div>
                <div className="border-b border-slate-400 h-10 mb-1" />
                <div className="font-bold text-[#17365d]">
                  {homeroomTeacher || (language === 'om' ? 'Barsiisaa Kutaa' : 'Homeroom Teacher')}
                </div>
                <div className="text-[10px] text-slate-500">
                  {language === 'om' ? 'Mallattoo Barsiisaa' : 'Teacher Signature'}
                </div>
              </div>
              <div>
                <div className="border-b border-slate-400 h-10 mb-1" />
                <div className="font-bold text-[#17365d]">{directorName}</div>
                <div className="text-[10px] text-slate-500">
                  {language === 'om' ? 'Mallattoo Hogganaa' : 'Director Signature'}
                </div>
              </div>
              <div>
                <div className="border-b border-slate-400 h-10 mb-1" />
                <div className="font-bold text-[#17365d]">
                  {data.parentName || (language === 'om' ? 'Maatii Barataa' : 'Parent / Guardian')}
                </div>
                <div className="text-[10px] text-slate-500">
                  {language === 'om' ? 'Mallattoo Maatii' : 'Parent Signature'}
                </div>
              </div>
              <div className="border border-dashed border-[#0e82e0]/60 rounded-lg h-16 flex flex-col items-center justify-center text-[10px] text-[#0e82e0] font-semibold">
                <span>{language === 'om' ? 'CHAAPPAA MANA BARUMSAA' : 'OFFICIAL SCHOOL STAMP'}</span>
                <span className="text-[9px] text-slate-400">{schoolName}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
