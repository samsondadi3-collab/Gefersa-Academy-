import React, { useMemo, useState } from 'react';
import {
  Award,
  Download,
  MessageSquare,
  Plus,
  ShieldAlert,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatEthiopianDate } from '../../lib/ethiopianCalendar';
import { downloadExcelWorkbook } from '../../lib/excelTemplates';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';

const BEH_PREFIX = '[BEH] ';

type BehaviorKind = 'merit' | 'discipline';

interface BehaviorPayload {
  studentId: string;
  rollNo: string;
  studentName: string;
  kind: BehaviorKind;
  points: number;
  category: string;
  incidentDate: string;
  actionTaken: string;
}

const MERIT_CATEGORIES = [
  'Academic Excellence',
  'Respect & Kindness',
  'Leadership & Helping Others',
  'Cleanliness & Uniform',
  'Sports & Arts Achievement',
  'Perfect Attendance',
];

const DISCIPLINE_CATEGORIES = [
  'Late Arrival',
  'Uniform / Dress Code',
  'Incomplete Homework',
  'Classroom Disruption',
  'Disrespectful Conduct',
  'Unexcused Absence',
];

function getConductRating(netScore: number, language: 'om' | 'en') {
  if (netScore >= 10) {
    return {
      label: language === 'om' ? 'Baay’ee Gaarii (A+)' : 'Excellent (A+)',
      className: 'bg-[#e8f5f1] text-[#0b5546] border-[#b9ddd2]',
    };
  }
  if (netScore >= 3) {
    return {
      label: language === 'om' ? 'Gaarii (A)' : 'Very Good (A)',
      className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    };
  }
  if (netScore >= -2) {
    return {
      label: language === 'om' ? 'Quubsaa (B)' : 'Good (B)',
      className: 'bg-slate-100 text-slate-700 border-slate-200',
    };
  }
  return {
    label: language === 'om' ? 'Hordoffii Barbaada (C)' : 'Needs Improvement (C)',
    className: 'bg-rose-50 text-rose-800 border-rose-200',
  };
}

function cleanSmsPhone(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/[^\d+]/g, '');
}

