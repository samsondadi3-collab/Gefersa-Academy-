import React, { useMemo, useState } from 'react';
import { CheckCircle2, Printer, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { formatEthiopianDate } from '../../lib/ethiopianCalendar';
import { isSafeImageDataUrl } from '../../lib/imageUtils';
import { LOGO_ASSET_PATH, type Exam } from '../../types/school';

const EXS_PREFIX = '[EXS] ';

interface ExamScheduleEntry {
  examName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  room: string;
  invigilator: string;
}

export function ExamAdmitCardModal({
  exam,
  onClose,
}: {
  exam: Exam;
  onClose: () => void;
}) {
  const { language, settings } = useAuth();
  const { students, payments, documents } = useSchoolData();
  const schoolName = settings?.schoolName || 'Gefersa Academy';

  const [onlyCleared, setOnlyCleared] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState('Room A');

  const classStudents = useMemo(() => {
    const list = students.filter((s) => s.classId === exam.classId);
    if (!onlyCleared) return list;
    return list.filter((st) => {
      const stPays = payments.filter((p) => p.studentId === st.id);
      if (stPays.length === 0) return true;
      return stPays.every((p) => p.status === 'paid');
    });
  }, [students, payments, exam.classId, onlyCleared]);

  const scheduleRows = useMemo(() => {
    return documents
      .filter((d) => d.title.startsWith(EXS_PREFIX) && d.classId === exam.classId)
      .map((d) => {
        try {
          const parsed = JSON.parse(d.contentBody || '{}') as ExamScheduleEntry;
          return {
            subjectName: d.subjectName || d.title.slice(EXS_PREFIX.length),
            examDate: parsed.examDate || exam.startDate,
            startTime: parsed.startTime || '08:30',
            endTime: parsed.endTime || '10:00',
            room: parsed.room || selectedRoom,
          };
        } catch {
          return null;
        }
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => a.examDate.localeCompare(b.examDate));
  }, [documents, exam.classId, exam.startDate, selectedRoom]);

  const getFeeClearance = (studentId: string) => {
    const stPays = payments.filter((p) => p.studentId === studentId);
    if (stPays.length === 0) return 'unrecorded';
    const hasUnpaid = stPays.some((p) => p.status !== 'paid');
    return hasUnpaid ? 'due' : 'cleared';
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-[#dce4e0] overflow-hidden my-auto">
        <div className="px-5 py-3.5 bg-[#0b3936] text-white flex flex-wrap items-center justify-between gap-3 no-print">
          <div>
            <h3 className="text-sm font-bold font-heading">
              {language === 'om'
                ? `Kaardii Eeyyama Qormaataa (Admit Cards) — ${exam.name}`
                : `Exam Admit Cards (Hall Tickets) — ${exam.name}`}
            </h3>
            <p className="text-[11px] text-emerald-100/80">
              {exam.className || exam.classId} · {classStudents.length}{' '}
              {language === 'om' ? 'barattoota' : 'students'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={selectedRoom}
              onChange={(e) => setSelectedRoom(e.target.value)}
              placeholder="Hall / Room"
              className="px-2.5 py-1 text-xs rounded-lg text-slate-900 bg-white w-28"
            />
            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={onlyCleared}
                onChange={(e) => setOnlyCleared(e.target.checked)}
                className="accent-[#6ee7b7]"
              />
              {language === 'om' ? 'Kaffaltii Xumuran Qofa' : 'Fee Cleared Only'}
            </label>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#10947a]"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4
            </button>
            <button type="button" onClick={onClose} className="p-1 text-emerald-100 hover:bg-white/10 rounded-lg">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 max-h-[78vh] overflow-y-auto print:max-h-none print:overflow-visible print-reset">
          {classStudents.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              {language === 'om'
                ? 'Barattoonni ulaagaa kana guutan kutaa kana keessatti hin argamne.'
                : 'No students match the selected filter for this exam.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5">
              {classStudents.map((st) => {
                const clearance = getFeeClearance(st.id);
                return (
                  <div
                    key={st.id}
                    className="border-2 border-[#0b3936] rounded-xl p-4 sm:p-5 bg-white break-inside-avoid space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3 border-b border-[#0d7c66] pb-3">
                      <div className="flex items-center gap-3">
                        <img src={LOGO_ASSET_PATH} alt={schoolName} className="h-11 w-auto object-contain" />
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#0d7c66]">
                            {schoolName}
                          </div>
                          <h4 className="text-sm sm:text-base font-extrabold text-[#0b3936]">
                            {language === 'om'
                              ? 'KAARDII EEYYAMA QORMAATAA'
                              : 'EXAM ADMIT CARD / HALL TICKET'}
                          </h4>
                          <div className="text-[11px] text-slate-600">
                            {exam.name} · {formatEthiopianDate(exam.startDate, language, false)}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded border ${
                          clearance === 'cleared'
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : clearance === 'due'
                              ? 'bg-amber-50 border-amber-300 text-amber-800'
                              : 'bg-slate-50 border-slate-300 text-slate-700'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {clearance === 'cleared'
                          ? language === 'om'
                            ? 'Kaffaltiin Qulqulluu'
                            : 'Fee Cleared'
                          : clearance === 'due'
                            ? language === 'om'
                              ? 'Kaffaltiin Hafeera'
                              : 'Fee Balance Due'
                            : language === 'om'
                              ? 'Eeyyama Waajjiraa'
                              : 'Office Check'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs flex-1">
                        <div>
                          <div className="text-[10px] text-slate-500 uppercase font-semibold">
                            {language === 'om' ? 'Maqaa' : 'Student'}
                          </div>
                          <div className="font-bold text-[#0f2422]">{st.fullName}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 uppercase font-semibold">ID / Roll No</div>
                          <div className="font-mono font-bold text-[#0b3936]">{st.rollNo}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 uppercase font-semibold">
                            {language === 'om' ? 'Kutaa' : 'Grade'}
                          </div>
                          <div className="font-semibold">{exam.className || st.className}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 uppercase font-semibold">
                            {language === 'om' ? 'Kutaa Qormaataa' : 'Exam Hall'}
                          </div>
                          <div className="font-semibold">{selectedRoom}</div>
                        </div>
                      </div>
                      <div className="w-16 h-20 border border-[#dce4e0] rounded-lg overflow-hidden bg-slate-50 shrink-0 flex items-center justify-center text-[9px] text-slate-400">
                        {isSafeImageDataUrl(st.photoDataUrl) ? (
                          <img src={st.photoDataUrl} alt={st.fullName} className="w-full h-full object-cover" />
                        ) : (
                          <span>PHOTO</span>
                        )}
                      </div>
                    </div>

                    {scheduleRows.length > 0 && (
                      <div className="border border-[#dce4e0] rounded-lg overflow-hidden text-[11px]">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-[#f6f8f7] border-b border-[#dce4e0] text-[10px] uppercase text-slate-500">
                              <th className="py-1.5 px-2.5">{language === 'om' ? 'Gosa Barnootaa' : 'Subject'}</th>
                              <th className="py-1.5 px-2.5">{language === 'om' ? 'Guyyaa' : 'Date'}</th>
                              <th className="py-1.5 px-2.5">{language === 'om' ? 'Sa’aatii' : 'Time'}</th>
                              <th className="py-1.5 px-2.5">{language === 'om' ? 'Kutaa' : 'Room'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {scheduleRows.map((sr, i) => (
                              <tr key={`${sr.subjectName}-${i}`}>
                                <td className="py-1 px-2.5 font-semibold">{sr.subjectName}</td>
                                <td className="py-1 px-2.5 tabular-nums">{sr.examDate}</td>
                                <td className="py-1 px-2.5 tabular-nums">
                                  {sr.startTime} – {sr.endTime}
                                </td>
                                <td className="py-1 px-2.5">{sr.room}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    <div className="flex flex-wrap items-end justify-between gap-3 pt-2 border-t border-slate-100 text-[10px] text-slate-500">
                      <div className="max-w-sm">
                        {language === 'om'
                          ? 'Seera: Kaardii kana qormaata hunda irratti qabadhaa dhufaa. Daqiiqaa 15 dursanii kutaa seenaa.'
                          : 'Rule: Bring this admit card to every exam session and arrive 15 minutes early.'}
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-center">
                          <div className="w-24 border-b border-slate-400 h-6 mb-0.5" />
                          <span>{language === 'om' ? 'Reejistraara / Hogganaa' : 'Registrar / Director'}</span>
                        </div>
                        <div className="w-16 h-10 border border-dashed border-[#0d7c66]/60 rounded flex items-center justify-center text-[8px] font-bold text-[#0d7c66]">
                          STAMP
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
