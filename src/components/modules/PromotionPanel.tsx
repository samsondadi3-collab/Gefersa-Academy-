import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  GraduationCap,
  Users,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { sortClassesByGrade } from '../../types/school';

interface CandidateRow {
  studentId: string;
  rollNo: string;
  fullName: string;
  parentPhone: string;
  averagePct: number | null;
  subjectCount: number;
  recommended: 'promote' | 'retain' | 'graduate';
}

export function PromotionPanel() {
  const { language } = useAuth();
  const { classes, students, marks } = useSchoolData();

  const sortedClasses = useMemo(() => sortClassesByGrade(classes), [classes]);
  const [sourceClassId, setSourceClassId] = useState<string>(() => sortedClasses[0]?.id || '');
  const [targetClassId, setTargetClassId] = useState<string>(() => sortedClasses[1]?.id || '');
  const [passMark, setPassMark] = useState<number>(50);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const effectiveSourceId = sourceClassId || sortedClasses[0]?.id || '';
  const sourceIndex = sortedClasses.findIndex((c) => c.id === effectiveSourceId);
  const isFinalGrade =
    sourceIndex >= 0 &&
    (/grade\s*8|kutaa\s*8/i.test(sortedClasses[sourceIndex].name) ||
      sourceIndex === sortedClasses.length - 1);

  const effectiveTargetId = useMemo(() => {
    if (targetClassId && targetClassId !== effectiveSourceId) return targetClassId;
    if (sourceIndex >= 0 && sourceIndex < sortedClasses.length - 1) {
      return sortedClasses[sourceIndex + 1].id;
    }
    return '';
  }, [targetClassId, effectiveSourceId, sourceIndex, sortedClasses]);

  const candidates = useMemo<CandidateRow[]>(() => {
    const classStudents = students.filter((s) => s.classId === effectiveSourceId);
    return classStudents
      .map((st) => {
        const stMarks = marks.filter((m) => m.studentId === st.id);
        let total = 0;
        let totalMax = 0;
        let count = 0;
        for (const m of stMarks) {
          const val = Number(m.score);
          const max = Number(m.maxScore) || 100;
          if (!Number.isNaN(val) && max > 0 && m.score.trim().toUpperCase() !== 'AB') {
            total += val;
            totalMax += max;
            count += 1;
          }
        }
        const avg = count > 0 && totalMax > 0 ? (total / totalMax) * 100 : null;
        const passes = avg === null ? false : avg >= passMark;
        const recommended: CandidateRow['recommended'] = passes
          ? isFinalGrade
            ? 'graduate'
            : 'promote'
          : 'retain';
        return {
          studentId: st.id,
          rollNo: st.rollNo || '',
          fullName: st.fullName,
          parentPhone: st.parentPhone || st.phone || '',
          averagePct: avg,
          subjectCount: count,
          recommended,
        };
      })
      .sort((a, b) => (b.averagePct ?? -1) - (a.averagePct ?? -1));
  }, [students, marks, effectiveSourceId, passMark, isFinalGrade]);

  const passingCount = candidates.filter((c) => c.recommended !== 'retain').length;
  const retainCount = candidates.filter((c) => c.recommended === 'retain').length;

  const toggleStudent = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAllPassing = () => {
    setSelectedIds(candidates.filter((c) => c.recommended !== 'retain').map((c) => c.studentId));
  };

  const clearSelection = () => setSelectedIds([]);

  const handleSourceChange = (nextId: string) => {
    setSourceClassId(nextId);
    setSelectedIds([]);
    setBanner(null);
    const idx = sortedClasses.findIndex((c) => c.id === nextId);
    if (idx >= 0 && idx < sortedClasses.length - 1) {
      setTargetClassId(sortedClasses[idx + 1].id);
    } else {
      setTargetClassId('');
    }
  };

  const handlePromoteSelected = async () => {
    if (selectedIds.length === 0) {
      setBanner({
        type: 'err',
        text:
          language === 'om'
            ? 'Jalqaba barattoota dabarsuu barbaaddu filadhu.'
            : 'Please select at least one student to promote.',
      });
      return;
    }
    const targetCls = sortedClasses.find((c) => c.id === effectiveTargetId);
    if (!targetCls || targetCls.id === effectiveSourceId) {
      setBanner({
        type: 'err',
        text:
          language === 'om'
            ? 'Maaloo kutaa itti aanu (target grade) sirrii filadhu.'
            : 'Please select a valid destination grade different from the current grade.',
      });
      return;
    }

    setSaving(true);
    setBanner(null);
    try {
      const batch = writeBatch(db);
      for (const sid of selectedIds) {
        batch.update(doc(db, 'students', sid), {
          classId: targetCls.id,
          className: targetCls.name,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setBanner({
        type: 'ok',
        text:
          language === 'om'
            ? `Barattoonni ${selectedIds.length} gara ${targetCls.name} tti milkaa’inaan darbaniiru!`
            : `Successfully promoted ${selectedIds.length} student(s) to ${targetCls.name}.`,
      });
      setSelectedIds([]);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'students');
      setBanner({
        type: 'err',
        text:
          language === 'om'
            ? 'Darbiinsa barattootaa galmeessuun hin danda’amne. Eeyyama kee mirkaneessi.'
            : 'Unable to promote students. Please check your permissions.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const srcName = sortedClasses.find((c) => c.id === effectiveSourceId)?.name || effectiveSourceId;
    const header = 'Roll No,Student Name,Current Grade,Subjects,Average %,Recommendation\n';
    const rows = candidates
      .map(
        (c) =>
          `"${c.rollNo}","${c.fullName.replace(/"/g, '""')}","${srcName}",${c.subjectCount},${c.averagePct !== null ? c.averagePct.toFixed(1) + '%' : 'N/A'},${c.recommended}`
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Gefersa_Promotion_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-4">
      <div className="bg-white border border-[#e2e8e5] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <GraduationCap className="w-5 h-5 text-[#0d7c66] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-[#0b3936] font-heading">
                {language === 'om'
                  ? 'Darbiinsa Kutaa Barattootaa (KG-1 → Grade 8)'
                  : 'End-of-Year Student Promotion Tool'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {language === 'om'
                  ? 'Aveerejjii qabxii irratti hundaa’uun barattoota darban gara kutaa itti aanutti tokkichumaan dabarsi.'
                  : 'Automatically evaluates marks averages against the pass mark and promotes selected students to the next grade.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#dce4e0] rounded-lg text-[#0b3936] hover:bg-[#f6f8f7]"
          >
            <Download className="w-3.5 h-3.5" />
            {language === 'om' ? 'CSV Buufadhu' : 'Export CSV'}
          </button>
        </div>

        {banner && (
          <div
            className={`p-3 rounded-lg text-xs font-medium border flex items-center justify-between ${
              banner.type === 'ok'
                ? 'bg-[#e8f5f1] border-[#b9ddd2] text-[#0b5546]'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            <span>{banner.text}</span>
            <button type="button" onClick={() => setBanner(null)} className="font-bold px-1">
              ×
            </button>
          </div>
        )}

        {/* Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end bg-[#f6f8f7] border border-[#dce4e0] rounded-xl p-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {language === 'om' ? 'Kutaa Ammaa (From)' : 'Current Grade (From)'}
            </label>
            <select
              value={effectiveSourceId}
              onChange={(e) => handleSourceChange(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
            >
              {sortedClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {language === 'om' ? 'Kutaa Itti Aanu (To)' : 'Destination Grade (To)'}
            </label>
            <select
              value={effectiveTargetId}
              onChange={(e) => setTargetClassId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
            >
              <option value="">
                {language === 'om' ? 'Kutaa filadhu...' : 'Select destination grade...'}
              </option>
              {sortedClasses
                .filter((c) => c.id !== effectiveSourceId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {language === 'om' ? 'Daangaa Darbiinsaa (%)' : 'Passing Threshold (%)'}
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={passMark}
              onChange={(e) => setPassMark(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
              className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white tabular-nums"
            />
          </div>
          <button
            type="button"
            disabled={saving || selectedIds.length === 0 || !effectiveTargetId}
            onClick={handlePromoteSelected}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-sm font-semibold rounded-lg hover:bg-[#0a6351] disabled:opacity-50 whitespace-nowrap"
          >
            <ArrowRight className="w-4 h-4" />
            {saving
              ? language === 'om'
                ? 'Dabaramaa...'
                : 'Promoting...'
              : language === 'om'
                ? `Dabarsi (${selectedIds.length})`
                : `Promote (${selectedIds.length})`}
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="p-3 rounded-lg border border-[#dce4e0] bg-white">
            <div className="text-[11px] font-semibold uppercase text-slate-500">
              {language === 'om' ? 'Barattoota Kutaa' : 'Total in Grade'}
            </div>
            <div className="text-xl font-bold text-[#0b3936] tabular-nums mt-0.5">
              {candidates.length}
            </div>
          </div>
          <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50">
            <div className="text-[11px] font-semibold uppercase text-emerald-700">
              {language === 'om' ? 'Kan Darban' : 'Eligible to Promote'}
            </div>
            <div className="text-xl font-bold text-emerald-800 tabular-nums mt-0.5">
              {passingCount}
            </div>
          </div>
          <div className="p-3 rounded-lg border border-amber-200 bg-amber-50">
            <div className="text-[11px] font-semibold uppercase text-amber-800">
              {language === 'om' ? 'Kan Irra Deebi’an / Qabxii Hin Qabne' : 'Retain / No Marks'}
            </div>
            <div className="text-xl font-bold text-amber-900 tabular-nums mt-0.5">
              {retainCount}
            </div>
          </div>
        </div>

        {/* Selection Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={selectAllPassing}
              className="px-3 py-1.5 rounded-lg bg-[#e8f5f1] text-[#0b5546] font-semibold hover:bg-[#d5ede5]"
            >
              {language === 'om' ? 'Kan Darban Hunda Filadhu' : 'Select All Passing'}
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="px-3 py-1.5 rounded-lg border border-[#dce4e0] text-slate-600 font-medium hover:bg-[#f6f8f7]"
            >
              {language === 'om' ? 'Filannoo Haqi' : 'Clear Selection'}
            </button>
          </div>
          <span className="text-slate-500 inline-flex items-center gap-1 tabular-nums">
            <Users className="w-3.5 h-3.5" />
            {selectedIds.length} {language === 'om' ? 'filatamaniiru' : 'selected'}
          </span>
        </div>

        {/* Table */}
        <div className="overflow-x-auto border border-[#e2e8e5] rounded-xl">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-[#e2e8e5] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3 w-10">✓</th>
                <th className="py-2.5 px-3">{language === 'om' ? 'Barataa' : 'Student'}</th>
                <th className="py-2.5 px-3">{language === 'om' ? 'ID' : 'Roll No'}</th>
                <th className="py-2.5 px-3 text-right">{language === 'om' ? 'Gosa' : 'Subjects'}</th>
                <th className="py-2.5 px-3 text-right">{language === 'om' ? 'Aveerejjii' : 'Average %'}</th>
                <th className="py-2.5 px-3">{language === 'om' ? 'Murtii' : 'Recommendation'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {candidates.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 text-xs">
                    {language === 'om'
                      ? 'Kutaa kana keessa barattoonni galmaa’an hin jiran.'
                      : 'No students enrolled in this grade.'}
                  </td>
                </tr>
              ) : (
                candidates.map((row) => {
                  const checked = selectedIds.includes(row.studentId);
                  return (
                    <tr
                      key={row.studentId}
                      onClick={() => toggleStudent(row.studentId)}
                      className={`cursor-pointer ${checked ? 'bg-[#e8f5f1]/60' : 'hover:bg-[#f6f8f7]'}`}
                    >
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {}}
                          className="accent-[#0d7c66] w-4 h-4"
                        />
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#0f2422]">{row.fullName}</td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-600">
                        {row.rollNo || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">
                        {row.subjectCount}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold text-[#0b3936]">
                        {row.averagePct !== null ? `${row.averagePct.toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-semibold">
                        {row.recommended === 'promote' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {language === 'om' ? 'Darbisi' : 'Promote'}
                          </span>
                        ) : row.recommended === 'graduate' ? (
                          <span className="inline-flex items-center gap-1 text-[#0b3936]">
                            <GraduationCap className="w-3.5 h-3.5" />
                            {language === 'om' ? 'Eebbisi (Grade 8)' : 'Ready to Graduate'}
                          </span>
                        ) : (
                          <span className="text-amber-700">
                            {row.averagePct === null
                              ? language === 'om'
                                ? 'Qabxiin hin galmoofne'
                                : 'No Marks Yet'
                              : language === 'om'
                                ? 'Irra Deebisi'
                                : 'Retain'}
                          </span>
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
    </section>
  );
}
