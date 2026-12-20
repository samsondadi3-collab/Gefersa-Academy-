import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  LogOut,
  Mail,
  MapPin,
  Menu,
  Phone,
  Search,
  ShieldCheck,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSchoolData } from '../context/SchoolDataContext';
import { UI_COPY } from '../i18n/translations';
import { PRIMARY_GRADE_OPTIONS, sortClassesByGrade } from '../types/school';
import { BrandLogo } from './BrandLogo';
import { PolicyModal } from './PolicyModal';
import { TwilightBackdrop } from './TwilightBackdrop';

const REG_DRAFT_KEY = 'gefersa_reg_draft';

type NavTab = 'home' | 'service' | 'contact' | 'about';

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

const inputUnderlineCls =
  'w-full px-0 py-2 text-sm bg-transparent border-0 border-b border-white/75 text-white placeholder:text-white/65 focus:outline-none focus:border-[#5a8fff] transition-colors rounded-none';

const selectUnderlineCls =
  'w-full px-0 py-2 text-sm bg-transparent border-0 border-b border-white/75 text-white focus:outline-none focus:border-[#5a8fff] transition-colors rounded-none cursor-pointer [&>option]:bg-[#1b314f] [&>option]:text-white';

const labelCls = 'block text-xs font-medium text-white/85 mb-0.5 tracking-wide';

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
  const [activeNav, setActiveNav] = useState<NavTab>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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

  const servicesList = useMemo(
    () => [
      {
        icon: GraduationCap,
        title: language === 'om' ? 'Galmee & Darbiinsa Kutaa' : 'Admissions & Promotion',
        desc:
          language === 'om'
            ? 'Galmee mana taa’anii KG-1 hanga Kutaa 8 fi darbiinsa kutaa ofumaa.'
            : 'Unified KG-1 to Grade 8 admissions and automated year-end student promotion.',
        tag: 'KG-1 – 8',
      },
      {
        icon: CreditCard,
        title: language === 'om' ? 'Kaffaltii & Nagahee (ETB)' : 'Fees & Official Receipts',
        desc:
          language === 'om'
            ? 'Kaffaltii Telebirr / CBE Birr / Cash fi nagahee A4/A5 lakkoofsa addaa qabu.'
            : 'Telebirr, CBE Birr & cash tracking with printable GA-RCP official fee receipts.',
        tag: 'Finance',
      },
      {
        icon: FileSpreadsheet,
        title: language === 'om' ? 'Qormaata & Kardii Gabaasaa' : 'Exams & A4 Report Cards',
        desc:
          language === 'om'
            ? 'Gabatee qormaataa, Admit Card, qabxii, sadarkaa fi kardii gabaasaa A4.'
            : 'Exam schedules, admit cards, locked marksheets, ranks & printable A4 report cards.',
        tag: 'Academics',
      },
      {
        icon: Users,
        title: language === 'om' ? 'Hordoffii & Ergaa SMS' : 'Attendance & SMS Alerts',
        desc:
          language === 'om'
            ? 'Cuunfaa hordoffii ji’aa, gabaasa Excel fi ergaa SMS maatiif.'
            : 'Daily attendance tracking, monthly Excel exports & guarded parent SMS alerts.',
        tag: 'Operations',
      },
      {
        icon: BarChart3,
        title: language === 'om' ? 'Mindaa & Payslip (Payroll)' : 'Payroll & Payslips',
        desc:
          language === 'om'
            ? 'Gibira 1395/2025, soorama 7% / 11% (walii gala 18%) fi payslip A4/A5.'
            : 'Ethiopian PAYE (1395/2025), 7%/11% pension & confidential printable payslips.',
        tag: 'Staff',
      },
      {
        icon: BookOpen,
        title: language === 'om' ? 'Kitaabotaa & Qabeenya' : 'Library & Inventory',
        desc:
          language === 'om'
            ? 'To’annoo kitaabota ergifaman, meeshaalee mana barumsaa fi backup JSON/Excel.'
            : 'Book lending, campus asset tracking in ETB & full JSON/Excel backup.',
        tag: 'Library',
      },
    ],
    [language]
  );

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return servicesList;
    return servicesList.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q)
    );
  }, [servicesList, searchQuery]);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (value.trim() && activeNav === 'home') {
      setActiveNav('service');
    }
  };

  const navItems: { id: NavTab; label: string }[] = [
    { id: 'home', label: language === 'om' ? 'Mana' : 'Home' },
    { id: 'service', label: language === 'om' ? 'Tajaajila' : 'Service' },
    { id: 'contact', label: language === 'om' ? 'Quunnamtii' : 'Contact' },
    { id: 'about', label: language === 'om' ? 'Waa’ee' : 'About' },
  ];

  const cardHeading = !user
    ? authTab === 'login'
      ? portalMode === 'admin'
        ? language === 'om'
          ? 'Adimiinii'
          : 'Admin Sign In'
        : language === 'om'
          ? 'Seeni'
          : 'Sign In'
      : language === 'om'
        ? 'Galmaa’i'
        : 'Sign Up'
    : userProfile?.status === 'inactive' || myRequest?.status === 'disapproved'
      ? language === 'om'
        ? 'Cufameera'
        : 'Account Inactive'
      : myRequest
        ? language === 'om'
          ? 'Eeyyama Eegaa Jira'
          : 'Pending Approval'
        : language === 'om'
          ? 'Galmee Xumuri'
          : 'Complete Sign Up';

  const renderRegistrationForm = (isPreAuth: boolean) => (
    <form onSubmit={handleRequestSubmit} className="space-y-4">
      {user && (
        <div className="px-3 py-2 rounded-lg bg-white/10 border border-white/25 text-xs text-white/90 flex items-center justify-between gap-2">
          <span className="truncate">
            {language === 'om' ? 'Akkaawuntii:' : 'Google:'}{' '}
            <strong className="text-white">{user.email}</strong>
          </span>
          <button
            type="button"
            onClick={signOut}
            className="text-[#fca5a5] font-semibold hover:underline shrink-0 cursor-pointer"
          >
            {copy.signOut}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={labelCls}>
            {language === 'om' ? 'Maqaa Guutuu *' : 'Full Name *'}
          </label>
          <input
            type="text"
            required
            maxLength={120}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder={language === 'om' ? 'Maqaa guutuu galchi' : 'Full name'}
            className={inputUnderlineCls}
          />
        </div>
        <div>
          <label className={labelCls}>
            {language === 'om' ? 'Gahee Galmee *' : 'Registering As *'}
          </label>
          <select
            value={requestedRole}
            onChange={(e) =>
              setRequestedRole(e.target.value as 'student' | 'teacher' | 'parent' | 'finance')
            }
            className={selectUnderlineCls}
          >
            <option value="student">
              {language === 'om' ? 'Barataa (KG-1 – 8)' : 'Student (KG-1 – 8)'}
            </option>
            <option value="parent">
              {language === 'om' ? 'Maatii Barataa' : 'Parent / Guardian'}
            </option>
            <option value="teacher">{language === 'om' ? 'Barsiisaa' : 'Teacher'}</option>
            <option value="finance">
              {language === 'om' ? 'Faayinaansii' : 'Finance Staff'}
            </option>
          </select>
        </div>
      </div>

      {(requestedRole === 'student' || requestedRole === 'parent') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>
              {requestedRole === 'parent'
                ? language === 'om'
                  ? 'Kutaa Barataa'
                  : "Child's Grade"
                : language === 'om'
                  ? 'Kutaa (KG-1 – 8) *'
                  : 'Grade (KG-1 – 8) *'}
            </label>
            <select
              required={requestedRole === 'student'}
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className={selectUnderlineCls}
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
              <label className={labelCls}>
                {language === 'om' ? 'Saala' : 'Gender'}
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Male' | 'Female' | 'Other')}
                className={selectUnderlineCls}
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
          ) : (
            <div>
              <label className={labelCls}>
                {language === 'om' ? 'Maqaa Barataa *' : 'Student Full Name *'}
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder={language === 'om' ? 'Maqaa barataa...' : 'Child full name'}
                className={inputUnderlineCls}
              />
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={labelCls}>
            {language === 'om' ? 'Bilbila' : 'Phone'}
          </label>
          <input
            type="tel"
            maxLength={30}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+251..."
            className={inputUnderlineCls}
          />
        </div>
        <div>
          <label className={labelCls}>
            {language === 'om' ? 'Teessoo' : 'Address'}
          </label>
          <input
            type="text"
            maxLength={250}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Burayu / Gefersa"
            className={inputUnderlineCls}
          />
        </div>
      </div>

      {requestedRole === 'student' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>
              {language === 'om' ? 'Maqaa Maatii' : 'Parent Name'}
            </label>
            <input
              type="text"
              maxLength={140}
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
              placeholder={language === 'om' ? 'Maqaa maatii...' : 'Parent full name'}
              className={inputUnderlineCls}
            />
          </div>
          <div>
            <label className={labelCls}>
              {language === 'om' ? 'Bilbila Maatii' : 'Parent Phone'}
            </label>
            <input
              type="tel"
              maxLength={30}
              value={guardianPhone}
              onChange={(e) => setGuardianPhone(e.target.value)}
              placeholder="+251..."
              className={inputUnderlineCls}
            />
          </div>
        </div>
      )}

      <div className="px-3 py-2 rounded-lg bg-[#f0a45a]/20 border border-[#f7c49a]/40 text-[11px] text-[#fff1e3] flex items-start gap-2">
        <Clock className="w-3.5 h-3.5 text-[#f9c35d] shrink-0 mt-0.5" />
        <span>
          {language === 'om'
            ? 'Galmeen haaraan hanga Adimiiniin mirkaneessutti eeyyama eegaa tura.'
            : 'New accounts remain Pending until approved by School Administration.'}
        </span>
      </div>

      <label className="flex items-start gap-2.5 text-xs text-white/85 cursor-pointer select-none">
        <input
          type="checkbox"
          required
          checked={policyAccepted}
          onChange={(e) => setPolicyAccepted(e.target.checked)}
          className="mt-0.5 rounded border-white/50 bg-transparent text-[#5a8fff] focus:ring-[#5a8fff]"
        />
        <span className="leading-snug">
          {copy.policyAgreeLabel}{' '}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              setPolicyOpen(true);
            }}
            className="text-[#9ec0ff] font-semibold underline hover:text-white cursor-pointer"
          >
            {copy.policyLink}
          </button>
        </span>
      </label>

      <div className="flex items-center gap-2 pt-1">
        <button
          type="submit"
          disabled={submitting || !policyAccepted}
          className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#5a8fff] hover:bg-[#487ef5] text-white text-sm font-semibold rounded-lg shadow-[0_10px_24px_rgba(90,143,255,0.35)] disabled:opacity-60 transition-colors cursor-pointer"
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
            className="px-3 py-2.5 bg-white/10 hover:bg-white/20 border border-white/30 text-white rounded-lg transition-colors shrink-0 cursor-pointer"
            title={copy.signOut}
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </form>
  );

  const renderInfoPanel = () => {
    if (activeNav === 'service') {
      return (
        <div className="w-full max-w-4xl backdrop-blur-xl bg-[#182942]/38 border border-white/30 rounded-2xl shadow-[0_24px_64px_rgba(10,20,40,0.48)] p-6 sm:p-8 text-white">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold font-heading tracking-tight">
                {language === 'om' ? 'Tajaajiloota Mana Barumsaa' : 'School Services'}
              </h2>
              <p className="text-xs sm:text-sm text-white/80 mt-1">
                {language === 'om'
                  ? 'Gafarsaa Akkaadaamii · KG-1 hanga Kutaa 8 · Burayu / Oromia'
                  : 'Gefersa Academy · KG-1 to Grade 8 · Burayu / Oromia'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveNav('home');
              }}
              className="px-4 py-2 rounded-lg bg-[#5a8fff] hover:bg-[#487ef5] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {language === 'om' ? 'Gara Seensaa' : 'Back to Sign In'}
            </button>
          </div>

          {filteredServices.length === 0 ? (
            <div className="py-10 text-center text-sm text-white/75">
              {language === 'om'
                ? `"${searchQuery}" jedhuuf tajaajilli hin argamne.`
                : `No services matched "${searchQuery}".`}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredServices.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl bg-white/10 hover:bg-white/16 border border-white/20 p-4 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className="w-8 h-8 rounded-lg bg-[#5a8fff]/25 border border-[#9ec0ff]/40 flex items-center justify-center">
                        <Icon className="w-4 h-4 text-[#c2d6ff]" />
                      </span>
                      <span className="text-[11px] font-medium text-[#f9c35d]">
                        {item.tag}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-white leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-xs text-white/75 mt-1.5 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    if (activeNav === 'contact') {
      return (
        <div className="w-full max-w-xl backdrop-blur-xl bg-[#182942]/38 border border-white/30 rounded-2xl shadow-[0_24px_64px_rgba(10,20,40,0.48)] p-6 sm:p-8 text-white space-y-5">
          <div className="text-center">
            <h2 className="text-2xl sm:text-3xl font-bold font-heading tracking-tight">
              {language === 'om' ? 'Nu Quunnamaa' : 'Contact Office'}
            </h2>
            <p className="text-xs sm:text-sm text-white/80 mt-1">
              {language === 'om'
                ? 'Waajjira Bulchiinsa Gafarsaa Akkaadaamii'
                : 'Gefersa Academy Administration Office'}
            </p>
          </div>

          <div className="space-y-3 border-y border-white/20 py-4 text-sm">
            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-[#f9c35d] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-white">
                  {language === 'om' ? 'Teessoo' : 'Location'}
                </div>
                <div className="text-xs text-white/80">Burayu / Gefersa, Oromia, Ethiopia</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Calendar className="w-4 h-4 text-[#9ec0ff] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-white">
                  {language === 'om' ? 'Sa’aatii Hojii' : 'Office Hours'}
                </div>
                <div className="text-xs text-white/80">
                  {language === 'om'
                    ? 'Wiixata – Jimaata · 2:00 – 11:00 (ET)'
                    : 'Monday – Friday · 8:00 AM – 5:00 PM (EAT)'}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="w-4 h-4 text-[#f7c49a] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-white">
                  {language === 'om' ? 'Deeggarsa Galmee & Kaffaltii' : 'Admissions & Fees Desk'}
                </div>
                <div className="text-xs text-white/80">
                  {language === 'om'
                    ? 'Bilbila waajjiraa fi SMS maatiif qofaaf fayyadamna.'
                    : 'Available on campus and through verified parent SMS notices.'}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="w-4 h-4 text-[#9ec0ff] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-white">
                  {language === 'om' ? 'Ergaa Portal' : 'Portal Messaging'}
                </div>
                <div className="text-xs text-white/80">
                  {language === 'om'
                    ? 'Seenuun waajjira bulchiinsaatiif ergaa kallattiin ergaa.'
                    : 'Sign in to submit inquiries or reports directly to Administration.'}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setActiveNav('home')}
              className="px-5 py-2.5 rounded-lg bg-[#5a8fff] hover:bg-[#487ef5] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {language === 'om' ? 'Gara Seensaa' : 'Back to Sign In'}
            </button>
            <button
              type="button"
              onClick={() => setPolicyOpen(true)}
              className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/30 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {copy.policyLink}
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="w-full max-w-2xl backdrop-blur-xl bg-[#182942]/38 border border-white/30 rounded-2xl shadow-[0_24px_64px_rgba(10,20,40,0.48)] p-6 sm:p-8 text-white space-y-5">
        <div className="text-center">
          <h2 className="text-2xl sm:text-3xl font-bold font-heading tracking-tight">
            {language === 'om' ? 'Waa’ee Gafarsaa Akkaadaamii' : 'About Gefersa Academy'}
          </h2>
          <p className="text-xs sm:text-sm text-[#f7c49a] mt-1 font-medium">
            {language === 'om'
              ? 'Mana Barumsaa Sadarkaa 1ffaa · KG-1 – Kutaa 8'
              : 'Primary School ERP · KG-1 – Grade 8 · Burayu / Oromia'}
          </p>
        </div>

        <p className="text-sm text-white/85 leading-relaxed text-center">
          {language === 'om'
            ? 'Gafarsaa Akkaadaamii barattoota, maatii, barsiisota, faayinaansii fi bulchiinsa mana barumsaa sirna tokko keessatti qindeessa. Galmee, kaffaltii Telebirr/CBE Birr, hordoffii, qormaata, kardii gabaasaa A4, mindaa hojjettootaa fi backup nageenya qabu dhiyeessa.'
            : 'Gefersa Academy brings students, parents, teachers, finance, and school administration into one secure workspace—covering admissions, Telebirr/CBE Birr receipts, attendance, exams, A4 report cards, payroll, library inventory, and full backups.'}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center pt-1">
          <div className="rounded-xl bg-white/10 border border-white/20 p-3.5">
            <GraduationCap className="w-5 h-5 text-[#9ec0ff] mx-auto mb-1.5" />
            <div className="text-sm font-bold">KG-1 – 8</div>
            <div className="text-[11px] text-white/75">
              {language === 'om' ? 'Kutaawwan Hundaa' : 'All Primary Grades'}
            </div>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/20 p-3.5">
            <Database className="w-5 h-5 text-[#f9c35d] mx-auto mb-1.5" />
            <div className="text-sm font-bold">Cloud Sync</div>
            <div className="text-[11px] text-white/75">
              {language === 'om' ? 'Backup Nageenya Qabu' : 'Protected Storage'}
            </div>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/20 p-3.5">
            <ShieldCheck className="w-5 h-5 text-[#9ec0ff] mx-auto mb-1.5" />
            <div className="text-sm font-bold">Role Access</div>
            <div className="text-[11px] text-white/75">
              {language === 'om' ? 'Iccitii & Eeyyama' : 'Verified Google Login'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              setPortalMode('users');
              setAuthTab('login');
              setActiveNav('home');
            }}
            className="px-5 py-2.5 rounded-lg bg-[#5a8fff] hover:bg-[#487ef5] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {language === 'om' ? 'Gara Seensaa' : 'Go to Sign In'}
          </button>
          <button
            type="button"
            onClick={() => setPolicyOpen(true)}
            className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/30 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {copy.policyLink}
          </button>
        </div>
      </div>
    );
  };

  const isWideCard = !user && authTab === 'register';

  return (
    <div className="min-h-screen relative flex flex-col text-white overflow-x-hidden">
      <TwilightBackdrop />

      {/* Transparent Floating Top Navigation Bar matching reference dusk mockup */}
      <header className="relative z-20 w-full max-w-7xl mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-4">
        {/* Brand Emblem Left */}
        <button
          type="button"
          onClick={() => setActiveNav('home')}
          className="flex items-center gap-3.5 text-left shrink-0 cursor-pointer group"
        >
          <span className="h-14 px-2.5 rounded-2xl border border-white/75 bg-white/95 backdrop-blur-md flex items-center justify-center overflow-hidden shadow-[0_8px_24px_rgba(10,20,40,0.3)] group-hover:scale-105 transition-transform">
            <BrandLogo size="md" className="!h-12 !w-[104px] !p-0.5 !bg-transparent !border-0 !shadow-none" />
          </span>
          <div className="hidden sm:block leading-tight">
            <div className="text-base font-bold font-heading text-white tracking-tight">
              Gefersa Academy
            </div>
            <div className="text-xs text-white/80 font-medium">
              KG-1 – Grade 8
            </div>
          </div>
        </button>

        {/* Center Clean Nav Links */}
        <nav className="hidden md:flex items-center gap-8 lg:gap-11">
          {navItems.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'text-white' : 'text-white/80 hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full bg-[#f7c49a]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Controls: Search pill, OM/EN toggle, Admin/User portal icon */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="relative hidden sm:flex items-center">
            <Search className="w-3.5 h-3.5 text-white/85 absolute left-3.5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={language === 'om' ? 'Barbaadi' : 'Search'}
              aria-label={language === 'om' ? 'Tajaajila barbaadi' : 'Search services'}
              className="w-36 lg:w-44 pl-9 pr-3 py-1.5 rounded-full bg-white/10 border border-white/75 text-xs font-medium text-white placeholder:text-white/85 focus:outline-none focus:bg-white/20 focus:border-white backdrop-blur-sm transition-colors"
            />
          </div>

          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'om' : 'en')}
            title={language === 'en' ? 'Switch to Afaan Oromoo' : 'Switch to English'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-white/45 bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white transition-colors backdrop-blur-sm cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{language === 'en' ? 'OM' : 'EN'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const nextMode = portalMode === 'users' ? 'admin' : 'users';
              setPortalMode(nextMode);
              if (nextMode === 'admin') setAuthTab('login');
              setActiveNav('home');
            }}
            title={
              portalMode === 'users'
                ? language === 'om'
                  ? 'Gara Kutaa Adimiiniitti jijjiiri'
                  : 'Switch to Admin Portal'
                : language === 'om'
                  ? 'Gara Kutaa Fayyadamaatti jijjiiri'
                  : 'Switch to User Portal'
            }
            className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors backdrop-blur-sm cursor-pointer ${
              portalMode === 'admin'
                ? 'bg-[#5a8fff] border-[#9ec0ff] text-white'
                : 'bg-white/10 border-white/45 text-white hover:bg-white/20'
            }`}
          >
            {portalMode === 'admin' ? (
              <ShieldCheck className="w-4 h-4" />
            ) : (
              <UserCog className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden w-9 h-9 rounded-full bg-white/10 border border-white/40 flex items-center justify-center text-white cursor-pointer"
            aria-label="Toggle navigation"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Mobile Dropdown Nav */}
      {mobileMenuOpen && (
        <div className="md:hidden relative z-20 mx-5 mb-2 p-3 rounded-xl backdrop-blur-xl bg-[#182942]/80 border border-white/25 space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-semibold text-left cursor-pointer ${
                  activeNav === item.id ? 'bg-[#5a8fff] text-white' : 'text-white/85 hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-white/80 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={language === 'om' ? 'Tajaajila barbaadi...' : 'Search services...'}
              className="w-full pl-9 pr-3 py-1.5 rounded-full bg-white/10 border border-white/40 text-xs text-white placeholder:text-white/75 focus:outline-none focus:border-white"
            />
          </div>
        </div>
      )}

      {/* Center Stage: Styled Uppercase Headline + Frosted-Glass Auth Card or Real Info Panel */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center gap-5 px-4 sm:px-6 py-6 sm:py-8">
        {activeNav === 'home' && (
          <div className="text-center select-none max-w-3xl mx-auto">
            <h1 className="font-heading font-extrabold uppercase tracking-[0.09em] leading-[1.15] text-2xl sm:text-3xl md:text-4xl drop-shadow-[0_4px_18px_rgba(10,20,40,0.55)]">
              <span className="block text-white">GEFERSA ACADEMY</span>
              <span className="block text-[#d7e8ff] text-lg sm:text-xl md:text-2xl tracking-[0.16em] mt-1 font-bold">
                SCHOOL MANAGEMENT
              </span>
            </h1>
            <div className="mx-auto mt-2.5 h-1 w-28 rounded-full bg-gradient-to-r from-[#5a8fff] via-white/85 to-[#f7c49a]" />
          </div>
        )}

        {activeNav !== 'home' ? (
          renderInfoPanel()
        ) : (
          <div
            className={`w-full ${
              isWideCard ? 'max-w-lg' : 'max-w-[390px]'
            } backdrop-blur-xl bg-[#1e314e]/32 border border-white/35 rounded-2xl shadow-[0_24px_64px_rgba(10,20,40,0.48)] px-7 sm:px-9 py-7 sm:py-8 transition-all`}
          >
            {/* Card Header */}
            <div className="text-center mb-6 space-y-1.5">
              <h2 className="text-3xl font-bold font-heading text-white tracking-tight">
                {cardHeading}
              </h2>

              {!user && (
                <p className="text-xs text-white/85">
                  {authTab === 'login' ? (
                    <>
                      {language === 'om' ? 'Haaraa dhaa?' : 'New member?'}{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setPortalMode('users');
                          setAuthTab('register');
                        }}
                        className="text-[#8cb2ff] hover:text-white font-semibold underline-offset-2 hover:underline cursor-pointer"
                      >
                        {language === 'om' ? 'Galmaa’i' : 'Sign Up'}
                      </button>
                    </>
                  ) : (
                    <>
                      {language === 'om' ? 'Kanaan dura galmoofteettaa?' : 'Already a member?'}{' '}
                      <button
                        type="button"
                        onClick={() => setAuthTab('login')}
                        className="text-[#8cb2ff] hover:text-white font-semibold underline-offset-2 hover:underline cursor-pointer"
                      >
                        {language === 'om' ? 'Seeni' : 'Log In'}
                      </button>
                    </>
                  )}
                </p>
              )}

              {!user && authTab === 'login' && (
                <div className="flex items-center justify-center gap-4 pt-2 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setPortalMode('users')}
                    className={`pb-0.5 transition-colors cursor-pointer ${
                      portalMode === 'users'
                        ? 'text-white border-b-2 border-[#5a8fff]'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    {copy.userPortalLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPortalMode('admin')}
                    className={`pb-0.5 transition-colors cursor-pointer ${
                      portalMode === 'admin'
                        ? 'text-[#f9c35d] border-b-2 border-[#f9c35d]'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    {copy.adminPortalLabel}
                  </button>
                </div>
              )}
            </div>

            {authError && (
              <div className="mb-4 p-3 rounded-lg bg-rose-500/25 border border-rose-300/45 text-xs text-white flex items-start justify-between gap-2">
                <span>{authError}</span>
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="font-bold hover:opacity-80 cursor-pointer"
                >
                  ×
                </button>
              </div>
            )}

            {!user ? (
              authTab === 'login' ? (
                <div className="space-y-6">
                  {/* Underline-style info summary echoing the sleek dusk card layout */}
                  <div className="space-y-4">
                    <div className="border-b border-white/60 pb-2">
                      <div className="text-[11px] text-white/70">
                        {language === 'om' ? 'Mana Barumsaa' : 'School Workspace'}
                      </div>
                      <div className="text-sm font-medium text-white mt-0.5 flex items-center justify-between gap-2">
                        <span>Gefersa Academy</span>
                        <span className="text-xs text-[#f7c49a]">KG-1 – 8</span>
                      </div>
                    </div>

                    <div className="border-b border-white/60 pb-2">
                      <div className="text-[11px] text-white/70">
                        {language === 'om' ? 'Mala Seensaa' : 'Sign-In Method'}
                      </div>
                      <div className="text-sm font-medium text-white mt-0.5 flex items-center justify-between gap-2">
                        <span>
                          {portalMode === 'admin'
                            ? language === 'om'
                              ? 'Akkaawuntii Google Adimiinii'
                              : 'Verified Admin Google Account'
                            : language === 'om'
                              ? 'Akkaawuntii Google'
                              : 'Google Account (OAuth)'}
                        </span>
                        <ShieldCheck className="w-4 h-4 text-[#9ec0ff] shrink-0" />
                      </div>
                    </div>
                  </div>

                  {/* Vibrant Cornflower Blue Primary CTA matching reference */}
                  <button
                    type="button"
                    onClick={signInWithGoogle}
                    className="w-full flex items-center justify-center gap-2.5 px-5 py-3 bg-[#5a8fff] hover:bg-[#487ef5] text-white text-sm font-semibold rounded-lg shadow-[0_12px_28px_rgba(90,143,255,0.4)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {portalMode === 'admin'
                        ? language === 'om'
                          ? 'Adimiiniin Seeni'
                          : 'Admin Sign In'
                        : language === 'om'
                          ? 'Google dhaan Seeni'
                          : 'Sign In with Google'}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>

                  {/* Divider matching reference */}
                  <div className="flex items-center gap-3">
                    <span className="flex-1 h-px bg-white/40" />
                    <span className="text-[11px] text-white/85 whitespace-nowrap">
                      {language === 'om' ? 'ykn ittiin seeni' : 'or sign in with'}
                    </span>
                    <span className="flex-1 h-px bg-white/40" />
                  </div>

                  {/* Crisp Google trigger icon + subtle policy link */}
                  <div className="flex flex-col items-center gap-4">
                    <button
                      type="button"
                      onClick={signInWithGoogle}
                      aria-label={copy.signInGoogle}
                      title={copy.signInGoogle}
                      className="w-10 h-10 rounded-full bg-white hover:scale-105 transition-transform flex items-center justify-center shadow-md cursor-pointer"
                    >
                      <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#EA4335"
                          d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8.7 12 .7 7.4.7 3.5 3.3 1.6 7.1l3.6 2.8C6 7.2 8.8 5 12 5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.2 14.1c-.2-.6-.3-1.4-.3-2.1s.1-1.5.3-2.1L1.6 7.1C.6 9 .1 10.9.1 13s.5 4 1.5 5.9l3.6-2.8v-2z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23.3c3.2 0 5.9-1.1 7.8-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.1 1.2-3.2 0-6-2.2-6.8-5.1L1.6 16.4c1.9 3.8 5.8 6.9 10.4 6.9z"
                        />
                      </svg>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPolicyOpen(true)}
                      className="text-[11px] text-white/75 hover:text-white underline underline-offset-2 cursor-pointer"
                    >
                      {copy.policyLink}
                    </button>
                  </div>
                </div>
              ) : (
                renderRegistrationForm(true)
              )
            ) : userProfile?.status === 'inactive' || myRequest?.status === 'disapproved' ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-rose-500/20 border border-rose-300/40 text-xs text-white space-y-1.5">
                  <div className="font-semibold">
                    {myRequest?.status === 'disapproved'
                      ? language === 'om'
                        ? 'Gaaffiin Galmee Haqameera'
                        : 'Registration Request Declined'
                      : language === 'om'
                        ? 'Akkaawuntiin Cufameera'
                        : 'Account Inactive'}
                  </div>
                  <p className="text-white/85 leading-relaxed">
                    {language === 'om'
                      ? `Akkaawuntiin ${userProfile?.email || user.email} yeroof eeyyama seensaa hin qabu. Adimiiniin mana barumsaa yoo mirkaneesse qofa banama.`
                      : `Account ${userProfile?.email || user.email} is currently inactive or declined. Contact School Administration to restore access.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white/15 hover:bg-white/25 border border-white/35 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  {copy.signOut}
                </button>
              </div>
            ) : myRequest ? (
              <div className="space-y-5">
                <div className="p-4 rounded-xl bg-white/10 border border-white/25 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-sm font-semibold text-white">
                    <div className="flex items-center gap-2">
                      {myRequest.status === 'approved' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                      ) : (
                        <Clock className="w-4 h-4 text-[#f9c35d] shrink-0" />
                      )}
                      <span>
                        {myRequest.status === 'approved'
                          ? language === 'om'
                            ? 'Mirkanaa’eera...'
                            : 'Approved by Admin'
                          : language === 'om'
                            ? 'Eeyyama Eegaa Jira'
                            : 'Pending Approval'}
                      </span>
                    </div>
                    <span className="text-[11px] uppercase text-[#f9c35d] font-semibold">
                      {myRequest.status}
                    </span>
                  </div>
                  <div className="text-xs text-white/85 space-y-1">
                    <div>
                      <span className="text-white/60">Applicant:</span>{' '}
                      <span className="font-semibold text-white">{myRequest.fullName}</span>
                    </div>
                    <div>
                      <span className="text-white/60">Role:</span>{' '}
                      <span className="capitalize font-medium text-white">{myRequest.requestedRole}</span>
                      {myRequest.className ? ` · ${myRequest.className}` : ''}
                    </div>
                    {myRequest.phone && (
                      <div>
                        <span className="text-white/60">Phone:</span> {myRequest.phone}
                      </div>
                    )}
                    {myRequest.guardianName && (
                      <div>
                        <span className="text-white/60">
                          {myRequest.requestedRole === 'parent' ? 'Student:' : 'Guardian:'}
                        </span>{' '}
                        {myRequest.guardianName}{' '}
                        {myRequest.guardianPhone ? `(${myRequest.guardianPhone})` : ''}
                      </div>
                    )}
                    <div>
                      <span className="text-white/60">Email:</span> {myRequest.email}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={signOut}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white/15 hover:bg-white/25 border border-white/35 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  {copy.signOut}
                </button>
              </div>
            ) : (
              renderRegistrationForm(false)
            )}
          </div>
        )}
      </main>

      {/* Subtle Bottom Horizon Caption */}
      <footer className="relative z-10 w-full max-w-7xl mx-auto px-5 sm:px-8 pb-4 pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/70">
        <span>Burayu / Oromia · {language === 'om' ? 'Bara Barnootaa 2025–26' : 'Academic Session 2025–26'}</span>
        <span>Gefersa Academy</span>
      </footer>

      <PolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} language={language} />
    </div>
  );
}