export function BehaviorMeritModule({ globalSearch }: { globalSearch: string }) {
  const { user, userProfile, effectiveRole, language, settings } = useAuth();
  const { documents, students, classes } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';
  const isFamilyRole = effectiveRole === 'parent' || effectiveRole === 'student';
  const schoolName = settings?.schoolName || 'Gefersa Academy';
  const isOm = language === 'om';

  const [tab, setTab] = useState<'log' | 'summary'>('log');
  const [kindFilter, setKindFilter] = useState<'all' | BehaviorKind>('all');
  const [classFilter, setClassFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    studentId: '',
    kind: 'merit' as BehaviorKind,
    points: '5',
    category: MERIT_CATEGORIES[0],
    incidentDate: new Date().toISOString().slice(0, 10),
    description: '',
    actionTaken: '',
  });

  const allowedStudentIds = useMemo(
    () => new Set(students.map((s) => s.id)),
    [students]
  );

  const records = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return documents
      .filter((d) => d.title.startsWith(BEH_PREFIX))
      .map((d) => {
        let meta: Partial<BehaviorPayload> = {};
        try {
          meta = JSON.parse(d.contentBody || '{}') as Partial<BehaviorPayload>;
        } catch {
          meta = {};
        }
        const kind: BehaviorKind =
          meta.kind === 'discipline' || d.subjectName === 'Discipline' ? 'discipline' : 'merit';
        const student = students.find((s) => s.id === meta.studentId);
        return {
          id: d.id,
          studentId: meta.studentId || '',
          rollNo: meta.rollNo || student?.rollNo || '',
          studentName: meta.studentName || student?.fullName || d.title.slice(BEH_PREFIX.length),
          classId: d.classId || student?.classId || '',
          className: d.className || student?.className || '',
          parentPhone: student?.parentPhone || student?.phone || '',
          kind,
          points: Number(meta.points) || (kind === 'merit' ? 5 : 2),
          category: meta.category || (kind === 'merit' ? 'Merit' : 'Discipline'),
          incidentDate: meta.incidentDate || '',
          description: d.description || '',
          actionTaken: meta.actionTaken || '',
          authorName: d.authorName || '',
        };
      })
      .filter((r) => {
        if (isFamilyRole && !allowedStudentIds.has(r.studentId)) return false;
        if (kindFilter !== 'all' && r.kind !== kindFilter) return false;
        if (classFilter !== 'all' && r.classId !== classFilter) return false;
        if (!q) return true;
        return (
          r.studentName.toLowerCase().includes(q) ||
          r.rollNo.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.incidentDate || '').localeCompare(a.incidentDate || ''));
  }, [documents, students, globalSearch, isFamilyRole, allowedStudentIds, kindFilter, classFilter]);

  const studentSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        studentId: string;
        studentName: string;
        rollNo: string;
        className: string;
        parentPhone: string;
        meritPoints: number;
        disciplinePoints: number;
        meritCount: number;
        disciplineCount: number;
      }
    >();

    for (const r of records) {
      if (!r.studentId) continue;
      const prev = map.get(r.studentId) || {
        studentId: r.studentId,
        studentName: r.studentName,
        rollNo: r.rollNo,
        className: r.className,
        parentPhone: r.parentPhone,
        meritPoints: 0,
        disciplinePoints: 0,
        meritCount: 0,
        disciplineCount: 0,
      };
      if (r.kind === 'merit') {
        prev.meritPoints += r.points;
        prev.meritCount += 1;
      } else {
        prev.disciplinePoints += r.points;
        prev.disciplineCount += 1;
      }
      map.set(r.studentId, prev);
    }

    return Array.from(map.values())
      .map((s) => ({ ...s, netScore: s.meritPoints - s.disciplinePoints }))
      .sort((a, b) => b.netScore - a.netScore);
  }, [records]);

  const stats = useMemo(() => {
    let merits = 0;
    let discipline = 0;
    let meritPts = 0;
    let discPts = 0;
    for (const r of records) {
      if (r.kind === 'merit') {
        merits += 1;
        meritPts += r.points;
      } else {
        discipline += 1;
        discPts += r.points;
      }
    }
    return { merits, discipline, meritPts, discPts, net: meritPts - discPts };
  }, [records]);

  const openModal = (defaultKind: BehaviorKind) => {
    setForm({
      studentId: students[0]?.id || '',
      kind: defaultKind,
      points: defaultKind === 'merit' ? '5' : '2',
      category: defaultKind === 'merit' ? MERIT_CATEGORIES[0] : DISCIPLINE_CATEGORIES[0],
      incidentDate: new Date().toISOString().slice(0, 10),
      description: '',
      actionTaken: '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canEdit || !form.studentId) return;
    const student = students.find((s) => s.id === form.studentId);
    if (!student) return;

    setSaving(true);
    try {
      const points = Math.max(1, Math.min(50, Math.round(Number(form.points) || 1)));
      const payload: BehaviorPayload = {
        studentId: student.id,
        rollNo: student.rollNo || '',
        studentName: student.fullName,
        kind: form.kind,
        points,
        category: form.category.trim(),
        incidentDate: form.incidentDate,
        actionTaken: form.actionTaken.trim(),
      };
      await setDoc(doc(db, 'documents', generateDocId('beh')), {
        title: `${BEH_PREFIX}${student.fullName} - ${form.category}`.slice(0, 140),
        category: 'Form',
        classId: student.classId || '',
        className: student.className || '',
        subjectName: form.kind === 'merit' ? 'Merit' : 'Discipline',
        description: form.description.trim().slice(0, 600),
        contentBody: JSON.stringify(payload),
        authorName: (userProfile?.displayName || 'Gefersa Staff').slice(0, 120),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'documents');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!canEdit) return;
    try {
      await deleteDoc(doc(db, 'documents', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `documents/${id}`);
    }
  };

  const handleExportExcel = () => {
    downloadExcelWorkbook({
      filename: `Gefersa_Behavior_Merit_${new Date().toISOString().slice(0, 10)}.xls`,
      sheetName: 'Behavior Log',
      title: `${schoolName} — Student Behavior & Merit Log`,
      headers: ['Date (GC)', 'Date (EC)', 'Roll No', 'Student', 'Grade', 'Type', 'Category', 'Points', 'Description', 'Action Taken', 'Recorded By'],
      rows: records.map((r) => [
        r.incidentDate,
        r.incidentDate ? formatEthiopianDate(r.incidentDate, language, false) : '',
        r.rollNo,
        r.studentName,
        r.className,
        r.kind === 'merit' ? 'Merit (+)' : 'Discipline (-)',
        r.category,
        r.kind === 'merit' ? r.points : -r.points,
        r.description,
        r.actionTaken,
        r.authorName,
      ]),
    });
  };

  const buildSmsHref = (r: (typeof records)[number]) => {
    const phone = cleanSmsPhone(r.parentPhone);
    const ecDate = r.incidentDate ? formatEthiopianDate(r.incidentDate, language, false) : '';
    const body =
      r.kind === 'merit'
        ? isOm
          ? `${schoolName}: Baga gammaddan! Barataan ${r.studentName} (${r.className}) ${r.category} irratti qabxii badhaasaa +${r.points} argateera (${ecDate}).`
          : `${schoolName}: Good news! ${r.studentName} (${r.className}) earned +${r.points} merit points for ${r.category} (${r.incidentDate}).`
        : isOm
          ? `${schoolName}: Hubachiisa Naamusaa - Barataan ${r.studentName} (${r.className}) guyyaa ${ecDate}: ${r.category} (-${r.points}). ${r.actionTaken || ''}`
          : `${schoolName}: Behavior notice for ${r.studentName} (${r.className}) on ${r.incidentDate}: ${r.category} (-${r.points}). ${r.actionTaken || ''}`;
    return `sms:${phone}?body=${encodeURIComponent(body.trim())}`;
  };

  return (
    <div className="space-y-5">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>{isOm ? 'Badhaasa (+)' : 'Merit Awards'}</span>
            <Star className="w-4 h-4 text-[#0d7c66]" />
          </div>
          <div className="text-2xl font-bold text-[#0d7c66] mt-1 tabular-nums">
            +{stats.meritPts} <span className="text-xs font-medium text-slate-400">({stats.merits})</span>
          </div>
        </div>
        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>{isOm ? 'Naamusa (-)' : 'Discipline Notes'}</span>
            <ShieldAlert className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-rose-600 mt-1 tabular-nums">
            -{stats.discPts} <span className="text-xs font-medium text-slate-400">({stats.discipline})</span>
          </div>
        </div>
        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>{isOm ? 'Qabxii Qulqulluu' : 'Net Score'}</span>
            <Award className="w-4 h-4 text-[#d97706]" />
          </div>
          <div
            className={`text-2xl font-bold mt-1 tabular-nums ${
              stats.net >= 0 ? 'text-[#0b3936]' : 'text-rose-600'
            }`}
          >
            {stats.net >= 0 ? `+${stats.net}` : stats.net}
          </div>
        </div>
        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            {isOm ? 'Barattoota Galmaa’an' : 'Students Logged'}
          </div>
          <div className="text-2xl font-bold text-[#0f2422] mt-1 tabular-nums">
            {studentSummaries.length}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white border border-[#dce4e0] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-[#f6f8f7] border border-[#dce4e0] rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setTab('log')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                tab === 'log' ? 'bg-[#0b3936] text-white' : 'text-slate-600'
              }`}
            >
              {isOm ? 'Galmee Hunda' : 'Activity Log'}
            </button>
            <button
              type="button"
              onClick={() => setTab('summary')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                tab === 'summary' ? 'bg-[#0b3936] text-white' : 'text-slate-600'
              }`}
            >
              {isOm ? 'Cuunfaa Naamusaa' : 'Conduct Summary'}
            </button>
          </div>

          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as 'all' | BehaviorKind)}
            className="px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
          >
            <option value="all">{isOm ? 'Gosa Hunda' : 'All Entries'}</option>
            <option value="merit">{isOm ? 'Badhaasa (+)' : 'Merits (+)'}</option>
            <option value="discipline">{isOm ? 'Naamusa (-)' : 'Discipline (-)'}</option>
          </select>

          {!isFamilyRole && (
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
            >
              <option value="all">{isOm ? 'Kutaa Hunda' : 'All Grades'}</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#dce4e0] text-[#0b3936] rounded-lg hover:bg-[#f6f8f7] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Excel
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => openModal('merit')}
                disabled={students.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0d7c66] text-white rounded-lg hover:bg-[#0a6351] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {isOm ? 'Badhaasa (+)' : 'Add Merit'}
              </button>
              <button
                type="button"
                onClick={() => openModal('discipline')}
                disabled={students.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-rose-600 text-white rounded-lg hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {isOm ? 'Naamusa (-)' : 'Add Note'}
              </button>
            </>
          )}
        </div>
      </div>

      {tab === 'log' ? (
        <div className="bg-white border border-[#dce4e0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-[#dce4e0] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">{isOm ? 'Guyyaa' : 'Date'}</th>
                  <th className="py-3 px-4">{isOm ? 'Barataa & Kutaa' : 'Student & Grade'}</th>
                  <th className="py-3 px-4">{isOm ? 'Gosa & Qabxii' : 'Type & Points'}</th>
                  <th className="py-3 px-4">{isOm ? 'Ibsa & Tarkaanfii' : 'Details & Action'}</th>
                  <th className="py-3 px-4 text-right">{isOm ? 'Gocha' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-xs text-slate-500">
                      {isOm
                        ? 'Galmeen naamusa ykn badhaasaa kanaan dura hin jiru.'
                        : 'No behavior or merit records found.'}
                    </td>
                  </tr>
                ) : (
                  records.map((r) => (
                    <tr key={r.id} className="hover:bg-[#f6f8f7]">
                      <td className="py-3 px-4 text-xs tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-[#0b3936]">
                          {r.incidentDate ? formatEthiopianDate(r.incidentDate, language, false) : '—'}
                        </div>
                        <div className="text-slate-400">{r.incidentDate}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0f2422]">{r.studentName}</div>
                        <div className="text-xs text-slate-500">
                          {r.className} {r.rollNo ? `· ${r.rollNo}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold border tabular-nums ${
                            r.kind === 'merit'
                              ? 'bg-[#e8f5f1] text-[#0b5546] border-[#b9ddd2]'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {r.kind === 'merit' ? `+${r.points}` : `-${r.points}`}
                        </span>
                        <div className="text-xs text-slate-600 mt-1">{r.category}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 max-w-xs">
                        <div>{r.description || '—'}</div>
                        {r.actionTaken && (
                          <div className="text-[11px] text-[#0d7c66] mt-0.5 font-medium">
                            {isOm ? 'Tarkaanfii:' : 'Action:'} {r.actionTaken}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canEdit && r.parentPhone && (
                            <a
                              href={buildSmsHref(r)}
                              title={isOm ? 'SMS Maatiif Ergi' : 'Send Parent SMS'}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[#e8f5f1] text-[#0b5546] border border-[#b9ddd2] rounded-lg hover:bg-[#d5ece5]"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              SMS
                            </a>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleDelete(r.id)}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#dce4e0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-[#dce4e0] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">{isOm ? 'Barataa' : 'Student'}</th>
                  <th className="py-3 px-4">{isOm ? 'Kutaa' : 'Grade'}</th>
                  <th className="py-3 px-4 text-right">{isOm ? 'Badhaasa (+)' : 'Merit (+)'}</th>
                  <th className="py-3 px-4 text-right">{isOm ? 'Naamusa (-)' : 'Discipline (-)'}</th>
                  <th className="py-3 px-4 text-right">{isOm ? 'Qulqulluu' : 'Net'}</th>
                  <th className="py-3 px-4">{isOm ? 'Sadarkaa Naamusaa' : 'Suggested Conduct'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {studentSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                      {isOm ? 'Ragaan cuunfaa hin jiru.' : 'No conduct summaries available yet.'}
                    </td>
                  </tr>
                ) : (
                  studentSummaries.map((s) => {
                    const rating = getConductRating(s.netScore, language);
                    return (
                      <tr key={s.studentId} className="hover:bg-[#f6f8f7]">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0f2422]">{s.studentName}</div>
                          <div className="text-xs text-slate-400">{s.rollNo}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">{s.className}</td>
                        <td className="py-3 px-4 text-right font-semibold text-[#0d7c66] tabular-nums">
                          +{s.meritPoints}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-rose-600 tabular-nums">
                          -{s.disciplinePoints}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-[#0b3936] tabular-nums">
                          {s.netScore >= 0 ? `+${s.netScore}` : s.netScore}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 text-xs font-semibold border rounded ${rating.className}`}
                          >
                            {rating.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#dce4e0] rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#0b3936] font-heading">
                {form.kind === 'merit'
                  ? isOm
                    ? 'Badhaasa Barataa Galmeessi (+)'
                    : 'Award Student Merit (+)'
                  : isOm
                    ? 'Hubachiisa Naamusaa Galmeessi (-)'
                    : 'Log Discipline Note (-)'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOm ? 'Barataa Filadhu *' : 'Student *'}
                </label>
                <select
                  required
                  value={form.studentId}
                  onChange={(e) => setForm({ ...form, studentId: e.target.value })}
                  className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg bg-white"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} — {s.className || s.classId} ({s.rollNo})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOm ? 'Gosa *' : 'Type *'}
                  </label>
                  <select
                    value={form.kind}
                    onChange={(e) => {
                      const nextKind = e.target.value as BehaviorKind;
                      setForm({
                        ...form,
                        kind: nextKind,
                        points: nextKind === 'merit' ? '5' : '2',
                        category:
                          nextKind === 'merit' ? MERIT_CATEGORIES[0] : DISCIPLINE_CATEGORIES[0],
                      });
                    }}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="merit">{isOm ? 'Badhaasa (+)' : 'Merit (+)'}</option>
                    <option value="discipline">{isOm ? 'Naamusa (-)' : 'Discipline (-)'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOm ? 'Qabxii (1–50) *' : 'Points (1–50) *'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={form.points}
                    onChange={(e) => setForm({ ...form, points: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOm ? 'Ramaddii *' : 'Category *'}
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {(form.kind === 'merit' ? MERIT_CATEGORIES : DISCIPLINE_CATEGORIES).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOm ? 'Guyyaa *' : 'Date *'}
                  </label>
                  <input
                    type="date"
                    required
                    value={form.incidentDate}
                    onChange={(e) => setForm({ ...form, incidentDate: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOm ? 'Ibsa Gabaabaa *' : 'Description *'}
                </label>
                <textarea
                  rows={2}
                  required
                  maxLength={500}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOm ? 'Tarkaanfii Fudhatame / Yaada' : 'Action Taken / Note'}
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={form.actionTaken}
                  onChange={(e) => setForm({ ...form, actionTaken: e.target.value })}
                  className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg cursor-pointer"
                >
                  {isOm ? 'Haqi' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`px-4 py-2 text-sm font-semibold text-white rounded-lg cursor-pointer ${
                    form.kind === 'merit' ? 'bg-[#0d7c66]' : 'bg-rose-600'
                  }`}
                >
                  {saving ? '...' : isOm ? 'Olkaa’i' : 'Save Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
