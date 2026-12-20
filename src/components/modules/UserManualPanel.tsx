import React from 'react';
import {
  AlertTriangle,
  Award,
  Banknote,
  BookCheck,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Database,
  Printer,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { LOGO_ASSET_PATH } from '../../types/school';

interface ManualSection {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  titleOm: string;
  titleEn: string;
  itemsOm: string[];
  itemsEn: string[];
  noteOm?: string;
  noteEn?: string;
}

const MANUAL_SECTIONS: ManualSection[] = [
  {
    id: 'setup',
    icon: ShieldCheck,
    titleOm: '1. Seensa & Qophii Jalqabaa (Admin)',
    titleEn: '1. Introduction & Initial Setup (Admin)',
    itemsOm: [
      'Kaayyoo sirnichaa: Galmee barattootaa, kaffaltii (Telebirr / CBE Birr), hordoffii, qormaata, kardii gabaasaa, mindaa hojjettootaa, kitaabotaa fi backup guutuu bakka tokkotti qindeessuu.',
      'Maqaa mana barumsaa walsimsiisi (Gefersa Academy — KG-1 hanga Kutaa 8, Burayu / Oromia).',
      'Loogoo, chaappaa, Bara Barnootaa, fi teessoo mana barumsaa Qindaa’ina Mana Barumsaa keessatti mirkaneessi.',
      'Tajaajila SMS kallattiif keys (`AFROMESSAGE_API_KEY` ykn `GEEZESMS_TOKEN`) environment variables sarvara irratti galchi.',
    ],
    itemsEn: [
      'Purpose: Unified management of KG-1 to Grade 8 admissions, fee payments (Telebirr / CBE Birr), attendance, exams, report cards, staff payroll, library/inventory, and full backups.',
      'Keep the official school name consistent (Gefersa Academy — Burayu / Oromia) across settings, reports, and receipts.',
      'Confirm logo, academic year, address, phone, and grading thresholds inside School Settings.',
      'Configure SMS gateway secrets (`AFROMESSAGE_API_KEY` or `GEEZESMS_TOKEN`) as server environment variables only.',
    ],
  },
  {
    id: 'roles',
    icon: Users,
    titleOm: '2. Gahee Fayyadamtootaa & Seensa (Roles & Login)',
    titleEn: '2. User Roles & Sign-In',
    itemsOm: [
      'Kutaa Adimiinii (Admin): To’annoo guutuu, darbiinsa kutaa, backup/verification, qindaa’ina fi eeyyama fayyadamtootaa.',
      'Faayinaansii (Finance): Nagahee, mirkaneessa kaffaltii, galii/baasii, fi mindaa & payslip (iccitii).',
      'Barsiisaa (Teacher): Qabxii, hordoffii, naamusa, hojii manaa, fi SMS (akkaataa eeyyamaa).',
      'Maatii & Barataa (Parent / Student): Kardii gabaasaa, hojii manaa, kaffaltii ofii, fi odeeffannoo barataa isaanii (dubbisuu qofa).',
      'Seensa: Google dhaan Seeni (Log In) fayyadamuun seeni; fayyadamaa haaraaf Galmaa’i (Register) cuqaasi.',
    ],
    itemsEn: [
      'Admin: Full school control, grade promotions, backups/verification, settings, and role approvals.',
      'Finance: Receipts, payment verification, income/expense ledger, and confidential staff payroll & payslips.',
      'Teacher: Marks, attendance, behavior/merits, homework, and authorized parent SMS notices.',
      'Parent / Student: Read-only access to linked students’ report cards, homework, conduct, and fee receipts.',
      'Use Sign In with Google for portal access; new accounts submit a registration request for Admin approval.',
    ],
  },
  {
    id: 'academics',
    icon: Award,
    titleOm: '3. Kardii Gabaasaa, Nagahee, Darbiinsa & Hordoffii',
    titleEn: '3. Report Cards, Receipts, Promotion & Attendance',
    itemsOm: [
      'Kardii Gabaasaa (A4 Report Card): Wiirtuu Admin & Reejistraara → Sadarkaa, Ida’ama & Sertifikettii → Barataa filadhu → Kardii cuqaasi → Print (A4). Qabxii, aveerejjii, sadarkaa, hordoffii hafuu fi naamusa (Conduct) ofumaan wal-qabsiisa.',
      'Nagahee Kaffaltii (Official Fee Receipt): Kaffaltii (Telebirr / CBE Birr / Cash) galchi, lakkoofsa addaa (GA-RCP-...) mirkaneessii A4/A5 irratti maxxansi.',
      'Darbiinsa Kutaa Ofumaa (Promotion): Wiirtuu Admin & Reejistraara → Darbiinsa Kutaa → Ulaagaa aveerejjii mirkaneessii kutaa itti aanutti (KG-1 → Grade 8) dabarsi.',
      'Hordoffii & SMS: Hordoffii Barattootaa keessatti cuunfaa ji’aa fi barattoota hafan ilaali; Excel buusi ykn lakkoofsa (+251...) irratti SMS ergi.',
      'Kitaabotaa & Qabeenya: Kitaabota ergifaman/hafan fi meeshaalee gatii (ETB) waliin galchi; gabaasa Excel baasi.',
    ],
    itemsEn: [
      'A4 Report Card: Open Admin & Registrar Hub → Ranking, Totals & Certificates → click Report Card. Automatically includes totals, average, rank, absences, and Conduct rating linked from Behavior logs.',
      'Official Fee Receipt: Record or verify Telebirr / CBE Birr / Cash payments with a unique GA-RCP-... number and print on A4/A5.',
      'Student Promotion: Open Admin & Registrar Hub → Promotion Tool, review average score thresholds, and promote eligible students to the next grade.',
      'Attendance & SMS: Track monthly summaries and repeat absences, export Excel, or trigger parent SMS alerts (+251...).',
      'Library & Inventory: Track borrowed/available books and school assets with ETB valuations and Excel exports.',
    ],
    noteOm:
      'Hubachiisa Iccitii: Kardii Eeyyama Qormaataa (Admit Card) irratti haalli kaffaltii barataa hin maxxanfamu — Admin fi Finance qofaaf iskiriinii irratti mul’ata.',
    noteEn:
      'Privacy Rule: Fee payment status is never printed on student Exam Admit Cards — it is visible exclusively to Admin & Finance on screen.',
  },
  {
    id: 'payroll',
    icon: Banknote,
    titleOm: '4. Mindaa Hojjettootaa & Payslip (Payroll)',
    titleEn: '4. Staff Payroll & Confidential Payslips',
    itemsOm: [
      'Faayinaansii → Mindaa & Payslip bani (Admin fi Finance qofaaf).',
      'Gibira PAYE Labsii No. 1395/2025 irratti hundaa’a: 0–2,000 (0%), 2,001–4,000 (15%), 4,001–7,000 (20%), 7,001–10,000 (25%), 10,001–14,000 (30%), >14,000 (35%).',
      'Sooramni mindaa bu’uuraa qofa irratti shallagama: hojjetaa 7% (PAYE booda hir’ifama) fi qooda mana barumsaa 11% (walii gala 18%, baasii addaa M/B). Liqii/advance Net Pay booda hir’ifama.',
      'Payslip (A4/A5) maxxansi ykn gabaasa Excel buusi; baasiin mindaa ofumaan gara ledger Faayinaansiitti hidhama.',
    ],
    itemsEn: [
      'Open Finance → Staff Payroll & Payslips (strictly restricted to Admin and Finance roles).',
      'PAYE follows Income Tax (Amendment) Proclamation No. 1395/2025: 0–2,000 (0%), 2,001–4,000 (15%), 4,001–7,000 (20%), 7,001–10,000 (25%), 10,001–14,000 (30%), Over 14,000 (35%).',
      'Pension is strictly on basic salary (not allowances): 7% employee (deducted post-PAYE) and 11% employer (separate school cost, 18% total). Advances/loans deduct after net pay.',
      'Print A4/A5 Payslips or export Excel; every saved payroll entry syncs directly to Finance Expenses.',
    ],
  },
  {
    id: 'exams',
    icon: CalendarClock,
    titleOm: '5. Qormaata: Gabatee & Kardii Eeyyamaa',
    titleEn: '5. Exams: Schedule, Invigilation & Admit Cards',
    itemsOm: [
      'Qormaata → Gabatee & To’ataa keessatti guyyaa, sa’aatii Itoophiyaa, kutaa fi barsiisaa eegu (invigilator) qindeessi.',
      'Qormaatawwan keessatti Kaardii Eeyyamaa (Admit Cards) suuraa barataa, ID, kutaa fi bakka chaappaa waliin maxxansi.',
      'Admin/Finance qofaaf filannoo "Kaffaltii Xumuran Qofa" iskiriinii irratti fayyadamuun ni danda’ama; waraqaan maxxanfamu garuu haala kaffaltii hin agarsiisu.',
    ],
    itemsEn: [
      'Use Exams → Schedule & Invigilation to assign Ethiopian dates, local times, exam halls, and invigilators.',
      'Click Admit Cards on any exam to print A4 hall tickets with student photo, ID/Roll No, schedule, and stamp box.',
      'Admin & Finance can privately filter by cleared fees before printing; printed cards never reveal fee balances.',
    ],
  },
  {
    id: 'behavior_homework',
    icon: BookCheck,
    titleOm: '6. Naamusa, Badhaasaa & Hojii Manaa',
    titleEn: '6. Behavior, Merits & Homework Tracker',
    itemsOm: [
      'Naamusa & Badhaasaa: Badhaasa (+) ykn hubachiisa (-) galmeessi; qabxiin Conduct ofumaan Kardii Gabaasaa irratti ni eerama.',
      'Hojii manaa ykn naamusa irratti tuqaama tokkoon SMS maatiif erguu ni dandeessa.',
      'Hojii Manaa: Mata-duree, kutaa, gosa barnootaa, guyyaa xumuraa (due date) fi barattoota galchan hordofi.',
    ],
    itemsEn: [
      'Behavior & Merit Log: Record positive merits (+) and discipline notes (-); net score auto-suggests Conduct on A4 Report Cards.',
      'Use the one-click SMS button to notify parents directly about merits or behavior notes.',
      'Homework Tracker: Post grade-level assignments with Ethiopian due dates and check off submitted students.',
    ],
  },
  {
    id: 'backup',
    icon: Database,
    titleOm: '7. Backup & Mirkaneessa Daataa',
    titleEn: '7. Full School Backup & Verification',
    itemsOm: [
      'Qindaa’ina Mana Barumsaa → Backup Mana Barumsaa Guutuu (Admin qofaaf).',
      'Faayila JSON guutuu fi cuunfaa Excel yeroo yeroon buusii bakka nageenyaa qabutti olkaa’i.',
      'Backup Mirkaneessi: Faayila JSON duraan dubbisuun lakkoofsa galmee mirkaneessa — daataa live hin balleessu.',
    ],
    itemsEn: [
      'Open School Settings → Full School Backup & Archive Export (Admin only).',
      'Download complete JSON snapshots and multi-collection Excel summary sheets regularly.',
      'Verify Backup File validates JSON structure and record counts strictly read-only without modifying live Firestore data.',
    ],
  },
  {
    id: 'troubleshooting',
    icon: AlertTriangle,
    titleOm: '8. Rakkoo Beekamaa & Furmaata',
    titleEn: '8. Common Troubleshooting',
    itemsOm: [
      'Dogoggora Build / Lint: Osoo hin maxxansin dura dogoggorri TypeScript/build hin jirre mirkaneessi.',
      'SMS hin ergamu: `AFROMESSAGE_API_KEY` ykn `GEEZESMS_TOKEN` sarvara irratti jiraachuu fi eeyyama role (Admin/Teacher) mirkaneessi.',
      'Permission denied: Fayyadamaan galmaa’uu isaa, haala account (active) fi gahee sirrii (Admin/Finance/Teacher) qabaachuu qori.',
    ],
    itemsEn: [
      'Build or Lint Errors: Always verify compilation and TypeScript checks are clean before publishing.',
      'SMS Not Sending: Confirm `AFROMESSAGE_API_KEY` or `GEEZESMS_TOKEN` is set on the server and your role is Admin or Teacher.',
      'Permission Denied: Confirm the user is signed in, active, and assigned the required role in Admissions & Roles.',
    ],
  },
];

export function UserManualPanel() {
  const { language, settings } = useAuth();
  const isOm = language === 'om';
  const schoolName = settings?.schoolName || 'Gefersa Academy';

  return (
    <div className="space-y-5 print-reset">
      {/* Manual Header */}
      <div className="bg-white border-2 border-[#0b3936] rounded-xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={LOGO_ASSET_PATH}
            alt={schoolName}
            className="h-14 w-auto object-contain shrink-0"
          />
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#0d7c66]">
              {schoolName} · KG-1 – {isOm ? 'Kutaa 8' : 'Grade 8'} · Burayu / Oromia
            </div>
            <h3 className="text-lg font-extrabold text-[#0b3936] font-heading mt-0.5">
              {isOm
                ? 'Qajeelfama Barreffamaa Guutuu (User & Admin Manual)'
                : 'Full Written User & Administration Manual'}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {isOm
                ? 'Portal · Firestore · SMS · Mindaa (7% + 11%) · Qormaata · Naamusa · Hojii Manaa · Backup'
                : 'Portal · Firestore · SMS · Payroll (7% + 11%) · Exams · Conduct · Homework · Backup'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0b3936] text-white text-xs font-semibold rounded-lg hover:bg-[#0d7c66] cursor-pointer no-print"
        >
          <Printer className="w-3.5 h-3.5" />
          {isOm ? 'Qajeelfama Maxxansi (A4)' : 'Print Manual (A4)'}
        </button>
      </div>

      {/* Sections Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {MANUAL_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const items = isOm ? sec.itemsOm : sec.itemsEn;
          const note = isOm ? sec.noteOm : sec.noteEn;
          return (
            <section
              key={sec.id}
              className="bg-white border border-[#dce4e0] rounded-xl p-5 space-y-3 break-inside-avoid"
            >
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#e8f5f1] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#0d7c66]" />
                </div>
                <h4 className="text-sm font-bold text-[#0b3936] font-heading">
                  {isOm ? sec.titleOm : sec.titleEn}
                </h4>
              </div>
              <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
                {items.map((item, idx) => (
                  <li key={idx} className="flex gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0d7c66] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              {note && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-950 leading-relaxed">
                  {note}
                </div>
              )}
            </section>
          );
        })}
      </div>

      <div className="bg-[#f6f8f7] border border-[#dce4e0] rounded-xl px-5 py-3 flex items-center justify-between text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 text-[#0d7c66]" />
          {isOm
            ? `${schoolName} — Qajeelfama Sirna Bulchiinsa Mana Barumsaa`
            : `${schoolName} — School Management System Manual`}
        </span>
        <span className="font-mono text-[11px]">KG-1 – Grade 8</span>
      </div>
    </div>
  );
}
