import React from 'react';
import { BookOpen, CreditCard, Lock, ShieldCheck, Users, X } from 'lucide-react';
import type { AppLanguage } from '../types/school';

interface PolicySectionData {
  id: 'privacy' | 'academic' | 'finance' | 'conduct';
  titleEn: string;
  titleOm: string;
  icon: React.ComponentType<{ className?: string }>;
  pointsEn: string[];
  pointsOm: string[];
}

export const CORE_SCHOOL_POLICIES: PolicySectionData[] = [
  {
    id: 'privacy',
    titleEn: '1. Privacy & Cloud Data Protection Policy',
    titleOm: '1. Imaammata Iccitii fi Eegumsa Ragaalee',
    icon: Lock,
    pointsEn: [
      'Identity & Sign-In: Gefersa Academy uses verified Google Authentication so only authorized administrators, teachers, finance staff, parents, and students can enter their respective portals.',
      'Cloud Storage: School records (admissions, KG-1 to Grade 8 class rosters, marks, attendance, payments, and study materials) are stored securely in Firebase Cloud Firestore under strict role-based security rules.',
      'Data Access Boundaries: Students and parents can only view their own grades, attendance, and fee invoices. Teachers submit marks and counts to Administration, while only authorized Admins govern roles and school-wide records.',
      'Photos & Files: Uploaded student/teacher photos and campus event images are compressed locally before saving and are never sold or shared with third-party advertisers.',
    ],
    pointsOm: [
      'Seensa Mirkanaa’aa: Gefersa Academy seensa Google mirkanaa’aa ta’e fayyadamuun bulchitoonni, barsiisonni, hojjettoonni faayinaansii, maatiin fi barattoonni kutaa isaaniif eeyyamame qofa akka seenan mirkaneessa.',
      'Kuusaa Ragaalee Duumessaa: Ragaaleen mana barumsaa (galmee KG-1 – Kutaa 8, qabxii, hordoffii, kaffaltii fi maatiriyaalii barnootaa) Firebase Cloud Firestore keessatti seera nageenyaa cimaan eegamanii kuufamu.',
      'Daangaa Iccitii: Barattoonni fi maatiin qabxii, hordoffii fi kaffaltii mataa isaanii qofa ilaalu. Gabaasni barsiisotaa gara Adimiiniitti ergama; bulchiinsa waliigalaa Adimiinota eeyyamaman qofatu to’ata.',
      'Suuraalee fi Faayiloota: Suuraaleen barattootaa, barsiisotaa fi taateewwanii mana barumsaa keessa qofaaf oolu; qaama sadaffaaf hin gurguraman ykn hin qoodaman.',
    ],
  },
  {
    id: 'academic',
    titleEn: '2. KG-1 – Grade 8 Academic & Attendance Policy',
    titleOm: '2. Seera Barnootaa fi Hordoffii (KG-1 – Kutaa 8)',
    icon: BookOpen,
    pointsEn: [
      'Primary Levels Covered: Applies across Kindergarten (KG-1, KG-2, KG-3) and Primary Grades 1 through 8.',
      'Attendance & Punctuality: Daily attendance is logged by homeroom teachers. Parents should notify the school promptly when a student is absent.',
      'Learning Materials: Grade-specific reading lessons, syllabi, and assignments uploaded to Learning Materials are for enrolled Gefersa Academy students and families.',
      'Assessment & Marks: Teachers record assessment scores accurately and submit official class counts and exam summaries to School Administration for verification.',
    ],
    pointsOm: [
      'Sadarkaalee Barnootaa: Seerri kun Keegjii (KG-1, KG-2, KG-3) fi Kutaa 1ffaa hanga 8ffaatti hojii irra oola.',
      'Hordoffii Guyyaa Guyyaa: Hordoffiin barattootaa barsiisota kutaatiin galmaa’a. Barataan yoo hafe maatiin dafee mana barumsaa beeksisuu qaba.',
      'Maatiriyaalii Barnootaa: Kitaabotaa fi barreeffamoota kutaa kutaan gadi lakkifaman barattoonni fi maatiin Gefersa Academy dubbisuuf itti fayyadamu.',
      'Qormaataa fi Qabxii: Barsiisonni qabxii sirrii galmeessanii gabaasa baay’ina barattootaa fi qabxii gara Adimiiniitti mirkaneessaaf ergu.',
    ],
  },
  {
    id: 'finance',
    titleEn: '3. Home Enrollment & Tuition Verification Policy',
    titleOm: '3. Seera Galmee Manaa fi Mirkaneessa Kaffaltii',
    icon: CreditCard,
    pointsEn: [
      'Online Registration Approval: Submitting a home enrollment form places the applicant in Pending Review until School Administration verifies the student grade or staff role.',
      'Remote Fee Payments: Families paying tuition via Telebirr, CBE Birr, Awash Birr, or Bank Transfer must enter a valid transaction reference number and date.',
      'Finance Verification: Submitted receipts remain in Pending Verification until reviewed and approved by the Finance Head or School Administrator.',
    ],
    pointsOm: [
      'Mirkaneessa Galmee: Barattoonni, maatiin ykn hojjettoonni mana taa’anii galmaa’an hanga Adimiiniin kutaa fi gahee isaanii mirkaneessutti eegumsa irra turu.',
      'Kaffaltii Manaa (Telebirr / CBE Birr): Maatiin ykn barattoonni yeroo kaffaltii ergitan lakkoofsa mirkaneessaa (Reference No.) fi guyyaa sirrii galchuu qabu.',
      'Mirkaneessa Faayinaansii: Kaffaltiin hundi Hogganaa Faayinaansii ykn Adimiiniidhaan erga ilaalamee mirkanaa’ee booda akka kaffalametti galmaa’a.',
    ],
  },
  {
    id: 'conduct',
    titleEn: '4. Digital Conduct & Student Safety Policy',
    titleOm: '4. Seera Amalaa fi Nageenya Barattootaa',
    icon: Users,
    pointsEn: [
      'Respectful Campus Posts: Community Posts and announcements must stay respectful, educational, and appropriate for a primary school environment.',
      'Moderation & Reporting: Any member can flag an inappropriate post; School Administration reviews flagged items immediately and may remove content or revoke account access.',
      'Account Responsibility: Users must not share their sign-in session or attempt to access records outside their assigned role.',
    ],
    pointsOm: [
      'Marii Hawaasaa Kabajamaa: Barreeffamoonni marii hawaasaa fi beeksisni hundi naamusaa fi sadarkaa mana barumsaa sadarkaa tokkoffaa kan eegan ta’uu qabu.',
      'To’annoo fi Eeruu: Barreeffama sirrii hin taane kamiyyuu mallatteessuun ni danda’ama; Adimiiniin dafee ilaalee balleessuu ykn eeyyama kaasuu ni danda’a.',
      'Itti Gaafatamummaa Akkaawuntii: Fayyadamtoonni eeyyama seensaa isaanii nama biraatti dabarsuu ykn ragaa gahee isaaniin alaa seenuuf yaaluu hin qaban.',
    ],
  },
];

