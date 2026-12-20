import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  BookCheck,
  BookOpen,
  Bus,
  Calendar,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  History,
  IdCard,
  Landmark,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  ScrollText,
  Search,
  Send,
  Settings,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { NAV_LABELS, ROLE_LABELS, UI_COPY } from '../i18n/translations';
import { getEthiopianClock } from '../lib/ethiopianCalendar';
import type { NavSection, UserRole } from '../types/school';
import { BrandLogo } from './BrandLogo';

interface NavGroup {
  id: string;
  label: string;
  items: {
    id: NavSection;
    icon: React.ComponentType<{ className?: string }>;
    roles: UserRole[];
  }[];
}

interface QuickRailItem {
  id: NavSection | 'signout';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: boolean;
}

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  globalSearch: string;
  onGlobalSearchChange: (value: string) => void;
  children: React.ReactNode;
}

export function AppShell({
  activeSection,
  onSelectSection,
  globalSearch,
  onGlobalSearchChange,
  children,
}: AppShellProps) {
  const {
    userProfile,
    isAdmin,
    effectiveRole,
    previewRole,
    setPreviewRole,
    language,
    setLanguage,
    signOut,
  } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const copy = UI_COPY[language];
  const navLabels = NAV_LABELS[language];
  const roleLabels = ROLE_LABELS[language];
  const isAdminPortal = effectiveRole === 'admin';

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const ethClock = useMemo(() => getEthiopianClock(now, language), [now, language]);

  const navGroups: NavGroup[] = useMemo(() => {
    if (isAdminPortal) {
      return [
        {
          id: 'overview',
          label: language === 'om' ? 'Gabatee & Gabaasa' : 'Dashboard & Reports',
          items: [
            { id: 'dashboard', icon: LayoutDashboard, roles: ['admin'] },
            { id: 'school_forms', icon: ClipboardList, roles: ['admin'] },
            { id: 'admin_reports', icon: BarChart3, roles: ['admin'] },
            { id: 'letterhead', icon: ScrollText, roles: ['admin'] },
          ],
        },
        {
          id: 'students_admissions',
          label: language === 'om' ? 'Barattootaa & Galmee' : 'Students & Admissions',
          items: [
            { id: 'students', icon: GraduationCap, roles: ['admin'] },
            { id: 'registration_requests', icon: UserPlus, roles: ['admin'] },
            { id: 'id_cards', icon: IdCard, roles: ['admin'] },
            { id: 'parents', icon: UserCheck, roles: ['admin'] },
            { id: 'teachers', icon: Users, roles: ['admin'] },
            { id: 'import_history', icon: History, roles: ['admin'] },
          ],
        },
        {
          id: 'fees',
          label: language === 'om' ? 'Kaffaltii & Faayinaansii' : 'Fees & Finance',
          items: [
            { id: 'payments', icon: CreditCard, roles: ['admin'] },
            { id: 'finance_manager', icon: Landmark, roles: ['admin'] },
          ],
        },
        {
          id: 'attendance',
          label: language === 'om' ? 'Hordoffii Guyyaa' : 'Attendance',
          items: [
            { id: 'student_attendance', icon: ClipboardCheck, roles: ['admin'] },
            { id: 'teacher_attendance', icon: UserCheck, roles: ['admin'] },
            { id: 'leaves', icon: CalendarClock, roles: ['admin'] },
          ],
        },
        {
          id: 'exams_academics',
          label: language === 'om' ? 'Qormaata & Kutaawwan' : 'Exams & Academics',
          items: [
            { id: 'classes', icon: BookOpen, roles: ['admin'] },
            { id: 'subjects', icon: FileSpreadsheet, roles: ['admin'] },
            { id: 'exams', icon: ClipboardCheck, roles: ['admin'] },
            { id: 'marks', icon: Award, roles: ['admin'] },
            { id: 'timetable', icon: CalendarClock, roles: ['admin'] },
          ],
        },
        {
          id: 'notices_materials',
          label: language === 'om' ? 'Maatiriyaalii & Beeksisa' : 'Materials & Notices',
          items: [
            { id: 'documents', icon: FileText, roles: ['admin'] },
            { id: 'homework', icon: BookCheck, roles: ['admin'] },
            { id: 'behavior', icon: Award, roles: ['admin'] },
            { id: 'inventory', icon: Package, roles: ['admin'] },
            { id: 'notify', icon: Bell, roles: ['admin'] },
            { id: 'posts', icon: MessageSquare, roles: ['admin'] },
            { id: 'events', icon: Calendar, roles: ['admin'] },
          ],
        },
        {
          id: 'administration',
          label: language === 'om' ? 'Bulchiinsa & Seera' : 'Administration',
          items: [
            { id: 'transport', icon: Bus, roles: ['admin'] },
            { id: 'settings', icon: Settings, roles: ['admin'] },
            { id: 'modules_support', icon: Layers, roles: ['admin'] },
            { id: 'policy', icon: FileCheck2, roles: ['admin'] },
            { id: 'profile', icon: UserCog, roles: ['admin'] },
          ],
        },
      ];
    }

    return [
      {
        id: 'overview',
        label: language === 'om' ? 'Gabatee & Gabaasa' : 'Dashboard & Reports',
        items: [
          { id: 'dashboard', icon: LayoutDashboard, roles: ['teacher', 'finance', 'student', 'parent'] },
          { id: 'school_forms', icon: ClipboardList, roles: ['teacher', 'finance', 'student', 'parent'] },
          { id: 'submit_report', icon: Send, roles: ['teacher', 'finance', 'parent'] },
        ],
      },
      {
        id: 'students_admissions',
        label: language === 'om' ? 'Barattootaa & Maatii' : 'Students & People',
          items: [
            { id: 'students', icon: GraduationCap, roles: ['teacher', 'finance', 'parent'] },
            { id: 'id_cards', icon: IdCard, roles: ['teacher', 'student', 'parent'] },
            { id: 'teachers', icon: Users, roles: ['teacher'] },
            { id: 'parents', icon: UserCheck, roles: ['teacher'] },
            { id: 'import_history', icon: History, roles: ['teacher'] },
          ],
        },
        {
          id: 'fees',
          label: language === 'om' ? 'Kaffaltii & Faayinaansii' : 'Fees & Finance',
          items: [
            { id: 'payments', icon: CreditCard, roles: ['finance', 'student', 'parent'] },
            { id: 'finance_manager', icon: Landmark, roles: ['finance'] },
          ],
        },
      {
        id: 'attendance',
        label: language === 'om' ? 'Hordoffii' : 'Attendance',
        items: [
          { id: 'student_attendance', icon: ClipboardCheck, roles: ['teacher', 'student', 'parent'] },
          { id: 'leaves', icon: CalendarClock, roles: ['teacher', 'student', 'parent'] },
        ],
      },
      {
        id: 'exams_academics',
        label: language === 'om' ? 'Qormaata & Barnoota' : 'Exams & Results',
        items: [
          { id: 'classes', icon: BookOpen, roles: ['teacher', 'student', 'parent'] },
          { id: 'subjects', icon: FileSpreadsheet, roles: ['teacher', 'student', 'parent'] },
          { id: 'exams', icon: ClipboardCheck, roles: ['teacher', 'student', 'parent'] },
          { id: 'marks', icon: Award, roles: ['teacher', 'student', 'parent'] },
          { id: 'timetable', icon: CalendarClock, roles: ['teacher', 'student', 'parent'] },
        ],
      },
      {
        id: 'notices_materials',
        label: language === 'om' ? 'Maatiriyaalii & Beeksisa' : 'Materials & Notices',
        items: [
          { id: 'documents', icon: FileText, roles: ['teacher', 'student', 'parent'] },
          { id: 'homework', icon: BookCheck, roles: ['teacher', 'student', 'parent'] },
          { id: 'behavior', icon: Award, roles: ['teacher', 'student', 'parent'] },
          { id: 'inventory', icon: Package, roles: ['teacher'] },
          { id: 'notify', icon: Bell, roles: ['teacher', 'finance', 'student', 'parent'] },
          { id: 'posts', icon: MessageSquare, roles: ['teacher', 'finance', 'student', 'parent'] },
          { id: 'events', icon: Calendar, roles: ['teacher', 'finance', 'student', 'parent'] },
        ],
      },
      {
        id: 'administration',
        label: language === 'om' ? 'Tajaajila & Seera' : 'Campus & Profile',
        items: [
          { id: 'transport', icon: Bus, roles: ['teacher', 'student', 'parent'] },
          { id: 'policy', icon: FileCheck2, roles: ['teacher', 'finance', 'student', 'parent'] },
          { id: 'profile', icon: UserCog, roles: ['teacher', 'finance', 'student', 'parent'] },
        ],
      },
    ];
  }, [isAdminPortal, language]);

  const visibleGroups = useMemo(
    () =>
      navGroups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => item.roles.includes(effectiveRole)),
        }))
        .filter((group) => group.items.length > 0),
    [navGroups, effectiveRole]
  );

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    overview: true,
    students_admissions: true,
    fees: true,
  });

  // Auto-expand the accordion group holding the active section
  useEffect(() => {
    const owner = visibleGroups.find((g) => g.items.some((item) => item.id === activeSection));
    if (owner) {
      setExpandedGroups((prev) => (prev[owner.id] ? prev : { ...prev, [owner.id]: true }));
    }
  }, [activeSection, visibleGroups]);

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleNavClick = (section: NavSection) => {
    onSelectSection(section);
    setMobileNavOpen(false);
  };

  const quickRailItems: QuickRailItem[] = useMemo(() => {
    if (effectiveRole === 'admin') {
      return [
        { id: 'payments', label: language === 'om' ? 'Kaffaltii' : 'Collect Fee', icon: CreditCard, accent: true },
        { id: 'school_forms', label: language === 'om' ? 'Unkaalee' : 'Forms', icon: ClipboardList },
        { id: 'finance_manager', label: language === 'om' ? 'Faayinaansii' : 'Finance', icon: Landmark },
        { id: 'id_cards', label: language === 'om' ? 'ID Barataa' : 'ID Cards', icon: IdCard },
        { id: 'registration_requests', label: language === 'om' ? 'Galmee' : 'Admissions', icon: UserPlus },
        { id: 'students', label: language === 'om' ? 'Barattoota' : 'Students', icon: GraduationCap },
        { id: 'student_attendance', label: language === 'om' ? 'Hordoffii' : 'Attendance', icon: ClipboardCheck },
        { id: 'admin_reports', label: language === 'om' ? 'Gabaasa' : 'Reports', icon: BarChart3 },
        { id: 'letterhead', label: language === 'om' ? 'Xalayaa A4' : 'A4 Letter', icon: ScrollText },
        { id: 'signout', label: language === 'om' ? 'Ba’i' : 'Sign out', icon: LogOut },
      ];
    }
    if (effectiveRole === 'finance') {
      return [
        { id: 'payments', label: language === 'om' ? 'Kaffaltii' : 'Collect Fee', icon: CreditCard, accent: true },
        { id: 'finance_manager', label: language === 'om' ? 'Galii & Herrega' : 'Revenue & Accts', icon: Landmark },
        { id: 'school_forms', label: language === 'om' ? 'Unkaalee' : 'Forms', icon: ClipboardList },
        { id: 'students', label: language === 'om' ? 'Barattoota' : 'Students', icon: GraduationCap },
        { id: 'submit_report', label: language === 'om' ? 'Gabaasa' : 'Report', icon: Send },
        { id: 'notify', label: language === 'om' ? 'Beeksisa' : 'Notices', icon: Bell },
        { id: 'policy', label: language === 'om' ? 'Seera' : 'Policy', icon: FileCheck2 },
        { id: 'signout', label: language === 'om' ? 'Ba’i' : 'Sign out', icon: LogOut },
      ];
    }
    if (effectiveRole === 'teacher') {
      return [
        { id: 'student_attendance', label: language === 'om' ? 'Hordoffii' : 'Attendance', icon: ClipboardCheck, accent: true },
        { id: 'marks', label: language === 'om' ? 'Qabxii' : 'Marks', icon: Award },
        { id: 'submit_report', label: language === 'om' ? 'Qormaata/Doc' : 'Exam Docs', icon: Send },
        { id: 'school_forms', label: language === 'om' ? 'Unkaalee' : 'Forms', icon: ClipboardList },
        { id: 'id_cards', label: language === 'om' ? 'ID Barataa' : 'ID Cards', icon: IdCard },
        { id: 'documents', label: language === 'om' ? 'Dubbisa' : 'Materials', icon: FileText },
        { id: 'students', label: language === 'om' ? 'Barattoota' : 'Students', icon: GraduationCap },
        { id: 'signout', label: language === 'om' ? 'Ba’i' : 'Sign out', icon: LogOut },
      ];
    }
    if (effectiveRole === 'parent') {
      return [
        { id: 'payments', label: language === 'om' ? 'Kaffaltii' : 'Pay Fee', icon: CreditCard, accent: true },
        { id: 'school_forms', label: language === 'om' ? 'Unkaalee' : 'Forms', icon: ClipboardList },
        { id: 'id_cards', label: language === 'om' ? 'ID Barataa' : 'ID Card', icon: IdCard },
        { id: 'submit_report', label: language === 'om' ? 'Adminiif Ergi' : 'Msg Admin', icon: Send },
        { id: 'marks', label: language === 'om' ? 'Qabxii' : 'Results', icon: Award },
        { id: 'student_attendance', label: language === 'om' ? 'Hordoffii' : 'Attendance', icon: ClipboardCheck },
        { id: 'documents', label: language === 'om' ? 'Dubbisa' : 'Materials', icon: FileText },
        { id: 'notify', label: language === 'om' ? 'Beeksisa' : 'Notices', icon: Bell },
        { id: 'signout', label: language === 'om' ? 'Ba’i' : 'Sign out', icon: LogOut },
      ];
    }
    return [
      { id: 'payments', label: language === 'om' ? 'Kaffaltii' : 'Fees', icon: CreditCard, accent: true },
      { id: 'school_forms', label: language === 'om' ? 'Unkaalee' : 'Forms', icon: ClipboardList },
      { id: 'id_cards', label: language === 'om' ? 'ID Barataa' : 'My ID Card', icon: IdCard },
      { id: 'documents', label: language === 'om' ? 'Dubbisa' : 'Materials', icon: FileText },
      { id: 'marks', label: language === 'om' ? 'Qabxii' : 'Results', icon: Award },
      { id: 'student_attendance', label: language === 'om' ? 'Hordoffii' : 'Attendance', icon: ClipboardCheck },
      { id: 'notify', label: language === 'om' ? 'Beeksisa' : 'Notices', icon: Bell },
      { id: 'signout', label: language === 'om' ? 'Ba’i' : 'Sign out', icon: LogOut },
    ];
  }, [effectiveRole, language]);

  const timeString = ethClock.ethTimeLabel.split(' ')[0];
  const periodLabel = ethClock.ethTimeLabel.split(' ').slice(1).join(' ');
  const dateString = `${ethClock.ethParts.monthNameOm} ${ethClock.ethParts.day}`;

  const welcomeTitle = isAdminPortal
    ? language === 'om'
      ? 'BAGA NAGAAN DHUFTAN — ADIMIINII'
      : 'WELCOME ADMIN'
    : `${language === 'om' ? 'BAGA NAGAAN DHUFTAN' : 'WELCOME'} ${roleLabels[effectiveRole].toUpperCase()}`;

  const sidebarContent = (
    <div className="flex flex-col h-full w-64 bg-white text-[#23384d] border-r border-[#dceaf8] shadow-[2px_0_16px_rgba(14,130,224,0.05)]">
      {/* Large Prominent Centered School Logo Header matching reference */}
      <div className="pt-5 pb-4 px-4 flex flex-col items-center justify-center border-b border-[#eaf2fb] bg-white shrink-0 relative">
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden absolute top-3 right-3 p-1.5 rounded-lg text-slate-500 hover:text-[#0e82e0]"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => handleNavClick('dashboard')}
          className="flex flex-col items-center gap-1.5 text-center cursor-pointer group w-full"
        >
          <BrandLogo
            size="lg"
            className="!h-20 !w-[188px] !p-1.5 !bg-white !border-0 !shadow-none group-hover:scale-[1.03] transition-transform"
          />
          <div className="text-[11px] font-semibold tracking-wide text-[#0e82e0] flex items-center gap-1">
            {isAdminPortal ? (
              <ShieldCheck className="w-3.5 h-3.5 text-[#0e82e0] shrink-0" />
            ) : (
              <Users className="w-3.5 h-3.5 text-[#3ea2f4] shrink-0" />
            )}
            <span className="truncate">
              {isAdminPortal ? copy.adminPortalLabel : roleLabels[effectiveRole]}
            </span>
          </div>
        </button>
      </div>

      {/* Clean White Accordion Menu matching reference */}
      <nav className="flex-1 overflow-y-auto py-3 space-y-1">
        {visibleGroups.map((group) => {
          const isOpen = !!expandedGroups[group.id];
          const hasActive = group.items.some((item) => item.id === activeSection);
          return (
            <div key={group.id}>
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className={`w-full flex items-center justify-between gap-2 px-4 py-2 text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                  hasActive
                    ? 'text-[#0e82e0] bg-[#eef6fd]'
                    : 'text-[#475b70] hover:bg-[#f4f9fe] hover:text-[#0e82e0]'
                }`}
              >
                <span className="truncate">{group.label}</span>
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-75" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-55" />
                )}
              </button>

              {isOpen && (
                <div className="mt-0.5 space-y-0.5 pb-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavClick(item.id)}
                        className={`w-full flex items-center gap-3 pl-5 pr-4 py-2 text-xs transition-colors text-left cursor-pointer border-l-[3px] ${
                          isActive
                            ? 'border-[#0e82e0] bg-[#ecf5fd] text-[#0e82e0] font-semibold'
                            : 'border-transparent text-[#34495e] hover:bg-[#f4f9fe] hover:text-[#0e82e0] font-medium'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-[#0e82e0]' : 'text-[#5b7083]'
                          }`}
                        />
                        <span className="truncate">{navLabels[item.id]}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Clean Footer with Role Privacy Preserved */}
      <div className="p-3 border-t border-[#eaf2fb] shrink-0 space-y-2 bg-[#f8fbff]">
        {isAdmin && previewRole && previewRole !== 'admin' ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 space-y-1.5">
            <div className="text-[11px] font-semibold text-amber-900 truncate">
              {copy.previewUserBadge}: {roleLabels[effectiveRole]}
            </div>
            <button
              type="button"
              onClick={() => {
                setPreviewRole(null);
                handleNavClick('dashboard');
              }}
              className="w-full py-1 px-2 rounded bg-[#0e82e0] text-white text-[11px] font-semibold hover:bg-[#0b6fc2] transition-colors whitespace-nowrap cursor-pointer"
            >
              {copy.backToAdmin}
            </button>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2 px-1 py-0.5">
          <button
            type="button"
            onClick={() => handleNavClick('profile')}
            className="min-w-0 flex-1 text-left group cursor-pointer"
            title={copy.openMyProfile}
          >
            <div className="text-xs font-semibold truncate text-[#1d3449] group-hover:text-[#0e82e0] group-hover:underline">
              {userProfile?.displayName || 'Account'}
            </div>
            <div className="text-[11px] truncate text-[#5b7083]">
              {roleLabels[effectiveRole]}
            </div>
          </button>
          <button
            type="button"
            onClick={signOut}
            title={copy.signOut}
            className="p-1.5 rounded-lg transition-colors shrink-0 cursor-pointer text-slate-500 hover:text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f5f9fe] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 no-print">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Signature Two-Tone Royal Azure-Blue Header Bar matching reference */}
        <header className="shrink-0 no-print">
          <div className="h-[76px] bg-[#0e82e0] text-white px-4 md:px-7 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 -ml-2 text-white/90 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base md:text-[19px] font-extrabold tracking-[0.06em] uppercase font-heading truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.18)] leading-tight">
                  <span className="text-white">GEFERSA ACADEMY</span>{' '}
                  <span className="text-[#cce9ff] font-bold">SCHOOL MANAGEMENT</span>
                </h1>
                <div className="text-[11px] font-medium text-sky-100/95 hidden sm:flex items-center gap-1.5 truncate mt-0.5">
                  <span className="uppercase tracking-wider font-semibold text-white/95">
                    {activeSection === 'dashboard' ? welcomeTitle : navLabels[activeSection]}
                  </span>
                  <span className="opacity-60">·</span>
                  <span>
                    {ethClock.ethParts.monthNameOm} {ethClock.ethParts.day}, {ethClock.ethParts.year} · {ethClock.ethTimeLabel}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="relative hidden md:block w-48 lg:w-60">
                <Search className="w-3.5 h-3.5 text-white/80 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={globalSearch}
                  onChange={(e) => onGlobalSearchChange(e.target.value)}
                  placeholder={copy.searchPlaceholder}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white/15 border border-white/30 rounded-full text-white placeholder:text-sky-100/85 focus:outline-none focus:bg-white/25 focus:border-white"
                />
              </div>

              <button
                type="button"
                onClick={() => handleNavClick('notify')}
                title={navLabels.notify}
                className="w-9 h-9 rounded-full bg-white/18 hover:bg-white/28 border border-white/30 flex items-center justify-center text-white transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => handleNavClick('events')}
                title={navLabels.events}
                className="hidden sm:flex w-9 h-9 rounded-full bg-white/18 hover:bg-white/28 border border-white/30 items-center justify-center text-white transition-colors cursor-pointer"
              >
                <Calendar className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'om' : 'en')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white/18 hover:bg-white/28 border border-white/35 rounded-full text-[11px] font-bold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Switch language"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{language === 'en' ? 'OM' : 'EN'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleNavClick('profile')}
                title={copy.openMyProfile}
                className="w-11 h-11 rounded-full bg-white border-2 border-[#7cc6fb] text-[#0e82e0] font-bold text-sm flex items-center justify-center shadow-sm hover:scale-105 transition-transform shrink-0 cursor-pointer overflow-hidden"
              >
                {(userProfile?.displayName || roleLabels[effectiveRole]).slice(0, 1).toUpperCase()}
              </button>
            </div>
          </div>

          {/* Iconic Light Sky Accent Sub-Strip matching reference */}
          <div className="h-3 bg-[#43a5ee]" />
        </header>

        {/* Admin Portal Switcher Bar */}
        {isAdmin && (
          <div
            className={`border-b px-4 md:px-6 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 no-print ${
              isAdminPortal
                ? 'bg-[#edf5fd] border-[#d2e6fa]'
                : 'bg-amber-50 border-amber-200'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-medium text-[#17365d] min-w-0">
              <ShieldCheck className="w-4 h-4 text-[#0e82e0] shrink-0" />
              <span className="truncate">
                {isAdminPortal
                  ? language === 'om'
                    ? 'Kutaa Adimiinii (Gabaasaalee)'
                    : 'Active Workspace: Admin Portal (Reports & Governance)'
                  : language === 'om'
                    ? `Kutaa Fayyadamaa ilaalamaa jira: ${roleLabels[effectiveRole]}`
                    : `Previewing User Portal: ${roleLabels[effectiveRole]}`}
              </span>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 max-w-full">
              <button
                type="button"
                onClick={() => {
                  setPreviewRole(null);
                  onSelectSection('dashboard');
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !previewRole || previewRole === 'admin'
                    ? 'bg-[#0e82e0] text-white'
                    : 'bg-white text-[#17365d] border border-[#cfe3f7] hover:bg-[#e5f1fc]'
                }`}
              >
                {copy.adminPortalLabel}
              </button>
              {(['teacher', 'finance', 'parent', 'student'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setPreviewRole(r);
                    onSelectSection('dashboard');
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    previewRole === r
                      ? 'bg-[#3ea2f4] text-white'
                      : 'bg-white text-slate-700 border border-[#cfe3f7] hover:bg-[#e5f1fc]'
                  }`}
                >
                  {roleLabels[r]}
                </button>
              ))}
            </div>
          </div>
        )}

        <main className="flex-1 p-4 md:p-6 lg:p-7 max-w-[1440px] w-full mx-auto print-reset">
          {children}
        </main>
      </div>

      {/* Right Quick-Action Rail harmonized with pale sky-blue theme */}
      <aside className="hidden xl:flex w-20 shrink-0 bg-[#eef6fd] border-l border-[#d2e6fa] flex-col items-center py-3 px-1.5 gap-2 no-print">
        <div
          className="text-center pb-2 border-b border-[#d2e6fa] w-full"
          title={`${ethClock.ethDateLabel} · ${ethClock.standardTimeLabel}`}
        >
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#0e82e0]">
            {language === 'om' ? "SA'AATII ET" : 'ETH TIME'}
          </div>
          <div className="text-[11px] font-bold text-[#17365d] tabular-nums mt-0.5">{timeString}</div>
          <div className="text-[9px] font-semibold text-[#0e82e0] truncate">{periodLabel}</div>
          <div className="text-[10px] text-slate-600 tabular-nums">{dateString}</div>
        </div>

        <div className="flex-1 w-full flex flex-col items-center gap-1.5 overflow-y-auto py-1">
          {quickRailItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.id !== 'signout' && activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'signout') {
                    void signOut();
                  } else {
                    handleNavClick(item.id);
                  }
                }}
                className={`w-full py-2 px-1 rounded-lg flex flex-col items-center gap-1 text-center transition-colors cursor-pointer ${
                  item.accent
                    ? 'bg-[#3ea2f4] text-white hover:bg-[#0e82e0] shadow-xs'
                    : isActive
                      ? 'bg-[#0e82e0] text-white'
                      : 'text-[#1d3449] hover:bg-[#dcecfb]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-[10px] font-semibold leading-tight line-clamp-2">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
