import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { formatEthiopianDate } from '../../lib/ethiopianCalendar';
import { downloadExcelWorkbook } from '../../lib/excelTemplates';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';

interface BackupPreview {
  fileName: string;
  schoolName: string;
  academicYear: string;
  exportedAt: string;
  counts: Array<{ label: string; count: number }>;
  error?: string;
}

export function SchoolBackupPanel() {
  const { effectiveRole, language, settings } = useAuth();
  const data = useSchoolData();
  const isOm = language === 'om';
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const collections = useMemo(
    () => [
      { key: 'classes', label: isOm ? 'Kutaawwan' : 'Classes', items: data.classes },
      { key: 'subjects', label: isOm ? 'Gosa Barnootaa' : 'Subjects', items: data.subjects },
      { key: 'students', label: isOm ? 'Barattoota' : 'Students', items: data.students },
      { key: 'teachers', label: isOm ? 'Barsiisota' : 'Teachers', items: data.teachers },
      { key: 'exams', label: isOm ? 'Qormaatawwan' : 'Exams', items: data.exams },
      { key: 'marks', label: isOm ? 'Qabxiiwwan' : 'Marks', items: data.marks },
      { key: 'attendance', label: isOm ? 'Hordoffii' : 'Attendance', items: data.attendance },
      { key: 'payments', label: isOm ? 'Kaffaltii' : 'Fee Payments', items: data.payments },
      { key: 'financeTransactions', label: isOm ? 'Galii, Baasii & Mindaa' : 'Finance & Payroll', items: data.financeTransactions },
      { key: 'bankAccounts', label: isOm ? 'Herrega Baankii' : 'Bank Accounts', items: data.bankAccounts },
      { key: 'documents', label: isOm ? 'Maatiriyaalii & Galmeewwan' : 'Documents & Logs', items: data.documents },
      { key: 'timetable', label: isOm ? 'Sagantaa' : 'Timetable', items: data.timetable },
      { key: 'events', label: isOm ? 'Qophiiwwan' : 'Events', items: data.events },
      { key: 'notifications', label: isOm ? 'Beeksisa & SMS' : 'Notifications & SMS', items: data.notifications },
      { key: 'transport', label: isOm ? 'Geejjiba' : 'Transport', items: data.transport },
      { key: 'leaves', label: isOm ? 'Boqonnaa' : 'Leave Calendar', items: data.leaves },
      { key: 'registrationRequests', label: isOm ? 'Gaaffii Galmee' : 'Admissions', items: data.registrationRequests },
      { key: 'idCardRequests', label: isOm ? 'Gaaffii ID' : 'ID Card Requests', items: data.idCardRequests },
      { key: 'posts', label: isOm ? 'Marii Hawaasaa' : 'Community Posts', items: data.posts },
      { key: 'workingHours', label: isOm ? 'Sa’aatii Barnootaa' : 'Class Hours', items: data.workingHours },
      { key: 'teacherSubmissions', label: isOm ? 'Gabaasa Barsiisotaa' : 'Staff Submissions', items: data.teacherSubmissions },
    ],
    [data, isOm]
  );

  if (effectiveRole !== 'admin') return null;

  const totalRecords = collections.reduce((sum, c) => sum + c.items.length, 0);

  const handleExportJson = () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const snapshot = {
      schemaVersion: '1.0',
      schoolName: settings?.schoolName || 'Gefersa Academy',
      academicYear: settings?.academicYear || '2026–27',
      exportedAt: new Date().toISOString(),
      ethiopianDate: formatEthiopianDate(todayIso, language, false),
      totalRecords,
      settings: settings || null,
      collections: Object.fromEntries(collections.map((c) => [c.key, c.items])),
    };

    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Gefersa_Academy_Backup_${todayIso}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setBanner(
      isOm
        ? `Backup guutuun (${totalRecords} galmee) milkaa’inaan bu’eera.`
        : `Full backup snapshot (${totalRecords} records) exported successfully.`
    );
  };

  const handleExportSummaryExcel = () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    downloadExcelWorkbook({
      filename: `Gefersa_Academy_Archive_Summary_${todayIso}.xls`,
      sheetName: 'School Backup Summary',
      title: `${settings?.schoolName || 'Gefersa Academy'} — Archive Summary`,
      subtitle: `Academic Year: ${settings?.academicYear || '2026–27'} | Exported: ${todayIso}`,
      headers: ['Collection Key', 'Section', 'Record Count'],
      rows: collections.map((c) => [c.key, c.label, c.items.length]),
    });
  };

  const handleVerifyFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        schoolName?: string;
        academicYear?: string;
        exportedAt?: string;
        collections?: Record<string, unknown>;
      };
      if (!parsed || typeof parsed !== 'object' || !parsed.collections) {
        setPreview({
          fileName: file.name,
          schoolName: '',
          academicYear: '',
          exportedAt: '',
          counts: [],
          error: isOm
            ? 'Faayiliin kun bifa Backup sirrii hin qabu.'
            : 'Invalid backup JSON format (missing collections object).',
        });
        return;
      }
      const counts = Object.entries(parsed.collections).map(([label, val]) => ({
        label,
        count: Array.isArray(val) ? val.length : 0,
      }));
      setPreview({
        fileName: file.name,
        schoolName: parsed.schoolName || 'Unknown',
        academicYear: parsed.academicYear || '—',
        exportedAt: parsed.exportedAt ? parsed.exportedAt.slice(0, 19).replace('T', ' ') : '—',
        counts,
      });
    } catch {
      setPreview({
        fileName: file.name,
        schoolName: '',
        academicYear: '',
        exportedAt: '',
        counts: [],
        error: isOm
          ? 'Faayila JSON dubbisuun hin danda’amne.'
          : 'Could not parse JSON backup file.',
      });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="bg-white border border-[#dce4e0] rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2 text-[#0b3936]">
            <Database className="w-4 h-4 text-[#0d7c66]" />
            <h3 className="text-base font-bold font-heading">
              {isOm ? 'Backup Mana Barumsaa Guutuu' : 'Full School Backup & Archive Export'}
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {isOm
              ? 'Galmeewwan barattootaa, qabxii, kaffaltii, mindaa fi ragaalee hunda faayila JSON ykn Excel keessatti olkaa’i.'
              : 'Download a complete read-only JSON snapshot or Excel summary archive of all live school collections.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0b3936] text-white rounded-lg hover:bg-[#0d7c66] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isOm ? 'Backup JSON Buusi' : 'Export Full JSON'}
          </button>
          <button
            type="button"
            onClick={handleExportSummaryExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#dce4e0] text-[#0b3936] rounded-lg hover:bg-[#f6f8f7] cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {isOm ? 'Cuunfaa Excel' : 'Excel Summary'}
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#dce4e0] text-slate-700 rounded-lg hover:bg-[#f6f8f7] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            {isOm ? 'Backup Mirkaneessi' : 'Verify Backup File'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={handleVerifyFile}
            className="hidden"
          />
        </div>
      </div>

      {banner && (
        <div className="p-3 rounded-lg bg-[#e8f5f1] border border-[#b9ddd2] text-xs text-[#0b5546] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
        {collections.map((c) => (
          <div
            key={c.key}
            className="bg-[#f6f8f7] border border-[#e2e8e5] rounded-lg px-3 py-2 flex items-center justify-between gap-2"
          >
            <span className="text-xs text-slate-700 truncate">{c.label}</span>
            <span className="text-xs font-bold text-[#0b3936] tabular-nums">{c.items.length}</span>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#0d7c66]" />
          {isOm
            ? 'Bulchiinsa (Admin) qofaaf — Faayilli kun daataa live hin balleessu.'
            : 'Admin-only archive — Verification is strictly read-only and never overwrites live data.'}
        </span>
        <span className="font-bold text-[#0b3936] tabular-nums">
          {isOm ? 'Waliigala:' : 'Total:'} {totalRecords}
        </span>
      </div>

      {preview && (
        <div
          className={`rounded-xl border p-4 space-y-2 ${
            preview.error ? 'bg-rose-50 border-rose-200' : 'bg-[#f6f8f7] border-[#b9ddd2]'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span className={preview.error ? 'text-rose-700' : 'text-[#0b5546]'}>
              {preview.fileName}
            </span>
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              ×
            </button>
          </div>
          {preview.error ? (
            <p className="text-xs text-rose-700">{preview.error}</p>
          ) : (
            <>
              <p className="text-xs text-slate-600">
                {preview.schoolName} · {preview.academicYear} · {preview.exportedAt}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {preview.counts.map((item) => (
                  <span
                    key={item.label}
                    className="px-2 py-0.5 text-[11px] bg-white border border-[#dce4e0] rounded tabular-nums text-slate-700"
                  >
                    {item.label}: <strong>{item.count}</strong>
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
