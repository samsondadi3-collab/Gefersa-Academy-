import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  ClipboardList,
  CreditCard,
  FileDown,
  FileSpreadsheet,
  GraduationCap,
  IdCard,
  Printer,
  RotateCcw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import {
  ETHIOPIAN_MONTHS,
  formatEthiopianDate,
  toEthiopianDate,
} from '../../lib/ethiopianCalendar';
import { LOGO_ASSET_PATH, type NavSection, type Student } from '../../types/school';

type FormTemplateId =
  | 'admission_form'
  | 'fee_voucher'
  | 'finance_voucher'
  | 'id_application_form'
  | 'clearance_form'
  | 'parent_consent_form'
  | 'exam_cover_form';

interface FormTemplateMeta {
  id: FormTemplateId;
  code: string;
  titleEn: string;
  titleOm: string;
  descEn: string;
  descOm: string;
  audienceEn: string;
  audienceOm: string;
  icon: React.ComponentType<{ className?: string }>;
  targetSection: NavSection;
  targetLabelEn: string;
  targetLabelOm: string;
  allowedTargetRoles: Array<'admin' | 'teacher' | 'finance' | 'parent' | 'student'>;
}

const FORM_TEMPLATES: FormTemplateMeta[] = [
  {
    id: 'admission_form',
    code: 'GA-FRM-01',
    titleEn: 'Student Admission Form',
    titleOm: 'Unka Galmee Barataa',
    descEn: 'KG-1 to Grade 8 student biodata, guardian info, and registration approval.',
    descOm: 'Galmee barataa KG-1 hanga Kutaa 8, odeeffannoo maatii fi mirkaneessa.',
    audienceEn: 'Admissions / Parents / Admin',
    audienceOm: 'Galmee / Maatii / Admin',
    icon: GraduationCap,
    targetSection: 'registration_requests',
    targetLabelEn: 'Open Admissions Queue',
    targetLabelOm: 'Gara Galmee Adimiinii',
    allowedTargetRoles: ['admin'],
  },
  {
    id: 'fee_voucher',
    code: 'GA-FRM-02',
    titleEn: 'Home Fee & Bank Voucher',
    titleOm: 'Unka Kaffaltii Manaa & Baankii',
    descEn: 'Pay-from-home bank deposit slip with student ID, grade, month/semester & parent.',
    descOm: 'Nagahee kaffaltii manaa: maqaa barataa, ID, kutaa, ji’a, seemisteeraa fi baankii.',
    audienceEn: 'Parents / Students / Finance',
    audienceOm: 'Maatii / Barataa / Faayinaansii',
    icon: CreditCard,
    targetSection: 'payments',
    targetLabelEn: 'Open Pay Fees & Upload',
    targetLabelOm: 'Kaffaltii & Nagahee Ergi',
    allowedTargetRoles: ['admin', 'finance', 'parent', 'student'],
  },
  {
    id: 'finance_voucher',
    code: 'GA-FRM-03',
    titleEn: 'Income / Expense Voucher',
    titleOm: 'Nagahee Galii fi Baasii',
    descEn: 'Official accounting voucher for school cash/bank receipts and expenditures.',
    descOm: 'Unka herrega galii fi baasii mana barumsaa baankii ykn maallaqa callaa.',
    audienceEn: 'Finance / Admin',
    audienceOm: 'Faayinaansii / Admin',
    icon: FileSpreadsheet,
    targetSection: 'finance_manager',
    targetLabelEn: 'Open Finance & Revenue',
    targetLabelOm: 'Faayinaansii & Galii Bani',
    allowedTargetRoles: ['admin', 'finance'],
  },
  {
    id: 'id_application_form',
    code: 'GA-FRM-04',
    titleEn: '2-Sided Student ID Form',
    titleOm: 'Unka Gaaffii ID Barataa',
    descEn: 'Front identity & back emergency details form for Registrar ID issuance.',
    descOm: 'Unka ID barataa fuula duraa fi duubaa Reejistraaraaf dhiyaatu.',
    audienceEn: 'Students / Parents / Staff',
    audienceOm: 'Barataa / Maatii / Hojjettoota',
    icon: IdCard,
    targetSection: 'id_cards',
    targetLabelEn: 'Open Live 2-Sided ID Portal',
    targetLabelOm: 'Portalii ID Fuula & Duubaa',
    allowedTargetRoles: ['admin', 'teacher', 'parent', 'student'],
  },
  {
    id: 'clearance_form',
    code: 'GA-FRM-05',
    titleEn: 'Clearance & Transfer Form',
    titleOm: 'Unka Qulqullinaa & Jijjiirraa',
    descEn: 'Library, fee, homeroom & principal sign-offs for student transfer/exit.',
    descOm: 'Mirkaneessa mana kitaabaa, kaffaltii, barsiisaa kutaa fi dura bu’aa.',
    audienceEn: 'Admin / Parents / Staff',
    audienceOm: 'Admin / Maatii / Barsiisaa',
    icon: ShieldCheck,
    targetSection: 'students',
    targetLabelEn: 'View Students Directory',
    targetLabelOm: 'Tarree Barattootaa',
    allowedTargetRoles: ['admin', 'teacher', 'finance', 'parent'],
  },
  {
    id: 'parent_consent_form',
    code: 'GA-FRM-06',
    titleEn: 'Parent Consent & Excuse',
    titleOm: 'Unka Hayyama Maatii & Hafinsaa',
    descEn: 'Guardian permission slip for school trips, medical care, or student absence.',
    descOm: 'Hayyama maatii imala barnootaa, yaala fayyaa ykn sababa hafinsaa.',
    audienceEn: 'Parents / Teachers / Admin',
    audienceOm: 'Maatii / Barsiisaa / Admin',
    icon: UserCheck,
    targetSection: 'submit_report',
    targetLabelEn: 'Send Message to Admin',
    targetLabelOm: 'Adminiif Ergaa Ergi',
    allowedTargetRoles: ['admin', 'teacher', 'finance', 'parent'],
  },
  {
    id: 'exam_cover_form',
    code: 'GA-FRM-07',
    titleEn: 'Exam Paper Cover Sheet',
    titleOm: 'Unka Qormaata & Qabxii Barsiisaa',
    descEn: 'Test, Mid Exam, Assignment & Final Exam cover sheet for Registrar/Admin.',
    descOm: 'Unka qormaata (Test, Mid, Assignment, Final) gara Admin & Reejistraaraa.',
    audienceEn: 'Teachers / Registrar / Admin',
    audienceOm: 'Barsiisaa / Reejistraara / Admin',
    icon: ClipboardList,
    targetSection: 'submit_report',
    targetLabelEn: 'Submit Exam Doc Online',
    targetLabelOm: 'Qormaata Online Ergi',
    allowedTargetRoles: ['admin', 'teacher'],
  },
];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function SchoolFormsModule({
  onNavigate,
}: {
  onNavigate?: (section: NavSection) => void;
}) {
  const { userProfile, effectiveRole, settings, language } = useAuth();
  const { students, classes, bankAccounts } = useSchoolData();

  const todayGreg = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const todayEth = useMemo(() => toEthiopianDate(new Date()), []);
  const todayEthFormatted = useMemo(
    () => formatEthiopianDate(new Date(), language, false),
    [language]
  );

  const activeBanks = useMemo(
    () => bankAccounts.filter((b) => b.isActive),
    [bankAccounts]
  );

  const [selectedForm, setSelectedForm] = useState<FormTemplateId>('admission_form');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [selectedBankId, setSelectedBankId] = useState<string>('');
  const [voucherCounter, setVoucherCounter] = useState<string>(
    () => `${todayEth.year}-${String(Math.floor(100 + Math.random() * 899))}`
  );

  const defaultFields = () => ({
    academicYear: settings?.academicYear || `2025–2026 / ${todayEth.year} ALH`,
    issueDateGreg: todayGreg,
    issueDateEth: todayEthFormatted,
    studentName: '',
    rollNo: '',
    gradeName: classes[0]?.name || 'Grade 1 — Kutaa 1',
    gender: 'Male',
    dob: '',
    bloodGroup: 'O+',
    address: 'Gefersa / Burayu, Oromia',
    parentName:
      effectiveRole === 'parent' ? userProfile?.displayName || '' : '',
    parentPhone: userProfile?.phone || '+251 9',
    relationship: language === 'om' ? 'Maatii / Guddistuu' : 'Parent / Guardian',
    previousSchool: '',
    // Fee & Finance Voucher
    feeTitle: language === 'om' ? 'Kaffaltii Mana Barumsaa Ji’aa' : 'Monthly Tuition Fee',
    billingMonth:
      language === 'om'
        ? ETHIOPIAN_MONTHS[todayEth.month - 1]?.om || 'Muddee'
        : ETHIOPIAN_MONTHS[todayEth.month - 1]?.am || 'Tahsas',
    semester: 'Semester 1',
    amountEtb: '1500',
    amountWords: '',
    bankName: activeBanks[0]?.bankName || 'Commercial Bank of Ethiopia (CBE)',
    bankAccountNumber: activeBanks[0]?.accountNumber || '',
    bankAccountHolder: activeBanks[0]?.accountHolder || settings?.schoolName || 'Gefersa Academy',
    paymentChannel: activeBanks[0]?.channelType || 'Bank Transfer',
    referenceNo: '',
    voucherMode: 'Income (Galii)' as 'Income (Galii)' | 'Expense (Baasii)',
    financeCategory: 'Tuition Fees',
    payeeOrPayer: '',
    financeDescription: '',
    // Clearance
    clearanceReason:
      language === 'om' ? 'Jijjiirraa mana barumsaa' : 'Family relocation / School transfer',
    destinationSchool: '',
    // Parent Consent / Excuse
    consentType:
      language === 'om'
        ? 'Sababa Hafinsaa (Absence Excuse)'
        : 'Student Absence Excuse',
    consentDateRange: todayGreg,
    consentDetails: '',
    // Exam Paper Cover
    teacherName:
      effectiveRole === 'teacher' ? userProfile?.displayName || '' : '',
    subjectName: 'Mathematics',
    assessmentType: 'Mid Exam' as 'Test' | 'Mid Exam' | 'Assignment' | 'Final Exam',
    examDuration: '60 Minutes',
    totalMarks: '30',
    copiesNeeded: '45',
    examNotes:
      language === 'om'
        ? 'Qormaanni kun sirriitti qophaa’ee maxxansaaf dhiyaateera.'
        : 'Prepared according to KG-1 – Grade 8 syllabus and ready for moderation & printing.',
  });

  const [fields, setFields] = useState(defaultFields);

  const applyStudent = (st: Student) => {
    setSelectedStudentId(st.id);
    setFields((prev) => ({
      ...prev,
      studentName: st.fullName || `${st.firstName} ${st.lastName}`.trim(),
      rollNo: st.rollNo || '',
      gradeName: st.className || classes.find((c) => c.id === st.classId)?.name || st.classId,
      gender: st.gender || prev.gender,
      dob: st.dob || prev.dob,
      bloodGroup: st.bloodGroup || prev.bloodGroup,
      address: st.address || prev.address,
      parentName: st.parentName || prev.parentName,
      parentPhone: st.parentPhone || st.phone || prev.parentPhone,
      payeeOrPayer: st.parentName || st.fullName || prev.payeeOrPayer,
    }));
  };

  useEffect(() => {
    if (!selectedStudentId && students.length > 0) {
      applyStudent(students[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students]);

  useEffect(() => {
    if (activeBanks.length > 0 && !selectedBankId) {
      const bank = activeBanks[0];
      setSelectedBankId(bank.id);
      setFields((prev) => ({
        ...prev,
        bankName: bank.bankName,
        bankAccountNumber: bank.accountNumber,
        bankAccountHolder: bank.accountHolder,
        paymentChannel: bank.channelType,
      }));
    }
  }, [activeBanks, selectedBankId]);

  const activeMeta = useMemo(
    () => FORM_TEMPLATES.find((t) => t.id === selectedForm) || FORM_TEMPLATES[0],
    [selectedForm]
  );

  const schoolName = settings?.schoolName || 'Gefersa Academy Primary School';
  const schoolAddress = settings?.address || 'Gefersa Campus, Burayu / Oromia, Ethiopia';
  const schoolPhone = settings?.phone || '+251 11 264 4800';
  const schoolEmail = settings?.email || 'info@gefersaacademy.edu.et';

  const handleDownloadWordForm = () => {
    const refCode = `${activeMeta.code}/${voucherCounter}`;
    let bodyHtml = '';

    if (selectedForm === 'admission_form') {
      bodyHtml = `
        <h3>${language === 'om' ? 'Unka Galmee Barataa (KG-1 – Kutaa 8)' : 'Student Admission & Registration Form (KG-1 – Grade 8)'}</h3>
        <table>
          <tr><th>Academic Year</th><td>${escapeHtml(fields.academicYear)}</td><th>Grade Applying For</th><td>${escapeHtml(fields.gradeName)}</td></tr>
          <tr><th>Student Full Name</th><td>${escapeHtml(fields.studentName || '______________________')}</td><th>Roll / Admission ID</th><td>${escapeHtml(fields.rollNo || 'Pending')}</td></tr>
          <tr><th>Gender</th><td>${escapeHtml(fields.gender)}</td><th>Date of Birth</th><td>${escapeHtml(fields.dob || 'YYYY-MM-DD')}</td></tr>
          <tr><th>Blood Group</th><td>${escapeHtml(fields.bloodGroup)}</td><th>Previous School</th><td>${escapeHtml(fields.previousSchool || 'New Entry / N/A')}</td></tr>
          <tr><th>Parent / Guardian</th><td>${escapeHtml(fields.parentName || '______________________')}</td><th>Guardian Phone</th><td>${escapeHtml(fields.parentPhone)}</td></tr>
          <tr><th>Relationship</th><td>${escapeHtml(fields.relationship)}</td><th>Home Address</th><td>${escapeHtml(fields.address)}</td></tr>
        </table>
        <p style="margin-top:16px;"><strong>Parent / Guardian Declaration:</strong> I confirm all details above are true and agree to Gefersa Academy rules and tuition schedule.</p>
      `;
    } else if (selectedForm === 'fee_voucher') {
      bodyHtml = `
        <h3>${language === 'om' ? 'Unka Kaffaltii Manaa fi Baankii (Pay from Home Voucher)' : 'Pay-from-Home School Fee & Bank Transfer Voucher'}</h3>
        <table>
          <tr><th>Student Full Name</th><td>${escapeHtml(fields.studentName || '______________________')}</td><th>Student ID / Roll No</th><td>${escapeHtml(fields.rollNo || '________________')}</td></tr>
          <tr><th>Grade / Class</th><td>${escapeHtml(fields.gradeName)}</td><th>Parent / Guardian</th><td>${escapeHtml(fields.parentName || '______________________')}</td></tr>
          <tr><th>Fee Description</th><td>${escapeHtml(fields.feeTitle)}</td><th>Month / Semester / Year</th><td>${escapeHtml(fields.billingMonth)} · ${escapeHtml(fields.semester)} · ${escapeHtml(fields.academicYear)}</td></tr>
          <tr><th>Amount (ETB)</th><td><strong>${escapeHtml(fields.amountEtb)} ETB</strong></td><th>Payment Method</th><td>${escapeHtml(fields.paymentChannel)}</td></tr>
          <tr><th>School Bank</th><td>${escapeHtml(fields.bankName)}</td><th>Bank Account No.</th><td>${escapeHtml(fields.bankAccountNumber || 'School Account')} (${escapeHtml(fields.bankAccountHolder)})</td></tr>
          <tr><th>Transaction / Ref No</th><td>${escapeHtml(fields.referenceNo || '________________')}</td><th>Date (Eth / Greg)</th><td>${escapeHtml(fields.issueDateEth)} (${escapeHtml(fields.issueDateGreg)})</td></tr>
        </table>
      `;
    } else if (selectedForm === 'finance_voucher') {
      bodyHtml = `
        <h3>${escapeHtml(fields.voucherMode)} — Accounting Payment & Receipt Voucher</h3>
        <table>
          <tr><th>Voucher Type</th><td>${escapeHtml(fields.voucherMode)}</td><th>Voucher No</th><td>${escapeHtml(refCode)}</td></tr>
          <tr><th>Date (Ethiopian)</th><td>${escapeHtml(fields.issueDateEth)}</td><th>Date (Gregorian)</th><td>${escapeHtml(fields.issueDateGreg)}</td></tr>
          <tr><th>Payer / Payee</th><td>${escapeHtml(fields.payeeOrPayer || '______________________')}</td><th>Account Category</th><td>${escapeHtml(fields.financeCategory)}</td></tr>
          <tr><th>Bank / Cash Account</th><td>${escapeHtml(fields.bankName)} (${escapeHtml(fields.bankAccountNumber || 'Cash')})</td><th>Amount (ETB)</th><td><strong>${escapeHtml(fields.amountEtb)} ETB</strong></td></tr>
          <tr><th>Amount in Words</th><td colspan="3">${escapeHtml(fields.amountWords || '__________________________________________')}</td></tr>
          <tr><th>Description / Purpose</th><td colspan="3">${escapeHtml(fields.financeDescription || 'Official school financial transaction')}</td></tr>
        </table>
      `;
    } else if (selectedForm === 'id_application_form') {
      bodyHtml = `
        <h3>Two-Sided Student ID Card Application (Front & Back Data)</h3>
        <table>
          <tr><th colspan="4">FRONT SIDE DATA (FUULA DURAA)</th></tr>
          <tr><th>Student Full Name</th><td>${escapeHtml(fields.studentName || '______________________')}</td><th>Student ID / Roll No</th><td>${escapeHtml(fields.rollNo || 'Pending')}</td></tr>
          <tr><th>Grade / Class</th><td>${escapeHtml(fields.gradeName)}</td><th>Academic Year</th><td>${escapeHtml(fields.academicYear)}</td></tr>
          <tr><th>Date of Birth</th><td>${escapeHtml(fields.dob || 'YYYY-MM-DD')}</td><th>Blood Group / Gender</th><td>${escapeHtml(fields.bloodGroup)} · ${escapeHtml(fields.gender)}</td></tr>
          <tr><th colspan="4">BACK SIDE DATA (FUULA DUUBAA)</th></tr>
          <tr><th>Parent / Guardian</th><td>${escapeHtml(fields.parentName || '______________________')}</td><th>Emergency Phone</th><td>${escapeHtml(fields.parentPhone)}</td></tr>
          <tr><th>Home Address</th><td colspan="3">${escapeHtml(fields.address)}</td></tr>
        </table>
      `;
    } else if (selectedForm === 'clearance_form') {
      bodyHtml = `
        <h3>Student Clearance & Transfer Certificate Form</h3>
        <table>
          <tr><th>Student Full Name</th><td>${escapeHtml(fields.studentName || '______________________')}</td><th>Student ID / Roll No</th><td>${escapeHtml(fields.rollNo || '________________')}</td></tr>
          <tr><th>Current / Last Grade</th><td>${escapeHtml(fields.gradeName)}</td><th>Academic Year</th><td>${escapeHtml(fields.academicYear)}</td></tr>
          <tr><th>Reason for Clearance</th><td>${escapeHtml(fields.clearanceReason)}</td><th>Transferring To</th><td>${escapeHtml(fields.destinationSchool || '______________________')}</td></tr>
        </table>
        <table style="margin-top:14px;">
          <tr><th>Office / Department</th><th>Status (Cleared / Pending)</th><th>Authorized Officer Name</th><th>Signature & Date</th></tr>
          <tr><td>Homeroom Teacher</td><td>[ ] Cleared</td><td></td><td></td></tr>
          <tr><td>Library & Textbooks</td><td>[ ] Cleared</td><td></td><td></td></tr>
          <tr><td>Finance & Tuition Office</td><td>[ ] Cleared</td><td></td><td></td></tr>
          <tr><td>Registrar & Records</td><td>[ ] Cleared</td><td></td><td></td></tr>
        </table>
      `;
    } else if (selectedForm === 'parent_consent_form') {
      bodyHtml = `
        <h3>Parent / Guardian Consent & Absence Excuse Form</h3>
        <table>
          <tr><th>Notice Category</th><td>${escapeHtml(fields.consentType)}</td><th>Date(s) Covered</th><td>${escapeHtml(fields.consentDateRange)}</td></tr>
          <tr><th>Student Full Name</th><td>${escapeHtml(fields.studentName || '______________________')}</td><th>Grade & Roll No</th><td>${escapeHtml(fields.gradeName)} · ${escapeHtml(fields.rollNo || '—')}</td></tr>
          <tr><th>Parent / Guardian</th><td>${escapeHtml(fields.parentName || '______________________')}</td><th>Contact Phone</th><td>${escapeHtml(fields.parentPhone)}</td></tr>
          <tr><th>Explanation / Consent Note</th><td colspan="3">${escapeHtml(fields.consentDetails || 'Please grant permission / excuse absence for the student named above.')}</td></tr>
        </table>
      `;
    } else {
      bodyHtml = `
        <h3>Teacher Exam Paper Submission & Moderation Cover Form</h3>
        <table>
          <tr><th>Teacher Name</th><td>${escapeHtml(fields.teacherName || userProfile?.displayName || '______________________')}</td><th>Grade / Class</th><td>${escapeHtml(fields.gradeName)}</td></tr>
          <tr><th>Subject</th><td>${escapeHtml(fields.subjectName)}</td><th>Assessment Type</th><td>${escapeHtml(fields.assessmentType)} (${escapeHtml(fields.semester)})</td></tr>
          <tr><th>Academic Year</th><td>${escapeHtml(fields.academicYear)}</td><th>Time Allowed / Max Marks</th><td>${escapeHtml(fields.examDuration)} · ${escapeHtml(fields.totalMarks)} Marks</td></tr>
          <tr><th>Copies Requested</th><td>${escapeHtml(fields.copiesNeeded)}</td><th>Date Submitted</th><td>${escapeHtml(fields.issueDateEth)} (${escapeHtml(fields.issueDateGreg)})</td></tr>
          <tr><th>Moderation Notes</th><td colspan="3">${escapeHtml(fields.examNotes)}</td></tr>
        </table>
      `;
    }

    const htmlDoc = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(activeMeta.titleEn)} - ${escapeHtml(schoolName)}</title>
<style>
  body { font-family: Calibri, Arial, sans-serif; color: #0f2422; padding: 24px; }
  .header { border-bottom: 3px solid #0b3936; padding-bottom: 10px; margin-bottom: 14px; }
  .header h1 { margin: 0; color: #0b3936; font-size: 18pt; }
  .header p { margin: 3px 0 0; font-size: 9.5pt; color: #475569; }
  .meta { font-size: 9.5pt; color: #334155; margin-bottom: 12px; }
  h3 { color: #0b3936; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; font-size: 13pt; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; font-size: 10pt; text-align: left; }
  th { background: #f1f5f9; color: #0b3936; font-weight: bold; width: 22%; }
  .sig { margin-top: 32px; width: 100%; border: none; }
  .sig td { border: none; width: 33%; padding-top: 24px; }
</style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(schoolName)}</h1>
    <p>Mana Barumsaa Sadarkaa 1ffaa Gafarsaa Akkaadaamii · KG-1 – Grade 8</p>
    <p>${escapeHtml(schoolAddress)} | Tel: ${escapeHtml(schoolPhone)} | ${escapeHtml(schoolEmail)}</p>
  </div>
  <div class="meta"><strong>Form Ref:</strong> ${escapeHtml(refCode)} &nbsp;&nbsp;|&nbsp;&nbsp; <strong>Ethiopian Date:</strong> ${escapeHtml(fields.issueDateEth)} &nbsp;&nbsp;|&nbsp;&nbsp; <strong>Date:</strong> ${escapeHtml(fields.issueDateGreg)}</div>
  ${bodyHtml}
  <table class="sig">
    <tr>
      <td>__________________________<br/><small>Applicant / Parent / Teacher</small></td>
      <td>__________________________<br/><small>Registrar / Finance Review</small></td>
      <td>__________________________<br/><small>Principal Approval &amp; Seal</small></td>
    </tr>
  </table>
</body>
</html>`;

    const blob = new Blob(['\ufeff', htmlDoc], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeMeta.code}_${selectedForm}_${todayGreg}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const canNavigateTarget =
    Boolean(onNavigate) && activeMeta.allowedTargetRoles.includes(effectiveRole);

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <section className="bg-white border border-[#dce4e0] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#0b3936] text-amber-300 flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0b3936] font-heading">
              {language === 'om'
                ? 'Unkaalee Mana Barumsaa (Fillable & A4 Printable Forms)'
                : 'Usable School Forms & Vouchers Hub (A4 Print & Word Export)'}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 max-w-2xl">
              {language === 'om'
                ? 'Unkaalee barbaachisoo mana barumsaa (Galmee, Kaffaltii Manaa, Nagahee Galii/Baasii, ID Barataa, Qulqullina, Hayyama Maatii fi Qormaata) guutii, A4 irratti maxxansi ykn .doc buusi.'
                : 'Fill official bilingual forms online using live student, bank, and Ethiopian calendar records—then print cleanly on A4 or download as Word (.doc).'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFields(defaultFields());
              setVoucherCounter(
                `${todayEth.year}-${String(Math.floor(100 + Math.random() * 899))}`
              );
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#dce4e0] text-[#0b3936] text-xs font-semibold rounded-lg hover:bg-[#f4f9f6] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {language === 'om' ? 'Unka Qulqulleessi' : 'Reset Form'}
          </button>
          <button
            type="button"
            onClick={handleDownloadWordForm}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#dce4e0] bg-[#f4f9f6] text-[#0b3936] text-xs font-semibold rounded-lg hover:bg-[#e8f5f1] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-4 h-4 text-[#0d7c66]" />
            {language === 'om' ? 'Word (.doc) Buusi' : 'Download Word (.doc)'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0b3936] text-white text-xs font-semibold rounded-lg hover:bg-[#0d7c66] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            {language === 'om' ? 'Waraqaa A4 Maxxansi / PDF' : 'Print A4 / Save PDF'}
          </button>
        </div>
      </section>

      {/* Form Selector Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5 no-print">
        {FORM_TEMPLATES.map((tpl) => {
          const Icon = tpl.icon;
          const active = selectedForm === tpl.id;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => setSelectedForm(tpl.id)}
              className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                active
                  ? 'bg-[#0b3936] border-[#0b3936] text-white'
                  : 'bg-white border-[#dce4e0] text-[#0f2422] hover:border-[#0d7c66]/60 hover:bg-[#f8fbf9]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-[#f59e0b]' : 'text-[#0d7c66]'
                  }`}
                />
                <span
                  className={`text-[10px] font-mono tabular-nums ${
                    active ? 'text-emerald-200' : 'text-slate-400'
                  }`}
                >
                  {tpl.code}
                </span>
              </div>
              <div>
                <div className="text-xs font-bold leading-snug">
                  {language === 'om' ? tpl.titleOm : tpl.titleEn}
                </div>
                <div
                  className={`text-[10px] mt-0.5 line-clamp-2 ${
                    active ? 'text-emerald-100/80' : 'text-slate-500'
                  }`}
                >
                  {language === 'om' ? tpl.audienceOm : tpl.audienceEn}
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Main Split: Left Fillable Controls + Right Live A4 Sheet */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Editor Panel */}
        <aside className="xl:col-span-5 space-y-4 no-print">
          {/* Quick Auto-Fill from Enrolled Students & Active Banks */}
          <div className="bg-white border border-[#dce4e0] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <span className="text-xs font-bold text-[#0b3936]">
                {language === 'om'
                  ? 'Ragaalee Sirnaa Ofumaan Guuti (Auto-Fill)'
                  : 'Auto-Fill from School Records'}
              </span>
              {canNavigateTarget && onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate(activeMeta.targetSection)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0d7c66] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>
                    {language === 'om' ? activeMeta.targetLabelOm : activeMeta.targetLabelEn}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {language === 'om' ? 'Barataa Filadhu' : 'Select Enrolled Student'}
                </label>
                {students.length === 0 ? (
                  <div className="text-[11px] text-slate-500 py-1.5">
                    {language === 'om'
                      ? 'Barataan hin argamne — maqaa gadiitti barreessaa.'
                      : 'No linked students — enter fields manually below.'}
                  </div>
                ) : (
                  <select
                    value={selectedStudentId}
                    onChange={(e) => {
                      const st = students.find((s) => s.id === e.target.value);
                      if (st) applyStudent(st);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName} ({st.rollNo})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {language === 'om' ? 'Baankii Adimiinii' : 'Admin School Bank'}
                </label>
                {activeBanks.length === 0 ? (
                  <div className="text-[11px] text-slate-500 py-1.5">
                    {language === 'om' ? 'Baankiiwwan hin galmoofne.' : 'Enter bank details manually.'}
                  </div>
                ) : (
                  <select
                    value={selectedBankId}
                    onChange={(e) => {
                      const bk = activeBanks.find((b) => b.id === e.target.value);
                      setSelectedBankId(e.target.value);
                      if (bk) {
                        setFields((prev) => ({
                          ...prev,
                          bankName: bk.bankName,
                          bankAccountNumber: bk.accountNumber,
                          bankAccountHolder: bk.accountHolder,
                          paymentChannel: bk.channelType,
                        }));
                      }
                    }}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {activeBanks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bankName} ({b.accountNumber})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>

          {/* Dynamic Fillable Fields for Selected Form */}
          <div className="bg-white border border-[#dce4e0] rounded-xl p-4 space-y-3">
            <div className="text-xs font-bold text-[#0b3936] border-b border-slate-100 pb-2">
              {language === 'om' ? activeMeta.titleOm : activeMeta.titleEn} ·{' '}
              <span className="font-mono text-[#0d7c66]">{activeMeta.code}</span>
            </div>

            {/* Common Date & Year Row */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {language === 'om' ? 'Bara Barnootaa' : 'Academic Year'}
                </label>
                <input
                  type="text"
                  value={fields.academicYear}
                  onChange={(e) => setFields({ ...fields, academicYear: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {language === 'om' ? 'Guyyaa (Eth)' : 'Ethiopian Date'}
                </label>
                <input
                  type="text"
                  value={fields.issueDateEth}
                  onChange={(e) => setFields({ ...fields, issueDateEth: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg tabular-nums"
                />
              </div>
            </div>

            {/* Student & Grade Block (used across Admission, Fee Voucher, ID, Clearance, Consent) */}
            {selectedForm !== 'finance_voucher' && selectedForm !== 'exam_cover_form' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Maqaa Guutuu Barataa' : 'Student Full Name'}
                  </label>
                  <input
                    type="text"
                    value={fields.studentName}
                    onChange={(e) => setFields({ ...fields, studentName: e.target.value })}
                    placeholder="e.g. Bonsa Tolosa Feyisa"
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Lakk. ID / Roll No' : 'Student ID / Roll No'}
                  </label>
                  <input
                    type="text"
                    value={fields.rollNo}
                    onChange={(e) => setFields({ ...fields, rollNo: e.target.value })}
                    placeholder="e.g. GA-801"
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#dce4e0] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Kutaa (Grade)' : 'Grade / Class'}
                  </label>
                  <select
                    value={fields.gradeName}
                    onChange={(e) => setFields({ ...fields, gradeName: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {classes.length === 0 ? (
                      <option value={fields.gradeName}>{fields.gradeName}</option>
                    ) : (
                      classes.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>
            )}

            {/* Admission & ID Shared Fields */}
            {(selectedForm === 'admission_form' || selectedForm === 'id_application_form') && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Saala' : 'Gender'}
                  </label>
                  <select
                    value={fields.gender}
                    onChange={(e) => setFields({ ...fields, gender: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="Male">Male / Dhiira</option>
                    <option value="Female">Female / Dubara</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Guyyaa Dhalootaa' : 'Date of Birth'}
                  </label>
                  <input
                    type="date"
                    value={fields.dob}
                    onChange={(e) => setFields({ ...fields, dob: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Gosa Dhiigaa' : 'Blood Group'}
                  </label>
                  <select
                    value={fields.bloodGroup}
                    onChange={(e) => setFields({ ...fields, bloodGroup: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'Unknown'].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Guardian & Address Fields */}
            {(selectedForm === 'admission_form' ||
              selectedForm === 'fee_voucher' ||
              selectedForm === 'id_application_form' ||
              selectedForm === 'parent_consent_form') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Maqaa Maatii / Guddistuu' : 'Parent / Guardian Name'}
                  </label>
                  <input
                    type="text"
                    value={fields.parentName}
                    onChange={(e) => setFields({ ...fields, parentName: e.target.value })}
                    placeholder="Full name"
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Bilbila Maatii' : 'Guardian Phone'}
                  </label>
                  <input
                    type="tel"
                    value={fields.parentPhone}
                    onChange={(e) => setFields({ ...fields, parentPhone: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg tabular-nums"
                  />
                </div>
                {(selectedForm === 'admission_form' || selectedForm === 'id_application_form') && (
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {language === 'om' ? 'Teessoo Manaa' : 'Home Address'}
                    </label>
                    <input
                      type="text"
                      value={fields.address}
                      onChange={(e) => setFields({ ...fields, address: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                    />
                  </div>
                )}
                {selectedForm === 'admission_form' && (
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {language === 'om' ? 'Mana Barumsaa Duraa' : 'Previous School (if transfer)'}
                    </label>
                    <input
                      type="text"
                      value={fields.previousSchool}
                      onChange={(e) => setFields({ ...fields, previousSchool: e.target.value })}
                      placeholder="Optional"
                      className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Fee Voucher Specifics */}
            {selectedForm === 'fee_voucher' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Gosa Kaffaltii' : 'Fee Purpose / Title'}
                  </label>
                  <input
                    type="text"
                    value={fields.feeTitle}
                    onChange={(e) => setFields({ ...fields, feeTitle: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Ji’a (Eth)' : 'Billing Month (Eth)'}
                  </label>
                  <select
                    value={fields.billingMonth}
                    onChange={(e) => setFields({ ...fields, billingMonth: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {ETHIOPIAN_MONTHS.map((m) => {
                      const label = language === 'om' ? m.om : m.am;
                      return (
                        <option key={m.month} value={label}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Seemisteera' : 'Semester'}
                  </label>
                  <select
                    value={fields.semester}
                    onChange={(e) => setFields({ ...fields, semester: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="Semester 1">Semester 1</option>
                    <option value="Semester 2">Semester 2</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Hanga Maallaqaa (ETB)' : 'Amount (ETB)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={fields.amountEtb}
                    onChange={(e) => setFields({ ...fields, amountEtb: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Lakk. Nagahee / Ref' : 'Bank Ref / Receipt No'}
                  </label>
                  <input
                    type="text"
                    value={fields.referenceNo}
                    onChange={(e) => setFields({ ...fields, referenceNo: e.target.value })}
                    placeholder="e.g. FT251..."
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Maqaa Baankii' : 'Bank / Wallet Name'}
                  </label>
                  <input
                    type="text"
                    value={fields.bankName}
                    onChange={(e) => setFields({ ...fields, bankName: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Lakkoofsa Herrega Baankii' : 'Bank Account Number'}
                  </label>
                  <input
                    type="text"
                    value={fields.bankAccountNumber}
                    onChange={(e) => setFields({ ...fields, bankAccountNumber: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#dce4e0] rounded-lg tabular-nums"
                  />
                </div>
              </div>
            )}

            {/* Finance Accounting Voucher Specifics */}
            {selectedForm === 'finance_voucher' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Gosa Nagahee' : 'Voucher Mode'}
                  </label>
                  <select
                    value={fields.voucherMode}
                    onChange={(e) =>
                      setFields({
                        ...fields,
                        voucherMode: e.target.value as 'Income (Galii)' | 'Expense (Baasii)',
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="Income (Galii)">Income Receipt (Galii)</option>
                    <option value="Expense (Baasii)">Expense Payment (Baasii)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Ramaddii' : 'Accounting Category'}
                  </label>
                  <select
                    value={fields.financeCategory}
                    onChange={(e) => setFields({ ...fields, financeCategory: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="Tuition Fees">Tuition Fees</option>
                    <option value="Registration & ID">Registration &amp; ID</option>
                    <option value="Staff Salaries">Staff Salaries</option>
                    <option value="Books & Supplies">Books &amp; Supplies</option>
                    <option value="Campus Utilities & Maintenance">Utilities &amp; Maintenance</option>
                    <option value="Transport Fuel & Service">Transport &amp; Fuel</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {fields.voucherMode.startsWith('Income')
                      ? language === 'om'
                        ? 'Kaffalaa (Received From)'
                        : 'Received From (Payer)'
                      : language === 'om'
                        ? 'Fudhataa (Paid To)'
                        : 'Paid To (Payee)'}
                  </label>
                  <input
                    type="text"
                    value={fields.payeeOrPayer}
                    onChange={(e) => setFields({ ...fields, payeeOrPayer: e.target.value })}
                    placeholder="Name or Supplier"
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Hanga Maallaqaa (ETB)' : 'Amount (ETB)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={fields.amountEtb}
                    onChange={(e) => setFields({ ...fields, amountEtb: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Jechaan (Amount in Words)' : 'Amount in Words'}
                  </label>
                  <input
                    type="text"
                    value={fields.amountWords}
                    onChange={(e) => setFields({ ...fields, amountWords: e.target.value })}
                    placeholder="One thousand five hundred Birr"
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Ibsa / Sababa' : 'Transaction Description'}
                  </label>
                  <textarea
                    rows={2}
                    value={fields.financeDescription}
                    onChange={(e) => setFields({ ...fields, financeDescription: e.target.value })}
                    placeholder="Payment details..."
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>
            )}

            {/* Clearance Specifics */}
            {selectedForm === 'clearance_form' && (
              <div className="space-y-3 pt-1 border-t border-slate-100">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Sababa Qulqullinaa' : 'Reason for Clearance / Leaving'}
                  </label>
                  <input
                    type="text"
                    value={fields.clearanceReason}
                    onChange={(e) => setFields({ ...fields, clearanceReason: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Mana Barumsaa Itti Jijjiiramu' : 'Destination School (if any)'}
                  </label>
                  <input
                    type="text"
                    value={fields.destinationSchool}
                    onChange={(e) => setFields({ ...fields, destinationSchool: e.target.value })}
                    placeholder="Optional"
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>
            )}

            {/* Parent Consent Specifics */}
            {selectedForm === 'parent_consent_form' && (
              <div className="space-y-3 pt-1 border-t border-slate-100">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {language === 'om' ? 'Gosa Hayyamaa' : 'Consent / Excuse Type'}
                    </label>
                    <select
                      value={fields.consentType}
                      onChange={(e) => setFields({ ...fields, consentType: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
                    >
                      <option value="Student Absence Excuse">Absence Excuse / Hafinsa</option>
                      <option value="Educational Field Trip Permission">Field Trip Permission / Imala</option>
                      <option value="Medical & Early Pickup Consent">Medical / Early Pickup</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {language === 'om' ? 'Guyyaa / Turti' : 'Date(s) Covered'}
                    </label>
                    <input
                      type="text"
                      value={fields.consentDateRange}
                      onChange={(e) => setFields({ ...fields, consentDateRange: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Ibsa Maatii' : 'Parent / Guardian Explanation'}
                  </label>
                  <textarea
                    rows={3}
                    value={fields.consentDetails}
                    onChange={(e) => setFields({ ...fields, consentDetails: e.target.value })}
                    placeholder="Reason for absence or permission notes..."
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>
            )}

            {/* Teacher Exam Cover Specifics */}
            {selectedForm === 'exam_cover_form' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Maqaa Barsiisaa' : 'Teacher Name'}
                  </label>
                  <input
                    type="text"
                    value={fields.teacherName}
                    onChange={(e) => setFields({ ...fields, teacherName: e.target.value })}
                    placeholder="e.g. Abebe Tadesse"
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Kutaa (Grade)' : 'Grade / Class'}
                  </label>
                  <select
                    value={fields.gradeName}
                    onChange={(e) => setFields({ ...fields, gradeName: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {classes.length === 0 ? (
                      <option value={fields.gradeName}>{fields.gradeName}</option>
                    ) : (
                      classes.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Gosa Barnootaa' : 'Subject'}
                  </label>
                  <input
                    type="text"
                    value={fields.subjectName}
                    onChange={(e) => setFields({ ...fields, subjectName: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Gosa Qormaataa' : 'Assessment Type'}
                  </label>
                  <select
                    value={fields.assessmentType}
                    onChange={(e) =>
                      setFields({
                        ...fields,
                        assessmentType: e.target.value as 'Test' | 'Mid Exam' | 'Assignment' | 'Final Exam',
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="Test">Test</option>
                    <option value="Mid Exam">Mid Exam</option>
                    <option value="Assignment">Assignment</option>
                    <option value="Final Exam">Final Exam</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Yeroo Qormaataa' : 'Time Allowed'}
                  </label>
                  <input
                    type="text"
                    value={fields.examDuration}
                    onChange={(e) => setFields({ ...fields, examDuration: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Qabxii Waliigalaa / Koppii' : 'Total Marks / Copies'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={fields.totalMarks}
                      onChange={(e) => setFields({ ...fields, totalMarks: e.target.value })}
                      placeholder="Marks"
                      className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg tabular-nums"
                    />
                    <input
                      type="text"
                      value={fields.copiesNeeded}
                      onChange={(e) => setFields({ ...fields, copiesNeeded: e.target.value })}
                      placeholder="Copies"
                      className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg tabular-nums"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {language === 'om' ? 'Qajeelfama / Yaada' : 'Instructions & Notes'}
                  </label>
                  <textarea
                    rows={2}
                    value={fields.examNotes}
                    onChange={(e) => setFields({ ...fields, examNotes: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Right Live A4 Form Preview */}
        <section className="xl:col-span-7 bg-[#e8eeeb] border border-[#d2ddd8] rounded-xl p-3 sm:p-5 overflow-x-auto flex justify-center print-reset">
          <article
            className="a4-sheet bg-white text-slate-900 shadow-md border border-slate-200 flex flex-col justify-between"
            style={{ width: '210mm', minHeight: '297mm', padding: '16mm 18mm' }}
          >
            <div>
              {/* Official School Masthead */}
              <div className="h-1.5 w-full bg-[#0b3936] mb-3 rounded-xs" />
              <header className="pb-3.5 border-b-2 border-[#0b3936] flex items-center justify-between gap-4">
                <div className="w-32 h-[62px] px-1 py-0.5 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                  <img
                    src={LOGO_ASSET_PATH}
                    alt="Gefersa Academy Crest"
                    className="w-full h-full object-contain object-center"
                  />
                </div>
                <div className="flex-1 text-center">
                  <div className="text-xs font-bold text-[#0b3936]">
                    Mana Barumsaa Sadarkaa 1ffaa Gafarsaa Akkaadaamii
                  </div>
                  <h1 className="text-lg font-extrabold font-heading uppercase tracking-tight text-[#0b3936]">
                    {schoolName}
                  </h1>
                  <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                    {schoolAddress} · Tel: {schoolPhone}
                  </div>
                </div>
                <div className="text-right shrink-0 border border-slate-300 rounded px-2.5 py-1.5 bg-[#f8fbf9]">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    Form Ref
                  </div>
                  <div className="text-xs font-mono font-bold text-[#0b3936] tabular-nums">
                    {activeMeta.code}/{voucherCounter}
                  </div>
                </div>
              </header>

              {/* Form Title & Dates Bar */}
              <div className="mt-4 mb-5 bg-[#f4f9f6] border border-[#cde0d6] rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-extrabold text-[#0b3936] uppercase tracking-tight font-heading">
                    {activeMeta.titleEn}
                  </div>
                  <div className="text-xs font-semibold text-[#0d7c66]">
                    {activeMeta.titleOm}
                  </div>
                </div>
                <div className="text-right text-[11px] text-slate-700 tabular-nums">
                  <div>
                    <span className="text-slate-500">Eth Date:</span>{' '}
                    <span className="font-semibold">{fields.issueDateEth}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Gregorian:</span>{' '}
                    <span className="font-semibold">{fields.issueDateGreg}</span>
                  </div>
                </div>
              </div>

              {/* Dynamic Form Body on A4 Sheet */}
              {selectedForm === 'admission_form' && (
                <div className="space-y-4 text-xs">
                  <div className="flex items-start justify-between gap-4">
                    <table className="flex-1 border-collapse border border-slate-300">
                      <tbody>
                        <tr>
                          <td className="border border-slate-300 bg-slate-50 px-2.5 py-2 font-semibold w-1/3">
                            Academic Year / Bara Barnootaa
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2 font-semibold tabular-nums">
                            {fields.academicYear}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-slate-300 bg-slate-50 px-2.5 py-2 font-semibold">
                            Student Full Name / Maqaa Guutuu
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2 font-bold text-[#0b3936]">
                            {fields.studentName || '____________________________________'}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-slate-300 bg-slate-50 px-2.5 py-2 font-semibold">
                            Grade Applying For / Kutaa
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2 font-semibold">
                            {fields.gradeName}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-slate-300 bg-slate-50 px-2.5 py-2 font-semibold">
                            Admission No / Lakk. Galmee
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2 font-mono tabular-nums">
                            {fields.rollNo || 'Assigned upon Registrar approval'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                    <div className="w-28 h-32 border-2 border-dashed border-slate-400 rounded-lg flex flex-col items-center justify-center text-center p-2 shrink-0 text-[10px] text-slate-500">
                      <span className="font-bold">3 × 4 cm</span>
                      <span>Student Photo</span>
                      <span>Suuraa Barataa</span>
                    </div>
                  </div>

                  <table className="w-full border-collapse border border-slate-300">
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-2 font-semibold w-1/4">
                          Gender / Saala
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 w-1/4">{fields.gender}</td>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-2 font-semibold w-1/4">
                          Date of Birth / Dhaloota
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 tabular-nums">
                          {fields.dob || '____-__-__'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-2 font-semibold">
                          Blood Group / Dhiiga
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2">{fields.bloodGroup}</td>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-2 font-semibold">
                          Previous School
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2">
                          {fields.previousSchool || 'New / N/A'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-2 font-semibold">
                          Parent / Guardian Name
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 font-semibold">
                          {fields.parentName || '________________________'}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-2 font-semibold">
                          Guardian Phone / Bilbila
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 tabular-nums font-semibold">
                          {fields.parentPhone}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-2 font-semibold">
                          Home Address / Teessoo
                        </td>
                        <td colSpan={3} className="border border-slate-300 px-2.5 py-2">
                          {fields.address}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 leading-relaxed text-[11px]">
                    <strong>Guardian Declaration (Waadaa Maatii):</strong> I certify that the student details above are accurate and commit to supporting {schoolName} attendance, uniform, and fee policies (KG-1 – Grade 8).
                  </div>
                </div>
              )}

              {selectedForm === 'fee_voucher' && (
                <div className="space-y-4 text-xs">
                  <table className="w-full border-collapse border border-slate-300">
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold w-1/4">
                          Student Name / Barataa
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-bold text-[#0b3936]">
                          {fields.studentName || '______________________'}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold w-1/4">
                          Student ID / Roll No
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-mono font-bold tabular-nums">
                          {fields.rollNo || '________________'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Grade / Kutaa
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-semibold">
                          {fields.gradeName}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Parent Name / Maatii
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-semibold">
                          {fields.parentName || '______________________'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Fee Description
                        </td>
                        <td className="border border-slate-300 px-3 py-2">{fields.feeTitle}</td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Month / Semester / Year
                        </td>
                        <td className="border border-slate-300 px-3 py-2 tabular-nums">
                          {fields.billingMonth} · {fields.semester} · {fields.academicYear}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Bank / Wallet
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-semibold">
                          {fields.bankName}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Account No / Holder
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-mono tabular-nums">
                          {fields.bankAccountNumber || 'School Account'} · {fields.bankAccountHolder}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Transfer Ref / Nagahee
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-mono font-bold">
                          {fields.referenceNo || '________________________'}
                        </td>
                        <td className="border border-slate-300 bg-[#e8f5f1] px-3 py-2 font-bold text-[#0b3936]">
                          Total Payable (ETB)
                        </td>
                        <td className="border border-slate-300 bg-[#e8f5f1] px-3 py-2 font-extrabold text-sm text-[#0b3936] tabular-nums">
                          {Number(fields.amountEtb || 0).toLocaleString()} ETB
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {activeBanks.length > 0 && (
                    <div className="border border-slate-200 rounded-lg p-3 bg-[#f8fbf9]">
                      <div className="font-bold text-[#0b3936] mb-1.5 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-[#0d7c66]" />
                        <span>Official Admin-Configured School Accounts (Baankiiwwan Mana Barumsaa)</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        {activeBanks.map((b) => (
                          <div key={b.id} className="border border-slate-200 bg-white rounded px-2.5 py-1.5">
                            <div className="font-bold text-[#0b3936]">{b.bankName}</div>
                            <div className="font-mono font-semibold tabular-nums text-[#0d7c66]">
                              {b.accountNumber}
                            </div>
                            <div className="text-[10px] text-slate-500">{b.accountHolder}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="text-[11px] text-slate-600 p-2.5 border border-dashed border-slate-300 rounded">
                    <strong>Note (Hubachiisa):</strong> After bank/Telebirr payment, upload your receipt photo inside <em>Pay Fees &amp; Receipts (Kaffaltii Manaa)</em> for instant Finance Head verification.
                  </div>
                </div>
              )}

              {selectedForm === 'finance_voucher' && (
                <div className="space-y-4 text-xs">
                  <div className="flex items-center justify-between border border-slate-300 rounded-lg px-3 py-2 bg-slate-50">
                    <span className="font-bold text-[#0b3936] uppercase">
                      {fields.voucherMode}
                    </span>
                    <span className="font-semibold text-[#0d7c66]">
                      Category: {fields.financeCategory}
                    </span>
                  </div>

                  <table className="w-full border-collapse border border-slate-300">
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2.5 font-semibold w-1/3">
                          {fields.voucherMode.startsWith('Income')
                            ? 'Received From (Kaffalaa)'
                            : 'Paid To (Fudhataa)'}
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5 font-bold text-[#0b3936]">
                          {fields.payeeOrPayer || '____________________________________'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2.5 font-semibold">
                          Bank / Cash Account
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5 font-mono">
                          {fields.bankName} {fields.bankAccountNumber ? `(${fields.bankAccountNumber})` : ''}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2.5 font-semibold">
                          Amount in Figures (ETB)
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5 text-sm font-extrabold text-[#0b3936] tabular-nums">
                          {Number(fields.amountEtb || 0).toLocaleString()} ETB
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2.5 font-semibold">
                          Amount in Words (Jechaan)
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5">
                          {fields.amountWords || '______________________________________________'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2.5 font-semibold">
                          Description / Purpose
                        </td>
                        <td className="border border-slate-300 px-3 py-4 leading-relaxed">
                          {fields.financeDescription || 'Official Gefersa Academy financial ledger voucher.'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {selectedForm === 'id_application_form' && (
                <div className="space-y-4 text-xs">
                  <table className="w-full border-collapse border border-slate-300">
                    <thead>
                      <tr>
                        <th
                          colSpan={4}
                          className="border border-slate-300 bg-[#0b3936] text-white px-3 py-2 text-left text-[11px] uppercase tracking-wider"
                        >
                          Part A — Front Side Details (Odeeffannoo Fuula Duraa)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold w-1/4">
                          Student Full Name
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-bold text-[#0b3936]">
                          {fields.studentName || '____________________'}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold w-1/4">
                          ID / Roll No
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-mono font-bold">
                          {fields.rollNo || 'Pending'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Grade / Class
                        </td>
                        <td className="border border-slate-300 px-3 py-2">{fields.gradeName}</td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Academic Year
                        </td>
                        <td className="border border-slate-300 px-3 py-2 tabular-nums">
                          {fields.academicYear}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Date of Birth
                        </td>
                        <td className="border border-slate-300 px-3 py-2 tabular-nums">
                          {fields.dob || '____-__-__'}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Blood Group / Gender
                        </td>
                        <td className="border border-slate-300 px-3 py-2">
                          {fields.bloodGroup} · {fields.gender}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <table className="w-full border-collapse border border-slate-300">
                    <thead>
                      <tr>
                        <th
                          colSpan={4}
                          className="border border-slate-300 bg-[#0f2422] text-amber-300 px-3 py-2 text-left text-[11px] uppercase tracking-wider"
                        >
                          Part B — Back Side Emergency Info (Odeeffannoo Fuula Duubaa)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold w-1/4">
                          Parent / Guardian
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-semibold">
                          {fields.parentName || '____________________'}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold w-1/4">
                          Emergency Phone
                        </td>
                        <td className="border border-slate-300 px-3 py-2 tabular-nums font-bold">
                          {fields.parentPhone}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Home Address
                        </td>
                        <td colSpan={3} className="border border-slate-300 px-3 py-2">
                          {fields.address}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="p-3 border border-slate-300 rounded-lg flex items-center justify-between gap-4 bg-[#f8fbf9]">
                    <div className="text-[11px] text-slate-700 leading-relaxed">
                      <strong>Registrar Approval Checklist:</strong> [ &nbsp;] Enrollment Active &nbsp; [ &nbsp;] Photo Attached &nbsp; [ &nbsp;] Front &amp; Back Verified
                    </div>
                    <div className="w-20 h-24 border border-dashed border-slate-400 rounded flex items-center justify-center text-[10px] text-slate-400 shrink-0">
                      ID Photo
                    </div>
                  </div>
                </div>
              )}

              {selectedForm === 'clearance_form' && (
                <div className="space-y-4 text-xs">
                  <table className="w-full border-collapse border border-slate-300">
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold w-1/4">
                          Student Full Name
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-bold text-[#0b3936]">
                          {fields.studentName || '____________________'}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold w-1/4">
                          Student ID / Roll No
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-mono">
                          {fields.rollNo || '________________'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Current / Last Grade
                        </td>
                        <td className="border border-slate-300 px-3 py-2">{fields.gradeName}</td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Academic Year
                        </td>
                        <td className="border border-slate-300 px-3 py-2">{fields.academicYear}</td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Clearance Reason
                        </td>
                        <td className="border border-slate-300 px-3 py-2">{fields.clearanceReason}</td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Destination School
                        </td>
                        <td className="border border-slate-300 px-3 py-2">
                          {fields.destinationSchool || '____________________'}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <table className="w-full border-collapse border border-slate-300">
                    <thead>
                      <tr className="bg-[#0b3936] text-white text-[11px]">
                        <th className="border border-slate-300 px-3 py-2 text-left">
                          School Office / Kutaa Hojii
                        </th>
                        <th className="border border-slate-300 px-3 py-2 text-left">
                          Clearance Status
                        </th>
                        <th className="border border-slate-300 px-3 py-2 text-left">
                          Officer Name
                        </th>
                        <th className="border border-slate-300 px-3 py-2 text-left">
                          Signature &amp; Date
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        'Homeroom Teacher (Barsiisaa Kutaa)',
                        'Library & Textbooks (Mana Kitaabaa)',
                        'Finance & Fee Office (Waajjira Faayinaansii)',
                        'Registrar & Records (Reejistraara)',
                      ].map((office) => (
                        <tr key={office}>
                          <td className="border border-slate-300 px-3 py-3 font-medium">{office}</td>
                          <td className="border border-slate-300 px-3 py-3 text-slate-600">
                            [ &nbsp;] Cleared
                          </td>
                          <td className="border border-slate-300 px-3 py-3" />
                          <td className="border border-slate-300 px-3 py-3" />
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {selectedForm === 'parent_consent_form' && (
                <div className="space-y-4 text-xs">
                  <table className="w-full border-collapse border border-slate-300">
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold w-1/3">
                          Form Category / Gosa
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-bold text-[#0b3936]">
                          {fields.consentType}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Student Name &amp; Grade
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-semibold">
                          {fields.studentName || '____________________'} · {fields.gradeName} (ID:{' '}
                          {fields.rollNo || '—'})
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Parent / Guardian &amp; Phone
                        </td>
                        <td className="border border-slate-300 px-3 py-2 tabular-nums">
                          {fields.parentName || '____________________'} · {fields.parentPhone}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Date(s) Covered / Guyyaa
                        </td>
                        <td className="border border-slate-300 px-3 py-2 tabular-nums">
                          {fields.consentDateRange}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Guardian Explanation / Note
                        </td>
                        <td className="border border-slate-300 px-3 py-5 leading-relaxed whitespace-pre-wrap">
                          {fields.consentDetails ||
                            'I, the parent/guardian named above, hereby grant permission / submit this official excuse note for my child at Gefersa Academy Primary School.'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {selectedForm === 'exam_cover_form' && (
                <div className="space-y-4 text-xs">
                  <table className="w-full border-collapse border border-slate-300">
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold w-1/4">
                          Teacher Name / Barsiisaa
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-bold text-[#0b3936]">
                          {fields.teacherName || userProfile?.displayName || '____________________'}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold w-1/4">
                          Grade / Kutaa
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-semibold">
                          {fields.gradeName}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Subject / Gosa Barnootaa
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-semibold">
                          {fields.subjectName}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Assessment Type
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-bold text-[#0d7c66]">
                          {fields.assessmentType} · {fields.semester}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Time Allowed / Sa’aatii
                        </td>
                        <td className="border border-slate-300 px-3 py-2">{fields.examDuration}</td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Total Marks / Copies
                        </td>
                        <td className="border border-slate-300 px-3 py-2 tabular-nums font-semibold">
                          {fields.totalMarks} Marks · {fields.copiesNeeded} Copies
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                          Instructions &amp; Moderation
                        </td>
                        <td colSpan={3} className="border border-slate-300 px-3 py-3 leading-relaxed">
                          {fields.examNotes}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="p-3 rounded-lg border border-slate-300 bg-[#f8fbf9] text-[11px] space-y-1">
                    <div className="font-bold text-[#0b3936]">
                      Registrar &amp; Academic Office Verification Checklist:
                    </div>
                    <div>
                      [ &nbsp;] Curriculum Match (KG-1 – Grade 8) &nbsp;&nbsp; [ &nbsp;] Clear Questions &amp; Answer Key Attached &nbsp;&nbsp; [ &nbsp;] Approved for Printing
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Official Signature & Stamp Footer */}
            <footer className="pt-8 mt-8 space-y-6">
              <div className="grid grid-cols-3 gap-5 items-end text-[11px]">
                <div>
                  <div className="h-10 border-b border-slate-400" />
                  <div className="font-bold text-slate-800 mt-1">
                    Applicant / Parent / Teacher
                  </div>
                  <div className="text-slate-500">Signature &amp; Date</div>
                </div>
                <div>
                  <div className="h-10 border-b border-slate-400" />
                  <div className="font-bold text-slate-800 mt-1">
                    Registrar / Finance Office
                  </div>
                  <div className="text-slate-500">Verified By</div>
                </div>
                <div className="border border-dashed border-slate-400 rounded-lg h-20 flex flex-col items-center justify-center text-center p-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Official Stamp &amp; Approval
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Chaappaa Mana Barumsaa
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t-2 border-[#0b3936] flex items-center justify-between text-[10px] text-slate-500 tabular-nums">
                <span>
                  {schoolName} · {activeMeta.code}
                </span>
                <span>{schoolEmail}</span>
              </div>
            </footer>
          </article>
        </section>
      </div>
    </div>
  );
}
