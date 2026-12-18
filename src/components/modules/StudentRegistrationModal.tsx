import React, { useState } from 'react';
import { AlertCircle, Plus, X } from 'lucide-react';
import type { AppLanguage, UserRole } from '../../types/school';

export type ApprovalStatus = 'APPROVED' | 'PENDING_APPROVAL' | 'REJECTED';

export type GradeLevel =
  | 'KG-1'
  | 'KG-2'
  | 'KG-3'
  | 'Grade 1'
  | 'Grade 2'
  | 'Grade 3'
  | 'Grade 4'
  | 'Grade 5'
  | 'Grade 6'
  | 'Grade 7'
  | 'Grade 8';

export interface StudentRecord {
  admNo: string;
  fullName: string;
  gender: 'Dhiira' | 'Dubara';
  dob: string;
  grade: GradeLevel;
  parentName: string;
  phone: string;
  address: string;
  session: string;
  notes?: string;
  status: ApprovalStatus;
  submittedByRole: UserRole;
  createdAt: string;
}

export const STUDENT_GRADES: GradeLevel[] = [
  'KG-1',
  'KG-2',
  'KG-3',
  'Grade 1',
  'Grade 2',
  'Grade 3',
  'Grade 4',
  'Grade 5',
  'Grade 6',
  'Grade 7',
  'Grade 8',
];

export const GRADE_TO_CLASS_ID: Record<GradeLevel, string> = {
  'KG-1': 'cls_kg1',
  'KG-2': 'cls_kg2',
  'KG-3': 'cls_kg3',
  'Grade 1': 'cls_grade1',
  'Grade 2': 'cls_grade2',
  'Grade 3': 'cls_grade3',
  'Grade 4': 'cls_grade4',
  'Grade 5': 'cls_grade5',
  'Grade 6': 'cls_grade6',
  'Grade 7': 'cls_grade7',
  'Grade 8': 'cls_grade8',
};

interface StudentRegistrationModalProps {
  userRole: UserRole;
  language?: AppLanguage;
  session?: string;
  existingCount?: number;
  onSaveStudent: (student: StudentRecord) => Promise<void> | void;
  onApproveStudent?: (admNo: string) => void;
  onRejectStudent?: (admNo: string) => void;
}

