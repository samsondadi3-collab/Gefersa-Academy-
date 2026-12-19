import React, { useMemo, useState } from 'react';
import { CalendarClock, Download, Plus, Printer, Trash2, X } from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatEthiopianDate } from '../../lib/ethiopianCalendar';
import { downloadExcelWorkbook } from '../../lib/excelTemplates';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';

const EXS_PREFIX = '[EXS] ';

interface ExamSchedulePayload {
  examName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  room: string;
  invigilator: string;
}

function toEthLocalTime(hhmm: string): string {
  const parts = hhmm.split(':');
  if (parts.length !== 2) return hhmm;
  const h = Number(parts[0]);
  const m = parts[1];
  if (Number.isNaN(h)) return hhmm;
  const ethHour = ((h + 6) % 12) || 12;
  const period = h >= 6 && h < 18 ? 'Guyyaa' : 'Galgala/Halkan';
  return `${ethHour}:${m} (${period})`;
}

export function ExamSchedulePanel() {
  const { user, userProfile, effectiveRole, language, settings } = useAuth();
  const { documents, classes, subjects, teachers, exams } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';
  const schoolName = settings?.schoolName || 'Gefersa Academy';

  const [classFilter, setClassFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    examName: exams[0]?.name || 'Mid Exam',
    classId: classes[0]?.id || '',
    subjectName: '',
    examDate: new Date().toISOString().slice(0, 10),
    startTime: '08:30',
    endTime: '10:00',
    room: 'Room A',
    invigilator: teachers[0]?.fullName || '',
  });

  const entries = useMemo(() => {
    return documents
      .filter((d) => d.title.startsWith(EXS_PREFIX))
      .map((d) => {
        let meta: Partial<ExamSchedulePayload> = {};
        try {
          meta = JSON.parse(d.contentBody || '{}') as Partial<ExamSchedulePayload>;
        } catch {
          meta = {};
        }
        return {
          id: d.id,
          classId: d.classId || '',
          className: d.className || d.classId || '',
          subjectName: d.subjectName || d.title.slice(EXS_PREFIX.length),
          examName: meta.examName || 'Exam',
          examDate: meta.examDate || '',
          startTime: meta.startTime || '',
          endTime: meta.endTime || '',
          room: meta.room || '',
          invigilator: meta.invigilator || '',
        };
      })
      .filter((e) => classFilter === 'all' || e.classId === classFilter)
      .sort((a, b) => `${a.examDate} ${a.startTime}`.localeCompare(`${b.examDate} ${b.startTime}`));
  }, [documents, classFilter]);

  const classSubjects = useMemo(
    () => subjects.filter((s) => s.classId === form.classId),
    [subjects, form.classId]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canEdit) return;
    setSaving(true);
    try {
      const cls = classes.find((c) => c.id === form.classId);
      const payload: ExamSchedulePayload = {
        examName: form.examName.trim(),
        examDate: form.examDate,
        startTime: form.startTime,
        endTime: form.endTime,
        room: form.room.trim(),
        invigilator: form.invigilator.trim(),
      };
      await setDoc(doc(db, 'documents', generateDocId('exs')), {
        title: `${EXS_PREFIX}${form.examName} - ${form.subjectName}`.slice(0, 140),
        category: 'Form',
        classId: cls?.id || '',
        className: cls?.name || '',
        subjectName: form.subjectName.trim().slice(0, 100),
        description: `${payload.examDate} · ${payload.startTime}-${payload.endTime} · ${payload.room}`.slice(0, 600),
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
    try {
      await deleteDoc(doc(db, 'documents', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `documents/${id}`);
    }
  };

  const handleExportExcel = () => {
    downloadExcelWorkbook({
      filename: `Gefersa_Exam_Schedule_${new Date().toISOString().slice(0, 10)}.xls`,
      sheetName: 'Exam Schedule',
      title: `${schoolName} — Exam Schedule & Invigilation Roster`,
      headers: ['Exam', 'Grade', 'Subject', 'Date (GC)', 'Date (EC)', 'Time (24h)', 'Time (Ethiopia)', 'Room', 'Invigilator'],
      rows: entries.map((e) => [
        e.examName,
        e.className,
        e.subjectName,
        e.examDate,
        e.examDate ? formatEthiopianDate(e.examDate, language, false) : '',
        `${e.startTime} - ${e.endTime}`,
        `${toEthLocalTime(e.startTime)}`,
        e.room,
        e.invigilator,
      ]),
    });
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#e2e8e5] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-[#0d7c66]" />
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
          >
            <option value="all">{language === 'om' ? 'Kutaa Hunda' : 'All Grades'}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#dce4e0] text-[#0b3936] rounded-lg hover:bg-[#f6f8f7]"
          >
            <Download className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#dce4e0] text-[#0b3936] rounded-lg hover:bg-[#f6f8f7]"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0d7c66] text-white rounded-lg hover:bg-[#0a6351]"
            >
              <Plus className="w-3.5 h-3.5" />
              {language === 'om' ? 'Gabatee Dabali' : 'Add Session'}
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden print-reset">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-[#e2e8e5] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">{language === 'om' ? 'Qormaata & Gosa' : 'Exam & Subject'}</th>
                <th className="py-3 px-4">{language === 'om' ? 'Kutaa' : 'Grade'}</th>
                <th className="py-3 px-4">{language === 'om' ? 'Guyyaa (Itoophiyaa / GC)' : 'Date (EC / GC)'}</th>
                <th className="py-3 px-4">{language === 'om' ? 'Sa’aatii' : 'Time (Local)'}</th>
                <th className="py-3 px-4">{language === 'om' ? 'Kutaa & To’ataa' : 'Room & Invigilator'}</th>
                {canEdit && <th className="py-3 px-4 text-right no-print">{language === 'om' ? 'Gocha' : 'Actions'}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 6 : 5} className="py-10 text-center text-slate-500 text-xs">
                    {language === 'om'
                      ? 'Gabateen qormaataa kanaan dura hin qophoofne.'
                      : 'No exam schedule sessions added yet.'}
                  </td>
                </tr>
              ) : (
                entries.map((row) => (
                  <tr key={row.id} className="hover:bg-[#f6f8f7]">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0f2422]">{row.subjectName}</div>
                      <div className="text-xs text-[#0d7c66] font-medium">{row.examName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{row.className}</td>
                    <td className="py-3 px-4 text-xs tabular-nums">
                      <div className="font-semibold text-[#0b3936]">
                        {row.examDate ? formatEthiopianDate(row.examDate, language, false) : '—'}
                      </div>
                      <div className="text-slate-500">{row.examDate}</div>
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums">
                      <div className="font-semibold text-slate-800">{toEthLocalTime(row.startTime)}</div>
                      <div className="text-slate-500">
                        {row.startTime} – {row.endTime}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-semibold text-slate-800">{row.room || '—'}</div>
                      <div className="text-slate-500">{row.invigilator || '—'}</div>
                    </td>
                    {canEdit && (
                      <td className="py-3 px-4 text-right no-print">
                        <button
                          type="button"
                          onClick={() => handleDelete(row.id)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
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
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#0b3936] font-heading">
                {language === 'om' ? 'Gabatee Qormaataa Dabali' : 'Add Exam Session & Invigilator'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Maqaa Qormaataa *' : 'Exam Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={form.examName}
                    onChange={(e) => setForm({ ...form, examName: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Kutaa *' : 'Grade *'}
                  </label>
                  <select
                    required
                    value={form.classId}
                    onChange={(e) => setForm({ ...form, classId: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="">Select class...</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {language === 'om' ? 'Gosa Barnootaa *' : 'Subject *'}
                </label>
                <input
                  type="text"
                  list="exs-subject-list"
                  required
                  value={form.subjectName}
                  onChange={(e) => setForm({ ...form, subjectName: e.target.value })}
                  placeholder="e.g., Mathematics"
                  className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                />
                <datalist id="exs-subject-list">
                  {classSubjects.map((s) => (
                    <option key={s.id} value={s.name} />
                  ))}
                </datalist>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Guyyaa *' : 'Date *'}
                  </label>
                  <input
                    type="date"
                    required
                    value={form.examDate}
                    onChange={(e) => setForm({ ...form, examDate: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Jalqaba' : 'Start'}
                  </label>
                  <input
                    type="time"
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Xumura' : 'End'}
                  </label>
                  <input
                    type="time"
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Kutaa Qormaataa / Room' : 'Exam Hall / Room'}
                  </label>
                  <input
                    type="text"
                    value={form.room}
                    onChange={(e) => setForm({ ...form, room: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Barsiisaa To’atu' : 'Invigilator'}
                  </label>
                  <select
                    value={form.invigilator}
                    onChange={(e) => setForm({ ...form, invigilator: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="">Unassigned</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.fullName}>
                        {t.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  {language === 'om' ? 'Haqi' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold bg-[#0d7c66] text-white rounded-lg"
                >
                  {saving ? '...' : language === 'om' ? 'Olkaa’i' : 'Save Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
