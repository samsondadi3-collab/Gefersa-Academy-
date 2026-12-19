import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Database,
  FileSpreadsheet,
  Globe,
  GraduationCap,
  LogIn,
  LogOut,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSchoolData } from '../context/SchoolDataContext';
import { UI_COPY } from '../i18n/translations';
import { PRIMARY_GRADE_OPTIONS, sortClassesByGrade } from '../types/school';
import { BrandLogo } from './BrandLogo';
import { PolicyModal } from './PolicyModal';

const REG_DRAFT_KEY = 'gefersa_reg_draft';

interface RegDraft {
  fullName: string;
  phone: string;
  requestedRole: 'student' | 'teacher' | 'parent' | 'finance';
  classId: string;
  className: string;
  gender: 'Male' | 'Female' | 'Other';
  guardianName: string;
  guardianPhone: string;
  address: string;
}

export function LoginScreen() {
  const {
    user,
    userProfile,
    myRequest,
    language,
    setLanguage,
    signInWithGoogle,
    signOut,
    submitRegistrationRequest,
    authError,
    clearAuthError,
  } = useAuth();
  const { classes } = useSchoolData();

  const copy = UI_COPY[language];
  const [portalMode, setPortalMode] = useState<'users' | 'admin'>('users');
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');

  const gradeOptions = sortClassesByGrade([
    ...PRIMARY_GRADE_OPTIONS.map(
      (opt) => classes.find((c) => c.id === opt.id) || { id: opt.id, name: opt.name }
    ),
    ...classes.filter((c) => !PRIMARY_GRADE_OPTIONS.some((opt) => opt.id === c.id)),
  ]);

  const [fullName, setFullName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [requestedRole, setRequestedRole] = useState<'student' | 'teacher' | 'parent' | 'finance'>('student');
  const [classId, setClassId] = useState(gradeOptions[0]?.id || 'cls_kg1');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Female');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [address, setAddress] = useState('');
  const [policyAccepted, setPolicyAccepted] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    if (user?.displayName && !fullName) {
      setFullName(user.displayName);
    }
  }, [user?.displayName, fullName]);

  // Auto-submit pending registration draft right after Google Sign-In completes
  useEffect(() => {
    if (!user || !userProfile || userProfile.status !== 'pending' || myRequest || autoSubmittedRef.current) {
      return;
    }
    const rawDraft = sessionStorage.getItem(REG_DRAFT_KEY);
    if (!rawDraft) return;
    autoSubmittedRef.current = true;
    try {
      const draft = JSON.parse(rawDraft) as RegDraft;
      sessionStorage.removeItem(REG_DRAFT_KEY);
      if (draft.fullName?.trim()) {
        setSubmitting(true);
        void submitRegistrationRequest(draft).finally(() => setSubmitting(false));
      }
    } catch {
      sessionStorage.removeItem(REG_DRAFT_KEY);
    }
  }, [user, userProfile, myRequest, submitRegistrationRequest]);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    const selectedClass = gradeOptions.find((c) => c.id === classId);
    const payload: RegDraft = {
      fullName: fullName.trim(),
      phone: phone.trim(),
      requestedRole,
      classId: requestedRole === 'student' || requestedRole === 'parent' ? selectedClass?.id || '' : '',
      className: requestedRole === 'student' || requestedRole === 'parent' ? selectedClass?.name || '' : '',
      gender,
      guardianName:
        requestedRole === 'student' || requestedRole === 'parent' ? guardianName.trim() : '',
      guardianPhone: requestedRole === 'student' ? guardianPhone.trim() : '',
      address: address.trim(),
    };

    if (!user) {
      sessionStorage.setItem(REG_DRAFT_KEY, JSON.stringify(payload));
      autoSubmittedRef.current = false;
      setSubmitting(true);
      try {
        await signInWithGoogle();
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      await submitRegistrationRequest(payload);
    } finally {
      setSubmitting(false);
    }
  };

  const renderRegistrationForm = (isPreAuth: boolean) => (
    <form onSubmit={handleRequestSubmit} className="space-y-3.5">
      {user && (
        <div className="p-3 rounded-lg bg-[#f6f8f7] border border-[#dce4e0] text-xs text-slate-600 flex items-center justify-between gap-2">
          <span className="truncate">
            {language === 'om' ? 'Akkaawuntii mirkanaa’e:' : 'Verified Google account:'}{' '}
            <strong className="text-[#0b3936]">{user.email}</strong>
          </span>
          <button
            type="button"
            onClick={signOut}
            className="text-rose-600 font-semibold hover:underline shrink-0"
          >
            {copy.signOut}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            {language === 'om' ? 'Maqaa Guutuu *' : 'Full Name *'}
          </label>
          <input
            type="text"
            required
            maxLength={120}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder={language === 'om' ? 'Maqaa guutuu galchi' : 'Student or applicant full name'}
            className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0d7c66]/20 focus:border-[#0d7c66]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            {language === 'om' ? 'Gahee Galmee *' : 'Registering As *'}
          </label>
          <select
            value={requestedRole}
            onChange={(e) =>
              setRequestedRole(e.target.value as 'student' | 'teacher' | 'parent' | 'finance')
            }
            className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0d7c66]/20 focus:border-[#0d7c66]"
          >
            <option value="student">
              {language === 'om' ? 'Barataa (KG-1 – Kutaa 8)' : 'Student (KG-1 – Grade 8)'}
            </option>
            <option value="parent">
              {language === 'om' ? 'Maatii Barataa' : 'Parent / Guardian'}
            </option>
            <option value="teacher">{language === 'om' ? 'Barsiisaa' : 'Teacher'}</option>
            <option value="finance">
              {language === 'om' ? 'Hojjetaa Faayinaansii' : 'Finance Staff'}
            </option>
          </select>
        </div>
      </div>

      {(requestedRole === 'student' || requestedRole === 'parent') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {requestedRole === 'parent'
                ? language === 'om'
                  ? 'Kutaa Barataa Keessanii (KG-1 – 8)'
                  : "Child's Grade (KG-1 – 8)"
                : language === 'om'
                  ? 'Kutaa Filadhu (KG-1 – 8) *'
                  : 'Select Grade (KG-1 – 8) *'}
            </label>
            <select
              required={requestedRole === 'student'}
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0d7c66]/20 focus:border-[#0d7c66]"
            >
              {gradeOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          {requestedRole === 'student' ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {language === 'om' ? 'Saala' : 'Gender'}
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Male' | 'Female' | 'Other')}
                className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0d7c66]/20 focus:border-[#0d7c66]"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {language === 'om' ? 'Maqaa Barataa Keessanii *' : 'Child / Student Full Name *'}
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder={language === 'om' ? 'Maqaa barataa barressi...' : 'Student full name'}
                className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0d7c66]/20 focus:border-[#0d7c66]"
              />
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            {language === 'om' ? 'Bilbila' : 'Phone Number'}
          </label>
          <input
            type="tel"
            maxLength={30}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+251..."
            className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0d7c66]/20 focus:border-[#0d7c66]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            {language === 'om' ? 'Teessoo Manaa' : 'Home Address'}
          </label>
          <input
            type="text"
            maxLength={250}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Burayu / Gefersa..."
            className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0d7c66]/20 focus:border-[#0d7c66]"
          />
        </div>
      </div>

      {requestedRole === 'student' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {language === 'om' ? 'Maqaa Maatii / Guddistuu' : 'Parent / Guardian Name'}
            </label>
            <input
              type="text"
              maxLength={140}
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
              placeholder="Parent full name"
              className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0d7c66]/20 focus:border-[#0d7c66]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {language === 'om' ? 'Bilbila Maatii' : 'Parent Phone'}
            </label>
            <input
              type="tel"
              maxLength={30}
              value={guardianPhone}
              onChange={(e) => setGuardianPhone(e.target.value)}
              placeholder="+251..."
              className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0d7c66]/20 focus:border-[#0d7c66]"
            />
          </div>
        </div>
      )}

      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
        <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
        <span>
          {language === 'om'
            ? 'Hubachiisa: Fayyadamtoonni haaraan hundi hanga Adimiiniin mirkaneessutti (Approve godhutti) eeyyama eegaa turu.'
            : 'Admin Approval Required: New user accounts stay Pending until reviewed and approved by the School Administrator.'}
        </span>
      </div>

      <label className="flex items-start gap-2.5 pt-1 text-xs text-slate-600 cursor-pointer select-none">
        <input
          type="checkbox"
          required
          checked={policyAccepted}
          onChange={(e) => setPolicyAccepted(e.target.checked)}
          className="mt-0.5 rounded border-[#dce4e0] text-[#0d7c66] focus:ring-[#0d7c66]"
        />
        <span className="leading-relaxed">
          {copy.policyAgreeLabel}{' '}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              setPolicyOpen(true);
            }}
            className="text-[#0d7c66] font-semibold underline hover:text-[#0b3936]"
          >
            {copy.policyLink}
          </button>
        </span>
      </label>

      <div className="flex items-center gap-2 pt-1">
        <button
          type="submit"
          disabled={submitting || !policyAccepted}
          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0d7c66] text-white text-sm font-semibold rounded-lg hover:bg-[#0a6351] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
        >
          <UserPlus className="w-4 h-4 shrink-0" />
          {submitting
            ? language === 'om'
              ? 'Ergaa jira...'
              : 'Submitting...'
            : isPreAuth
              ? copy.verifyAndRegister
              : copy.submitRequest}
        </button>
        {!isPreAuth && (
          <button
            type="button"
            onClick={signOut}
            className="px-3 py-2.5 border border-[#dce4e0] text-slate-600 text-sm font-medium rounded-lg hover:bg-[#f6f8f7] shrink-0"
            title={copy.signOut}
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>

      {isPreAuth && (
        <p className="text-[11px] text-slate-500 text-center pt-1">
          {language === 'om'
            ? 'Galmeen erga Google dhaan mirkanaa’ee booda gara Adimiiniitti ergama.'
            : 'Clicking above verifies your Google email and submits your registration directly to School Administration.'}
        </p>
      )}
    </form>
  );

  const cardHeading = !user
    ? authTab === 'login'
      ? portalMode === 'admin'
        ? language === 'om'
          ? 'Kutaa Adimiiniitti Seeni'
          : 'Admin Portal Sign In'
        : copy.signInTitle
      : copy.registerTitle
    : userProfile?.status === 'inactive' || myRequest?.status === 'disapproved'
      ? language === 'om'
        ? 'Akkaawuntiin Hin Mirkanaa’in / Cufameera'
        : 'Registration Declined or Inactive'
      : myRequest
        ? language === 'om'
          ? 'Eeyyama Adimiinii Eegaa Jira'
          : 'Awaiting Admin Approval'
        : copy.pendingTitle;

  const cardSubheading = !user
    ? authTab === 'login'
      ? portalMode === 'admin'
        ? language === 'om'
          ? 'Bulchitoonni mirkanaa’an Google dhaan seenuun gabaasaalee fi hojii to’atu.'
          : 'Use your verified Administrator Google account to manage admissions, reports, and campus governance.'
        : copy.signInSubtitle
      : copy.registerSubtitle
    : userProfile?.status === 'inactive' || myRequest?.status === 'disapproved'
      ? language === 'om'
        ? 'Gaaffiin galmee keessanii hin mirkanaa’in ykn akkaawuntiin hojii irraa dhaabameera. Bulchiinsa mana barumsaa qunnamaa.'
        : 'This registration was declined or set inactive by Administration. Contact the school office for assistance.'
      : myRequest
        ? copy.requestSubmitted
        : copy.pendingSubtitle;

  const checklistItems =
    portalMode === 'users'
      ? [
          {
            icon: GraduationCap,
            text:
              language === 'om'
                ? 'Galmee mana taa’anii KG-1 hanga Kutaa 8, galmee tokkicha keessatti'
                : 'Admissions KG-1 to Grade 8, kept in one unified register',
          },
          {
            icon: CreditCard,
            text:
              language === 'om'
                ? 'Kaffaltii Telebirr / CBE Birr fi mirkaneessa faayinaansii'
                : 'Fee receipts with Telebirr & CBE Birr verification',
          },
          {
            icon: FileSpreadsheet,
            text:
              language === 'om'
                ? 'Qormaata, kaardii qabxii fi maatiriyaalii dubbisaa kutaa hundaa'
                : 'Exams, marksheets, report cards & grade materials',
          },
          {
            icon: Database,
            text:
              language === 'om'
                ? 'Kuusaa nageenya qabu (Cloud Firestore) yeroo hunda argamu'
                : 'Safe Cloud Firestore backup accessible anywhere',
          },
        ]
      : [
          {
            icon: BarChart3,
            text:
              language === 'om'
                ? 'Wiirtuu Gabaasaa Adimiinii: qabxii barsiisotaa, baay’ina barattootaa fi faayinaansii'
                : 'Central Admin Reports Hub for teacher marks, counts & finance',
          },
          {
            icon: Users,
            text:
              language === 'om'
                ? 'Gaaffii galmee mirkaneessuu fi eeyyama Admin kennuu'
                : 'Approve home admissions and assign staff or Admin access',
          },
          {
            icon: BookOpen,
            text:
              language === 'om'
                ? 'Kutaawwan KG-1 – Kutaa 8, sagantaa fi kaaleendarii bulchuu'
                : 'Manage KG-1 – Grade 8 classes, exams, schedules & campus notices',
          },
          {
            icon: Database,
            text:
              language === 'om'
                ? 'Kuusaa nageenya qabu fi seera iccitii mana barumsaa'
                : 'Protected Cloud Firestore storage & strict access controls',
          },
        ];

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* Left Mint Brand & Feature Showcase Panel */}
        <section className="lg:col-span-5 bg-[#e6f3ec] border-b lg:border-b-0 lg:border-r border-[#d1e7db] px-6 sm:px-10 py-8 lg:py-12 flex flex-col justify-between">
          <div className="space-y-7 max-w-md mx-auto w-full">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <BrandLogo size="lg" className="!h-[88px] !w-[184px] shadow-sm" />
                <div>
                  <div className="text-lg font-extrabold text-[#0b3936] font-heading leading-tight">
                    Gefersa Academy
                  </div>
                  <div className="text-xs font-medium text-[#0d7c66]">
                    Burayu / Oromia · KG-1 – Grade 8
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'om' : 'en')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#cfe2d7] rounded-lg text-xs font-semibold text-[#0b3936] hover:bg-[#f6f8f7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-[#0d7c66]" />
                {language === 'en' ? 'Afaan Oromoo' : 'English'}
              </button>
            </div>

            <div className="space-y-2.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0b3936] font-heading leading-tight">
                {language === 'om'
                  ? 'Mana Barumsaa Sadarkaa 1ffaa Gafarsaa Akkaadaamii'
                  : 'Gefersa Academy School Management'}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {language === 'om'
                  ? 'Galmee barattootaa, kaffaltii, hordoffii, qormaata fi maatiriyaalii barnootaa bakka tokkotti.'
                  : 'Admissions, fees, attendance, exams, and grade learning materials kept in one clear workspace.'}
              </p>
            </div>

            {/* Distinct Portal Toggle */}
            <div className="bg-white/90 border border-[#cfe2d7] rounded-lg p-1 inline-flex gap-1">
              <button
                type="button"
                onClick={() => setPortalMode('users')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  portalMode === 'users'
                    ? 'bg-[#0d7c66] text-white'
                    : 'text-[#0b3936] hover:bg-[#e6f3ec]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                {copy.userPortalLabel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPortalMode('admin');
                  setAuthTab('login');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  portalMode === 'admin'
                    ? 'bg-[#0b3936] text-white'
                    : 'text-[#0b3936] hover:bg-[#e6f3ec]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {copy.adminPortalLabel}
              </button>
            </div>

            {/* Concise 4-item checklist */}
            <ul className="space-y-3 pt-1">
              {checklistItems.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-[#0f2422]">
                    <span className="w-6 h-6 rounded-md bg-white border border-[#cfe2d7] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-3.5 h-3.5 text-[#0d7c66]" />
                    </span>
                    <span className="leading-snug text-xs sm:text-sm font-medium text-slate-700">
                      {item.text}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-[#cfe2d7] rounded-md text-xs font-semibold text-[#0b3936] tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[#d97706]" />
              {language === 'om' ? 'Bara Barnootaa 2025–26' : 'Session 2025–26'}
            </div>
          </div>

          <div className="max-w-md mx-auto w-full pt-8 mt-8 border-t border-[#cfe2d7] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              {language === 'om'
                ? 'Mana Barumsaa Sad. 1ffaa · KG-1 – Kutaa 8'
                : 'Primary School ERP · KG-1 – Grade 8'}
            </span>
            <button
              type="button"
              onClick={() => setPolicyOpen(true)}
              className="font-semibold text-[#0d7c66] hover:underline"
            >
              {copy.policyLink}
            </button>
          </div>
        </section>

        {/* Right Crisp Sign In / Register Panel */}
        <section className="lg:col-span-7 bg-white px-6 sm:px-10 py-10 flex items-center justify-center">
          <div className="w-full max-w-md space-y-6">
            {!user && (
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#f6f8f7] border border-[#dce4e0] rounded-lg">
                <button
                  type="button"
                  onClick={() => setAuthTab('login')}
                  className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    authTab === 'login'
                      ? 'bg-[#0b3936] text-white'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  {copy.loginTab}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPortalMode('users');
                    setAuthTab('register');
                  }}
                  className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    authTab === 'register'
                      ? 'bg-[#0d7c66] text-white'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {copy.registerTab}
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0d7c66]">
                {portalMode === 'admin' && authTab === 'login'
                  ? copy.adminPortalLabel
                  : copy.userPortalLabel}
              </div>
              <h2 className="text-2xl font-bold text-[#0b3936] font-heading">{cardHeading}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{cardSubheading}</p>
            </div>

            {authError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start justify-between gap-2">
                <span>{authError}</span>
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="text-rose-800 font-semibold hover:underline"
                >
                  ×
                </button>
              </div>
            )}

            {!user ? (
              authTab === 'login' ? (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={signInWithGoogle}
                    className={`w-full flex items-center justify-center gap-3 px-4 py-3 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      portalMode === 'admin'
                        ? 'bg-[#0b3936] hover:bg-[#0d4d49]'
                        : 'bg-[#0d7c66] hover:bg-[#0a6351]'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#FFFFFF"
                        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
                      />
                    </svg>
                    {portalMode === 'admin'
                      ? language === 'om'
                        ? 'Kutaa Adimiiniitti Google dhaan Seeni'
                        : 'Sign in to Admin Portal'
                      : copy.signInGoogle}
                    <ArrowRight className="w-4 h-4 opacity-80 shrink-0" />
                  </button>

                  {portalMode === 'users' && (
                    <button
                      type="button"
                      onClick={() => setAuthTab('register')}
                      className="w-full py-2.5 px-4 border border-[#dce4e0] rounded-lg text-xs font-semibold text-[#0b3936] hover:bg-[#f6f8f7] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-[#0d7c66]" />
                      {language === 'om'
                        ? 'Barataa, maatii ykn barsiisaa haaraa? Asitti galmaa’i'
                        : 'New student, parent, or teacher? Register here'}
                    </button>
                  )}

                  <div className="pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-500">
                    <div className="flex items-start gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#0d7c66] shrink-0 mt-0.5" />
                      <span>
                        {portalMode === 'admin'
                          ? language === 'om'
                            ? 'Bulchitoonni mirkanaa’an qofti Kutaa Adimiinii fi gabaasaalee seenuu danda’u.'
                            : 'Verified Administrators enter the Admin & Reports Portal; campus accounts automatically enter their designated portal.'
                          : language === 'om'
                            ? 'Barattoonni, maatiin, barsiisonni fi faayinaansiin kutaa fayyadamtootaa ofii seenu.'
                            : 'Teachers, parents, students & finance staff enter their dedicated Campus User workspace.'}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {renderRegistrationForm(true)}
                  <div className="pt-3 border-t border-slate-100 text-center">
                    <button
                      type="button"
                      onClick={() => setAuthTab('login')}
                      className="text-xs font-semibold text-[#0d7c66] hover:underline"
                    >
                      {language === 'om'
                        ? 'Kanaan dura galmoofteettaa? Seeni (Log In)'
                        : 'Already registered or active? Sign in instead'}
                    </button>
                  </div>
                </div>
              )
            ) : userProfile?.status === 'inactive' || myRequest?.status === 'disapproved' ? (
              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1.5">
                  <div className="font-semibold">
                    {myRequest?.status === 'disapproved'
                      ? language === 'om'
                        ? 'Gaaffiin Galmee Haqameera'
                        : 'Registration Request Declined'
                      : language === 'om'
                        ? 'Akkaawuntiin Cufameera'
                        : 'Account Inactive'}
                  </div>
                  <p>
                    {language === 'om'
                      ? `Akkaawuntiin ${userProfile?.email || user.email} yeroof eeyyama seensaa hin qabu. Adimiiniin mana barumsaa yoo mirkaneesse qofa banama.`
                      : `Account ${userProfile?.email || user.email} is currently inactive or declined. Only School Administration can activate access.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-[#dce4e0] text-slate-700 text-sm font-medium rounded-lg hover:bg-[#f6f8f7] transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4" />
                  {copy.signOut}
                </button>
              </div>
            ) : myRequest ? (
              <div className="space-y-5">
                <div className="p-4 rounded-lg bg-[#f6f8f7] border border-[#dce4e0] space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#0b3936]">
                    <div className="flex items-center gap-2">
                      {myRequest.status === 'approved' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                      )}
                      <span>
                        {myRequest.status === 'approved'
                          ? language === 'om'
                            ? 'Mirkanaa’eera (Activating...)'
                            : 'Approved by Admin'
                          : language === 'om'
                            ? 'Eeyyama Adimiinii Eegaa Jira'
                            : 'Pending Admin Approval'}
                      </span>
                    </div>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-900 uppercase">
                      {myRequest.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 space-y-1">
                    <div>
                      <span className="text-slate-400">Applicant:</span>{' '}
                      <span className="font-semibold text-slate-900">{myRequest.fullName}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Role &amp; Grade:</span>{' '}
                      <span className="capitalize font-medium text-slate-900">{myRequest.requestedRole}</span>
                      {myRequest.className ? ` · ${myRequest.className}` : ''}
                    </div>
                    {myRequest.phone && (
                      <div>
                        <span className="text-slate-400">Phone:</span> {myRequest.phone}
                      </div>
                    )}
                    {myRequest.guardianName && (
                      <div>
                        <span className="text-slate-400">
                          {myRequest.requestedRole === 'parent' ? 'Child / Student:' : 'Parent / Guardian:'}
                        </span>{' '}
                        {myRequest.guardianName}{' '}
                        {myRequest.guardianPhone ? `(${myRequest.guardianPhone})` : ''}
                      </div>
                    )}
                    <div>
                      <span className="text-slate-400">Email:</span> {myRequest.email}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={signOut}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-[#dce4e0] text-slate-700 text-sm font-medium rounded-lg hover:bg-[#f6f8f7] transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4" />
                  {copy.signOut}
                </button>
              </div>
            ) : (
              renderRegistrationForm(false)
            )}
          </div>
        </section>
      </div>

      <PolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} language={language} />
    </div>
  );
}
