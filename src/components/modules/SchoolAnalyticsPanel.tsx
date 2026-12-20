import React, { useMemo } from 'react';
import { Download, Printer } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { downloadExcelWorkbook } from '../../lib/excelTemplates';

export function SchoolAnalyticsPanel() {
  const { language, settings } = useAuth();
  const { classes, students, marks, payments, attendance } = useSchoolData();
  const isOm = language === 'om';

  const gradeStats = useMemo(() => {
    return classes.map((cls) => {
      const clsStudents = students.filter((s) => s.classId === cls.id);
      const male = clsStudents.filter((s) => s.gender === 'Male').length;
      const female = clsStudents.filter((s) => s.gender === 'Female').length;

      const clsMarks = marks.filter((m) => m.classId === cls.id && m.score.toUpperCase() !== 'AB');
      let earned = 0;
      let possible = 0;
      for (const m of clsMarks) {
        const val = Number(m.score);
        if (!Number.isNaN(val)) {
          earned += val;
          possible += m.maxScore || 100;
        }
      }
      const avgPct = possible > 0 ? Math.round((earned / possible) * 1000) / 10 : 0;

      const clsPayments = payments.filter((p) => p.classId === cls.id);
      const collected = clsPayments
        .filter((p) => p.status === 'paid')
        .reduce((s, p) => s + (Number(p.amount) || 0), 0);
      const pending = clsPayments
        .filter((p) => p.status !== 'paid')
        .reduce((s, p) => s + (Number(p.amount) || 0), 0);

      return {
        id: cls.id,
        name: cls.name,
        total: clsStudents.length,
        male,
        female,
        avgPct,
        collected,
        pending,
      };
    });
  }, [classes, students, marks, payments]);

  const summary = useMemo(() => {
    const totalStudents = students.length;
    const totalMale = students.filter((s) => s.gender === 'Male').length;
    const totalFemale = students.filter((s) => s.gender === 'Female').length;
    const totalCollected = payments
      .filter((p) => p.status === 'paid')
      .reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const totalPending = payments
      .filter((p) => p.status !== 'paid')
      .reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const studentSheets = attendance.filter((a) => a.type === 'student');
    const totalAbsences = studentSheets.reduce((s, a) => s + a.absentIds.length, 0);
    return {
      totalStudents,
      totalMale,
      totalFemale,
      totalCollected,
      totalPending,
      attendanceSheets: studentSheets.length,
      totalAbsences,
    };
  }, [students, payments, attendance]);

  const maxEnrollment = Math.max(1, ...gradeStats.map((g) => g.total));
  const maxFee = Math.max(1, ...gradeStats.map((g) => g.collected + g.pending));

  const exportExcel = () => {
    downloadExcelWorkbook({
      filename: 'gefersa_school_analytics.xls',
      sheetName: 'Grade Comparison',
      title: `${settings?.schoolName || 'Gefersa Academy'} — Grade Analytics Report`,
      headers: ['Grade', 'Students', 'Male', 'Female', 'Avg Score (%)', 'Collected (ETB)', 'Pending (ETB)'],
      rows: gradeStats.map((g) => [
        g.name,
        g.total,
        g.male,
        g.female,
        g.avgPct,
        g.collected,
        g.pending,
      ]),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h3 className="text-base font-bold text-[#0b3936] font-heading">
            {isOm ? 'Gabaasa Cuunfaa fi Chaartii Waggaa' : 'School Analytics & Grade Comparison'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {isOm
              ? 'Lakkoofsa barattootaa, qabxii giddu-galeessaa, fi kaffaltii kutaa kutaaan (KG-1 – Kutaa 8).'
              : 'Live enrollment, gender parity, exam averages, and tuition collection across KG-1 – Grade 8.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dce4e0] text-xs font-semibold text-[#0b3936] hover:bg-[#f4f9f6] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0b3936] text-white text-xs font-semibold hover:bg-[#082c29] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            {isOm ? 'Maxxansi (A4)' : 'Print Report'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {isOm ? 'Barattoota Waliigalaa' : 'Total Students'}
          </div>
          <div className="text-2xl font-bold text-[#0f2422] font-heading tabular-nums mt-1">
            {summary.totalStudents}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
            {isOm
              ? `Dhiira: ${summary.totalMale} · Dubara: ${summary.totalFemale}`
              : `Male: ${summary.totalMale} · Female: ${summary.totalFemale}`}
          </div>
        </div>
        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            {isOm ? 'Kaffaltii Walitti Qabame' : 'Fees Collected (ETB)'}
          </div>
          <div className="text-2xl font-bold text-emerald-700 font-heading tabular-nums mt-1">
            {summary.totalCollected.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
            {isOm ? 'Kaffaltii Hafe' : 'Fees Pending (ETB)'}
          </div>
          <div className="text-2xl font-bold text-rose-700 font-heading tabular-nums mt-1">
            {summary.totalPending.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {isOm ? 'Hordoffii Galmaa’e' : 'Attendance Sheets'}
          </div>
          <div className="text-2xl font-bold text-[#0f2422] font-heading tabular-nums mt-1">
            {summary.attendanceSheets}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
            {summary.totalAbsences} {isOm ? 'hafuu' : 'total absences'}
          </div>
        </div>
      </div>

      {/* Enrollment & Gender Chart */}
      <div className="bg-white border border-[#dce4e0] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-[#0f2422] font-heading">
            {isOm ? 'Baay’ina Barattootaa & Saala Kutaa Kutaaan' : 'Enrollment & Gender Parity by Grade'}
          </h4>
          <div className="flex items-center gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#0d7c66]" /> {isOm ? 'Dhiira' : 'Male'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#d97706]" /> {isOm ? 'Dubara' : 'Female'}
            </span>
          </div>
        </div>
        <div className="space-y-2.5">
          {gradeStats.map((g) => (
            <div key={g.id} className="grid grid-cols-[110px_1fr_64px] items-center gap-3 text-xs">
              <span className="font-semibold text-[#0b3936] truncate">{g.name}</span>
              <div className="h-5 bg-[#f4f9f6] rounded-md overflow-hidden flex">
                <div
                  className="bg-[#0d7c66] h-full transition-all"
                  style={{ width: `${(g.male / maxEnrollment) * 100}%` }}
                  title={`Male: ${g.male}`}
                />
                <div
                  className="bg-[#d97706] h-full transition-all"
                  style={{ width: `${(g.female / maxEnrollment) * 100}%` }}
                  title={`Female: ${g.female}`}
                />
              </div>
              <span className="text-right font-semibold text-slate-700 tabular-nums">{g.total}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Average Exam Score & Fee Collection Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#dce4e0] rounded-xl p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#0f2422] font-heading">
            {isOm ? 'Qabxii Giddu-galeessaa Kutaa Kutaaan (%)' : 'Average Exam Score by Grade (%)'}
          </h4>
          <div className="space-y-2.5">
            {gradeStats.map((g) => (
              <div key={g.id} className="grid grid-cols-[100px_1fr_52px] items-center gap-3 text-xs">
                <span className="font-medium text-slate-700 truncate">{g.name}</span>
                <div className="h-4 bg-slate-100 rounded-md overflow-hidden">
                  <div
                    className={`h-full rounded-md ${
                      g.avgPct >= 75 ? 'bg-emerald-600' : g.avgPct >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.min(100, g.avgPct)}%` }}
                  />
                </div>
                <span className="text-right font-bold tabular-nums text-slate-800">
                  {g.avgPct > 0 ? `${g.avgPct}%` : '—'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#dce4e0] rounded-xl p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#0f2422] font-heading">
            {isOm ? 'Kaffaltii Walitti Qabame vs Hafe' : 'Fee Collection vs Pending by Grade'}
          </h4>
          <div className="space-y-2.5">
            {gradeStats.map((g) => (
              <div key={g.id} className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="font-medium text-slate-700 truncate">{g.name}</span>
                  <span className="tabular-nums text-slate-600">
                    {g.collected.toLocaleString()} / {(g.collected + g.pending).toLocaleString()} ETB
                  </span>
                </div>
                <div className="h-3.5 bg-slate-100 rounded-md overflow-hidden flex">
                  <div
                    className="bg-[#0d7c66] h-full"
                    style={{ width: `${(g.collected / maxFee) * 100}%` }}
                  />
                  <div
                    className="bg-rose-400 h-full"
                    style={{ width: `${(g.pending / maxFee) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