interface PolicyModalProps {
  open: boolean;
  onClose: () => void;
  language: AppLanguage;
}

export function PolicyModal({ open, onClose, language }: PolicyModalProps) {
  if (!open) return null;
  const isOm = language === 'om';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="policy-modal-title"
    >
      <div className="bg-white border border-[#dce4e0] rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col shadow-xl overflow-hidden">
        <div className="bg-[#0b3936] text-white px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <h2 id="policy-modal-title" className="text-base font-bold font-heading truncate">
                {isOm
                  ? 'Seera Mana Barumsaa fi Imaammata Iccitii — Gefersa Academy'
                  : 'Gefersa Academy — School & Privacy Policy'}
              </h2>
              <p className="text-[11px] text-emerald-100/80 truncate">
                {isOm
                  ? 'KG-1 – Kutaa 8 · Kuusaa Cloud Firestore fi Seensa Google Mirkanaa’aa'
                  : 'KG-1 to Grade 8 · Cloud Firestore & Verified Google Sign-In'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            aria-label="Close policy"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {CORE_SCHOOL_POLICIES.map((sec) => {
            const Icon = sec.icon;
            const points = isOm ? sec.pointsOm : sec.pointsEn;
            return (
              <section
                key={sec.id}
                className="bg-[#f8faf9] border border-[#e2e8e5] rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-[#0b3936] font-heading">
                  <Icon className="w-4 h-4 text-[#0d7c66] shrink-0" />
                  <h3>{isOm ? sec.titleOm : sec.titleEn}</h3>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                  {points.map((pt, idx) => (
                    <li key={idx} className="flex gap-2">
                      <span className="text-[#0d7c66] font-bold shrink-0">•</span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        <div className="px-6 py-3.5 border-t border-[#e2e8e5] bg-white flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-slate-500">
            {isOm
              ? 'Gaaffii yoo qabaattan bulchiinsa Gefersa Academy qunnamaa.'
              : 'Questions? Contact Gefersa Academy School Administration.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#0b3936] text-white text-xs font-semibold hover:bg-[#0d7c66] transition-colors whitespace-nowrap"
          >
            {isOm ? 'Hubadheera / Cufi' : 'Close Policy'}
          </button>
        </div>
      </div>
    </div>
  );
}