export const StudentRegistrationModal: React.FC<StudentRegistrationModalProps> = ({
  userRole,
  language = 'om',
  session = '2026–27',
  existingCount = 0,
  onSaveStudent,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const canRegister = userRole === 'admin' || userRole === 'teacher';
  const requiresApproval = userRole === 'teacher';

  const generateAdmNo = () => {
    const seq = String(existingCount + 1).padStart(4, '0');
    const yearSuffix = session.replace(/\D/g, '').slice(-2) || '27';
    return `GA-${yearSuffix}-${seq}`;
  };

  const [admNo, setAdmNo] = useState(generateAdmNo);
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'Dhiira' | 'Dubara'>('Dhiira');
  const [dob, setDob] = useState('');
  const [grade, setGrade] = useState<GradeLevel>('KG-1');
  const [parentName, setParentName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!canRegister) {
    return null;
  }

  const openModal = () => {
    setAdmNo(generateAdmNo());
    setError(null);
    setIsOpen(true);
  };

  const resetAndClose = () => {
    setFullName('');
    setGender('Dhiira');
    setDob('');
    setGrade('KG-1');
    setParentName('');
    setPhone('');
    setAddress('');
    setNotes('');
    setError(null);
    setSubmitting(false);
    setIsOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!admNo.trim() || !fullName.trim() || !parentName.trim() || !phone.trim() || !dob) {
      setError(
        language === 'om'
          ? 'Maaloo dirreewwan dirqama guutamuu qaban hunda guutaa.'
          : 'Please complete all required fields.'
      );
      return;
    }

    const cleanedPhone = phone.replace(/[\s-]/g, '').trim();
    if (!/^(\+251|0)?9\d{8}$/.test(cleanedPhone)) {
      setError(
        language === 'om'
          ? 'Lakkoofsi bilbilaa sirrii miti (fkn: 0911223344 ykn +251911223344).'
          : 'Invalid Ethiopian phone number (e.g., 0911223344 or +251911223344).'
      );
      return;
    }

    const status: ApprovalStatus = requiresApproval ? 'PENDING_APPROVAL' : 'APPROVED';

    setSubmitting(true);
    try {
      await onSaveStudent({
        admNo: admNo.trim(),
        fullName: fullName.trim(),
        gender,
        dob,
        grade,
        parentName: parentName.trim(),
        phone: cleanedPhone,
        address: address.trim(),
        session,
        notes: notes.trim() || undefined,
        status,
        submittedByRole: userRole,
        createdAt: new Date().toISOString(),
      });
      resetAndClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : language === 'om'
            ? 'Galmeen ol-kaa’amuu hin dandeenye. Irra deebi’ii yaali.'
            : 'Unable to save registration. Please try again.'
      );
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d7c66] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0a6351] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{language === 'om' ? 'Barataa Dabali' : 'Add Student'}</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-reg-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#dce4e0] bg-white p-6 shadow-xl my-6">
            <div className="mb-4 flex items-start justify-between gap-3 border-b border-[#e2e8e5] pb-3">
              <div>
                <h2
                  id="student-reg-title"
                  className="text-lg font-bold text-[#0b3936] font-heading"
                >
                  {language === 'om' ? 'Formii Galmee Barataa' : 'Student Registration Form'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {language === 'om'
                    ? `Bara Barnootaa: ${session} · KG-1 hanga Grade 8`
                    : `Academic Year: ${session} · KG-1 to Grade 8`}
                </p>
              </div>
              <button
                type="button"
                onClick={resetAndClose}
                aria-label={language === 'om' ? 'Cufi' : 'Close'}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {requiresApproval && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  {language === 'om' ? (
                    <>
                      Hubachiisa: Akka Barsiisaatti galmeen kun{' '}
                      <strong className="font-semibold">
                        Eeyyama Adimiinii Eegaa Jira (Pending Approval)
                      </strong>{' '}
                      ta&apos;ee ol-kaa&apos;ama.
                    </>
                  ) : (
                    <>
                      Note: Submissions from Teachers are saved as{' '}
                      <strong className="font-semibold">Pending Approval</strong> until an
                      Administrator verifies and approves them.
                    </>
                  )}
                </div>
              </div>
            )}

            {error && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {language === 'om' ? 'Lak. Galmee (ADM NO) *' : 'Admission No (ADM NO) *'}
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={admNo}
                    onChange={(e) => setAdmNo(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#dce4e0] px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0d7c66]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {language === 'om'
                      ? 'Kutaa (KG-1 – Grade 8) *'
                      : 'Grade (KG-1 – Grade 8) *'}
                  </label>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value as GradeLevel)}
                    className="mt-1 w-full rounded-lg border border-[#dce4e0] bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#0d7c66]"
                  >
                    {STUDENT_GRADES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {language === 'om' ? 'Maqaa Guutuu Barataa *' : 'Student Full Name *'}
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={language === 'om' ? 'Fkn: Caaltuu Tolosaa' : 'e.g. Chaltu Tolosa'}
                  className="mt-1 w-full rounded-lg border border-[#dce4e0] px-3 py-2 text-sm focus:outline-none focus:border-[#0d7c66]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {language === 'om' ? 'Saala' : 'Gender'}
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as 'Dhiira' | 'Dubara')}
                    className="mt-1 w-full rounded-lg border border-[#dce4e0] bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#0d7c66]"
                  >
                    <option value="Dhiira">{language === 'om' ? 'Dhiira' : 'Male (Dhiira)'}</option>
                    <option value="Dubara">{language === 'om' ? 'Dubara' : 'Female (Dubara)'}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {language === 'om' ? 'Guyyaa Dhalootaa *' : 'Date of Birth *'}
                  </label>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#dce4e0] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#0d7c66]"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {language === 'om' ? 'Maatii / Eegduu *' : 'Parent / Guardian *'}
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    placeholder={
                      language === 'om' ? 'Maqaa abbaa ykn haadhaa' : 'Father or mother name'
                    }
                    className="mt-1 w-full rounded-lg border border-[#dce4e0] px-3 py-2 text-sm focus:outline-none focus:border-[#0d7c66]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {language === 'om' ? 'Lakkoofsa Bilbilaa *' : 'Phone Number *'}
                  </label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0911223344"
                    className="mt-1 w-full rounded-lg border border-[#dce4e0] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#0d7c66]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {language === 'om' ? 'Teessoo (Ganda / Naannoo)' : 'Address (Sub-city / Kebele)'}
                </label>
                <input
                  type="text"
                  maxLength={250}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Fkn: Gefersa Burayu"
                  className="mt-1 w-full rounded-lg border border-[#dce4e0] px-3 py-2 text-sm focus:outline-none focus:border-[#0d7c66]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {language === 'om' ? 'Yaada Dabalataa' : 'Additional Notes'}
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    language === 'om'
                      ? 'Raawwii fayyaa ykn odeeffannoo barbaachisaa...'
                      : 'Medical notes or relevant student details...'
                  }
                  className="mt-1 w-full rounded-lg border border-[#dce4e0] px-3 py-2 text-sm focus:outline-none focus:border-[#0d7c66]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#e2e8e5] pt-4">
                <button
                  type="button"
                  onClick={resetAndClose}
                  disabled={submitting}
                  className="rounded-lg border border-[#dce4e0] px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {language === 'om' ? 'Dhiisi' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#0d7c66] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0a6351] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  {submitting
                    ? language === 'om'
                      ? 'Ol-kaa’aa jira...'
                      : 'Saving...'
                    : requiresApproval
                      ? language === 'om'
                        ? 'Eeyyama Adimiiniif Ergi'
                        : 'Submit for Admin Approval'
                      : language === 'om'
                        ? 'Galmee Ol-kaa’i'
                        : 'Save Registration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
