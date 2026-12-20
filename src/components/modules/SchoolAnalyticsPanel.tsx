import React, { useMemo } from 'react';
import { Download, Printer } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { downloadExcelWorkbook } from '../../lib/excelTemplates';

export function SchoolAnalyticsPanel() {
  const { language, settings } = useAuth();
  const { classes, students, subjects, marks, payments, attendance } = useSchoolData();
  const isOm = language === 'om';

  // Deduplicate absent dates per student for accurate dropout-risk (> 20 days) counts
  const absentDaysByStudent = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const sheet of attendance) {
      if (sheet.type !== 'student' || !sheet.date) continue;
      for (const sid of sheet.absentIds || []) {
        let dates = map.get(sid);
        if (!dates) {
          dates = new Set<string>();
          map.set(sid, dates);
        }
        dates.add(sheet.date);
      }
    }
    return map;
  }, [attendance]);

  // Compute student cumulative averages once per student (ignoring AB)
  const studentTotalsMap = useMemo(() => {
    const map = new Map<string, { earned: number; possible: number }>();
    for (const m of marks) {
      if (m.score.trim().toUpperCase() === 'AB') continue;
      const val = Number(m.score);
      if (!Number.isFinite(val)) continue;
      const maxVal = Number(m.maxScore) > 0 ? Number(m.maxScore) : 100;
      const prev = map.get(m.studentId) || { earned: 0, possible: 0 };
      map.set(m.studentId, { earned: prev.earned + val, possible: prev.possible + maxVal });
    }
    return map;
  }, [marks]);

  const gradeStats = useMemo(() => {
    return classes.map((cls) => {
      const clsStudents = students.filter((s) => s.classId === cls.id);
      const male = clsStudents.filter((s) => s.gender === 'Male').length;
      const female = clsStudents.filter((s) => s.gender === 'Female').length;

      let evaluated = 0;
      let passed = 0;
      let failed = 0;
      let dropoutRisk = 0;
      let earnedSum = 0;
      let possibleSum = 0;

      for (const st of clsStudents) {
        if ((absentDaysByStudent.get(st.id)?.size || 0) > 20) {
          dropoutRisk += 1;
        }
        const tot = studentTotalsMap.get(st.id);
        if (tot && tot.possible > 0) {
          evaluated += 1;
          earnedSum += tot.earned;
          possibleSum += tot.possible;
          const pct = (tot.earned / tot.possible) * 100;
          if (pct >= 50) passed += 1;
          else failed += 1;
        }
      }

      const avgPct = possibleSum > 0 ? Math.round((earnedSum / possibleSum) * 1000) / 10 : 0;
      const passRate = evaluated > 0 ? Math.round((passed / evaluated) * 1000) / 10 : 0;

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
        evaluated,
        passed,
        failed,
        passRate,
        dropoutRisk,
        avgPct,
        collected,
        pending,
      };
    });
  }, [classes, students, absentDaysByStudent, studentTotalsMap, payments]);

  // Subject-level performance summary (Education Bureau recommendation)
  const subjectStats = useMemo(() => {
    const byName = new Map<
      string,
      { name: string; earned: number; possible: number; evaluated: number; passed: number }
    >();
    const subjectNameMap = new Map(subjects.map((s) => [s.id, s.name.trim()]));

    for (const m of marks) {
      if (m.score.trim().toUpperCase() === 'AB') continue;
      const val = Number(m.score);
      if (!Number.isFinite(val)) continue;
      const maxVal = Number(m.maxScore) > 0 ? Number(m.maxScore) : 100;
      const name = subjectNameMap.get(m.subjectId) || m.subjectId;
      const prev = byName.get(name) || { name, earned: 0, possible: 0, evaluated: 0, passed: 0 };
      prev.earned += val;
      prev.possible += maxVal;
      prev.evaluated += 1;
      if ((val / maxVal) * 100 >= 50) prev.passed += 1;
      byName.set(name, prev);
    }

    return Array.from(byName.values())
      .map((s) => ({
        name: s.name,
        evaluated: s.evaluated,
        passed: s.passed,
        avgPct: s.possible > 0 ? Math.round((s.earned / s.possible) * 1000) / 10 : 0,
        passRate: s.evaluated > 0 ? Math.round((s.passed / s.evaluated) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.avgPct - a.avgPct);
  }, [marks, subjects]);

  const summary = useMemo(() => {
    const totalStudents = students.length;
    const totalMale = students.filter((s) => s.gender === 'Male').length;
    const totalFemale = students.filter((s) => s.gender === 'Female').length;
    const totalEvaluated = gradeStats.reduce((s, g) => s + g.evaluated, 0);
    const totalPassed = gradeStats.reduce((s, g) => s + g.passed, 0);
    const totalFailed = gradeStats.reduce((s, g) => s + g.failed, 0);
    const totalDropoutRisk = gradeStats.reduce((s, g) => s + g.dropoutRisk, 0);
    const overallPassRate = totalEvaluated > 0 ? Math.round((totalPassed / totalEvaluated) * 1000) / 10 : 0;
    const totalCollected = payments
      .filter((p) => p.status === 'paid')
      .reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const totalPending = payments
      .filter((p) => p.status !== 'paid')
      .reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const studentSheets = attendance.filter((a) => a.type === 'student');
    return {
      totalStudents,
      totalMale,
      totalFemale,
      totalEvaluated,
      totalPassed,
      totalFailed,
      overallPassRate,
      totalDropoutRisk,
      totalCollected,
      totalPending,
      attendanceSheets: studentSheets.length,
    };
  }, [students, gradeStats, payments, attendance]);

  const maxEnrollment = Math.max(1, ...gradeStats.map((g) => g.total));
  const maxFee = Math.max(1, ...gradeStats.map((g) => g.collected + g.pending));

  const exportExcel = () => {
    downloadExcelWorkbook({
      filename: 'gefersa_education_bureau_analytics.xls',
      sheetName: 'Bureau Statistics',
      title: `${settings?.schoolName || 'Gefersa Academy'} — Education Bureau Statistical Report`,
      subtitle: `${summary.totalStudents} Enrolled · ${summary.totalPassed} Passed · ${summary.totalFailed} Failed · ${summary.totalDropoutRisk} >20-Day Absent Risk`,
      headers: [
        'Grade',
        'Enrolled',
        'Male',
        'Female',
        'Evaluated',
        'Passed (>=50%)',
        'Failed (<50%)',
        'Pass Rate (%)',
        'Avg Score (%)',
        'Dropout Risk (>20 Abs)',
        'Collected (ETB)',
        'Pending (ETB)',
      ],
      rows: gradeStats.map((g) => [
        g.name,
        g.total,
        g.male,
        g.female,
        g.evaluated,
        g.passed,
        g.failed,
        g.passRate,
        g.avgPct,
        g.dropoutRisk,
        g.collected,
        g.pending,
      ]),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h3 className="text-base font-bold text-[#17365d] font-heading">
            {isOm
              ? 'Gabaasa Istaatiksii & Waajjira Barnootaa'
              : 'Education Bureau Statistics & School Analytics'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {isOm
              ? 'Galmee, saala, kan darban/kufan, balaa hafinsa dheeraa (>20 guyyaa), bu’aa gosa barnootaa fi kaffaltii.'
              : 'Enrollment, gender parity, pass/fail rates, >20-day dropout risk, subject performance, and tuition collection.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d2e6fa] bg-[#edf5fd] text-xs font-semibold text-[#17365d] hover:bg-[#dcebfa] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0e82e0] text-white text-xs font-semibold hover:bg-[#0a6ec2] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            {isOm ? 'Maxxansi (A4)' : 'Print Report'}
          </button>
        </div>
      </div>

      {/* Education Bureau KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-[#e3f0fc] border border-[#d2e6fa] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#17365d]/75">
            {isOm ? 'Barattoota Galmaa’an' : 'Enrolled Students'}
          </div>
          <div className="text-2xl font-bold text-[#17365d] font-heading tabular-nums mt-1">
            {summary.totalStudents}
          </div>
          <div className="text-[11px] text-[#17365d]/70 tabular-nums mt-0.5">
            {isOm
              ? `Dhiira: ${summary.totalMale} · Dubara: ${summary.totalFemale}`
              : `Male: ${summary.totalMale} · Female: ${summary.totalFemale}`}
          </div>
        </div>

        <div className="bg-[#3ea2f4] border border-[#2d92e5] rounded-xl p-4 text-white">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-100">
            {isOm ? 'Kan Darban (%)' : 'Pass Rate'}
          </div>
          <div className="text-2xl font-bold font-heading tabular-nums mt-1">
            {summary.totalEvaluated > 0 ? `${summary.overallPassRate}%` : '—'}
          </div>
          <div className="text-[11px] text-sky-100 tabular-nums mt-0.5">
            {isOm
              ? `Darban: ${summary.totalPassed} · Kufan: ${summary.totalFailed}`
              : `Pass: ${summary.totalPassed} · Fail: ${summary.totalFailed}`}
          </div>
        </div>

        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-800">
            {isOm ? 'Balaa Addaan Kutuu' : 'Dropout Risk (>20)'}
          </div>
          <div className="text-2xl font-bold text-rose-700 font-heading tabular-nums mt-1">
            {summary.totalDropoutRisk}
          </div>
          <div className="text-[11px] text-rose-700/80 tabular-nums mt-0.5">
            {isOm ? 'Guyyaa 20 ol hafan' : '>20 absent days'}
          </div>
        </div>

        <div className="bg-[#e3f0fc] border border-[#d2e6fa] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            {isOm ? 'Kaffaltii Sassaabame' : 'Fees Collected'}
          </div>
          <div className="text-2xl font-bold text-emerald-700 font-heading tabular-nums mt-1">
            {summary.totalCollected.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">ETB</div>
        </div>

        <div className="bg-[#e3f0fc] border border-[#d2e6fa] rounded-xl p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
            {isOm ? 'Kaffaltii Hafe' : 'Fees Pending'}
          </div>
          <div className="text-2xl font-bold text-rose-700 font-heading tabular-nums mt-1">
            {summary.totalPending.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">ETB</div>
        </div>
      </div>

      {/* Education Bureau Pass / Fail / Dropout Summary Table */}
      <div className="bg-white border border-[#d2e6fa] rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-[#edf5fd] border-b border-[#d2e6fa] text-xs font-bold text-[#17365d]">
          {isOm
            ? 'Istaatiksii Barnootaa Kutaa Kutaaan (Galmee, Darban/Kufan fi Balaa Hafinsaa)'
            : 'Grade-Level Education Bureau Summary (Enrollment, Pass/Fail & >20-Day Risk)'}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f5f9fe] border-b border-[#d2e6fa] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">{isOm ? 'Kutaa' : 'Grade'}</th>
                <th className="py-2.5 px-3 text-right">{isOm ? 'Galmaa’an' : 'Enrolled'}</th>
                <th className="py-2.5 px-3 text-right">{isOm ? 'Dhiira' : 'Male'}</th>
                <th className="py-2.5 px-3 text-right">{isOm ? 'Dubara' : 'Female'}</th>
                <th className="py-2.5 px-3 text-right">{isOm ? 'Darban' : 'Passed'}</th>
                <th className="py-2.5 px-3 text-right">{isOm ? 'Kufan' : 'Failed'}</th>
                <th className="py-2.5 px-3 text-right">{isOm ? 'Darbiinsa %' : 'Pass %'}</th>
                <th className="py-2.5 px-3 text-right">{isOm ? 'Aveerejjii %' : 'Avg %'}</th>
                <th className="py-2.5 px-3 text-right">{isOm ? '>20 Hafan' : '>20 Abs Risk'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {gradeStats.map((g) => (
                <tr key={g.id} className="hover:bg-[#f5f9fe]">
                  <td className="py-2.5 px-4 font-semibold text-[#17365d]">{g.name}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-semibold">{g.total}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">{g.male}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">{g.female}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-emerald-700 font-semibold">{g.passed}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-rose-600 font-semibold">{g.failed}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-bold text-[#0e82e0]">
                    {g.evaluated > 0 ? `${g.passRate}%` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#17365d]">
                    {g.avgPct > 0 ? `${g.avgPct}%` : '—'}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right tabular-nums font-bold ${
                      g.dropoutRisk > 0 ? 'text-rose-700' : 'text-slate-400'
                    }`}
                  >
                    {g.dropoutRisk}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Enrollment & Gender Chart */}
      <div className="bg-white border border-[#d2e6fa] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-[#17365d] font-heading">
            {isOm ? 'Baay’ina Barattootaa & Saala Kutaa Kutaaan' : 'Enrollment & Gender Parity by Grade'}
          </h4>
          <div className="flex items-center gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#0e82e0]" /> {isOm ? 'Dhiira' : 'Male'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#43a5ee]" /> {isOm ? 'Dubara' : 'Female'}
            </span>
          </div>
        </div>
        <div className="space-y-2.5">
          {gradeStats.map((g) => (
            <div key={g.id} className="grid grid-cols-[110px_1fr_64px] items-center gap-3 text-xs">
              <span className="font-semibold text-[#17365d] truncate">{g.name}</span>
              <div className="h-5 bg-[#edf5fd] rounded-md overflow-hidden flex">
                <div
                  className="bg-[#0e82e0] h-full transition-all"
                  style={{ width: `${(g.male / maxEnrollment) * 100}%` }}
                  title={`Male: ${g.male}`}
                />
                <div
                  className="bg-[#43a5ee] h-full transition-all"
                  style={{ width: `${(g.female / maxEnrollment) * 100}%` }}
                  title={`Female: ${g.female}`}
                />
              </div>
              <span className="text-right font-semibold text-[#17365d] tabular-nums">{g.total}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Subject Performance + Fee Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#d2e6fa] rounded-xl p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#17365d] font-heading">
            {isOm ? 'Bu’aa Gosa Barnootaa (Chart)' : 'Subject Performance Comparison (%)'}
          </h4>
          {subjectStats.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              {isOm ? 'Qabxiin gosa barnootaa ammaaf hin galmaa’amne.' : 'No subject marks recorded yet.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {subjectStats.map((sub) => (
                <div key={sub.name} className="space-y-1 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium text-[#17365d] truncate">{sub.name}</span>
                    <span className="tabular-nums text-slate-600 shrink-0">
                      Avg <strong>{sub.avgPct}%</strong> · Pass {sub.passRate}% ({sub.evaluated})
                    </span>
                  </div>
                  <div className="h-3.5 bg-[#edf5fd] rounded-md overflow-hidden">
                    <div
                      className={`h-full rounded-md ${
                        sub.avgPct >= 75 ? 'bg-[#0e82e0]' : sub.avgPct >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                      }`}
                      style={{ width: `${Math.min(100, sub.avgPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#d2e6fa] rounded-xl p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#17365d] font-heading">
            {isOm ? 'Kaffaltii Walitti Qabame vs Hafe' : 'Fee Collection vs Pending by Grade'}
          </h4>
          <div className="space-y-2.5">
            {gradeStats.map((g) => (
              <div key={g.id} className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="font-medium text-[#17365d] truncate">{g.name}</span>
                  <span className="tabular-nums text-slate-600">
                    {g.collected.toLocaleString()} / {(g.collected + g.pending).toLocaleString()} ETB
                  </span>
                </div>
                <div className="h-3.5 bg-[#edf5fd] rounded-md overflow-hidden flex">
                  <div
                    className="bg-[#1f4898] h-full"
                    style={{ width: `${(g.collected / maxFee) * 100}%` }}
                  />
                  <div
                    className="bg-[#d63649] h-full"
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
