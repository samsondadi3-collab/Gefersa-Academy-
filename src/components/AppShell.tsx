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

  const sidebarContent = (
    <div
      className={`flex flex-col h-full w-64 border-r ${
        isAdminPortal
          ? 'bg-[#1b314f] text-sky-50 border-[#13253e]'
          : 'bg-[#eef2f8] text-[#16263d] border-[#d0dbea]'
      }`}
    >
      {/* School Identity Header */}
      <div
        className={`min-h-[72px] py-2.5 px-3.5 flex items-center justify-between gap-2 border-b shrink-0 ${
          isAdminPortal ? 'border-white/10 bg-[#13253e]/70' : 'border-[#d0dbea] bg-white'
        }`}
      >
        <button
          type="button"
          onClick={() => handleNavClick('dashboard')}
          className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
        >
          <BrandLogo size="sm" className="!h-11 !w-[92px] !p-1" />
          <div className="min-w-0">
            <div
              className={`text-xs font-bold font-heading truncate ${
                isAdminPortal ? 'text-white' : 'text-[#1b314f]'
              }`}
            >
              Gefersa Academy
            </div>
            <div
              className={`text-[11px] truncate flex items-center gap-1 ${
                isAdminPortal ? 'text-[#f7c49a] font-semibold' : 'text-[#35547a] font-semibold'
              }`}
            >
              {isAdminPortal ? (
                <ShieldCheck className="w-3 h-3 text-[#f7c49a] shrink-0" />
              ) : (
                <Users className="w-3 h-3 text-[#5a8fff] shrink-0" />
              )}
              <span className="truncate">
                {isAdminPortal ? copy.adminPortalLabel : roleLabels[effectiveRole]}
              </span>
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className={`lg:hidden p-1.5 rounded-lg ${
            isAdminPortal
              ? 'text-blue-200 hover:text-white'
              : 'text-slate-500 hover:text-slate-900'
          }`}
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Role Identity Strip */}
      <div
        className={`px-4 py-3 border-b flex items-center gap-2.5 shrink-0 ${
          isAdminPortal ? 'border-white/10 bg-[#223c60]/55' : 'border-[#d0dbea] bg-[#e4ebf5]'
        }`}
      >
        <div
          className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
            isAdminPortal ? 'bg-[#5a8fff] text-white' : 'bg-[#1b314f] text-white'
          }`}
        >
          {(userProfile?.displayName || roleLabels[effectiveRole]).slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0">
          <div
            className={`text-xs font-bold truncate ${
              isAdminPortal ? 'text-white' : 'text-[#1b314f]'
            }`}
          >
            {userProfile?.displayName || roleLabels[effectiveRole]}
          </div>
          <div
            className={`text-[11px] truncate ${
              isAdminPortal ? 'text-blue-200/80' : 'text-[#35547a]'
            }`}
          >
            {isAdminPortal ? copy.adminProfileLabel : `${copy.userPortalLabel} · ${roleLabels[effectiveRole]}`}
          </div>
        </div>
      </div>

      {/* Collapsible Accordion Menu Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {visibleGroups.map((group) => {
          const isOpen = !!expandedGroups[group.id];
          const hasActive = group.items.some((item) => item.id === activeSection);
          return (
            <div key={group.id} className="rounded-lg">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  isAdminPortal
                    ? hasActive
                      ? 'text-[#f7c49a] bg-white/8'
                      : 'text-sky-100/80 hover:bg-white/6 hover:text-white'
                    : hasActive
                      ? 'text-[#1b314f] bg-[#dbe4f2]'
                      : 'text-slate-700 hover:bg-[#e6edf6]'
                }`}
              >
                <span className="truncate">{group.label}</span>
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-75" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-75" />
                )}
              </button>

              {isOpen && (
                <div className="mt-0.5 pl-2 space-y-0.5 pb-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavClick(item.id)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs transition-colors text-left cursor-pointer ${
                          isAdminPortal
                            ? isActive
                              ? 'bg-[#5a8fff] text-white font-semibold shadow-xs'
                              : 'text-sky-100/85 hover:bg-white/10 hover:text-white font-medium'
                            : isActive
                              ? 'bg-[#5a8fff] text-white font-semibold shadow-xs'
                              : 'text-slate-700 hover:bg-white hover:text-[#1b314f] font-medium'
                        }`}
                      >
                        <Icon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isActive
                              ? 'text-white'
                              : isAdminPortal
                                ? 'text-blue-200/75'
                                : 'text-[#35547a]'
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

      {/* Distinct Admin vs Campus User Footer */}
      <div
        className={`p-3 border-t shrink-0 space-y-2 ${
          isAdminPortal
            ? 'border-white/10 bg-[#13253e]/85'
            : 'border-[#d0dbea] bg-white'
        }`}
      >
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
              className="w-full py-1 px-2 rounded bg-[#1b314f] text-white text-[11px] font-semibold hover:bg-[#13253e] transition-colors whitespace-nowrap"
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
            <div
              className={`text-xs font-semibold truncate group-hover:underline ${
                isAdminPortal ? 'text-white' : 'text-[#16263d]'
              }`}
            >
              {userProfile?.displayName || 'Account'}
            </div>
            <div
              className={`text-[11px] truncate ${
                isAdminPortal ? 'text-blue-200/75' : 'text-slate-500'
              }`}
            >
              {roleLabels[effectiveRole]}
            </div>
          </button>
          <button
            type="button"
            onClick={signOut}
            title={copy.signOut}
            className={`p-1.5 rounded-lg transition-colors shrink-0 cursor-pointer ${
              isAdminPortal
                ? 'text-blue-200/75 hover:text-rose-300 hover:bg-white/10'
                : 'text-slate-500 hover:text-rose-600 hover:bg-rose-50'
            }`}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f1f4fa] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 no-print">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#0f1d33]/55 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Strict 3-Zone Top Bar */}
        <header
          className={`h-16 border-b px-4 md:px-6 flex items-center justify-between gap-4 shrink-0 no-print ${
            isAdminPortal
              ? 'bg-[#fafcff] border-[#cfd9e8]'
              : 'bg-white border-[#dbe3f0]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div
                className={`text-[11px] font-semibold hidden sm:block truncate ${
                  isAdminPortal ? 'text-[#1b314f]' : 'text-[#35547a]'
                }`}
              >
                {isAdminPortal
                  ? copy.adminPortalLabel
                  : `${copy.userPortalLabel} · ${roleLabels[effectiveRole]}`}
              </div>
              <h1 className="text-base md:text-lg font-bold text-[#16263d] font-heading truncate">
                {navLabels[activeSection]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 md:gap-2.5">
            <div className="relative hidden md:block w-52 lg:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder={copy.searchPlaceholder}
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#f1f4fa] border border-[#cfd9e8] rounded-full focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5a8fff]/25 focus:border-[#5a8fff]"
              />
            </div>

            <div
              className="hidden lg:inline-flex items-center gap-2 px-2.5 py-1.5 bg-[#eef2f8] border border-[#d0dbea] rounded-lg text-xs font-semibold text-[#1b314f] tabular-nums whitespace-nowrap shrink-0"
              title={`${ethClock.ethDateLabel} · ${ethClock.standardTimeLabel} (${ethClock.gregorianDateLabel})`}
            >
              <Calendar className="w-3.5 h-3.5 text-[#5a8fff]" />
              <span>
                {ethClock.ethParts.monthNameOm} {ethClock.ethParts.day}, {ethClock.ethParts.year}
              </span>
              <span className="text-[#e0894f]">·</span>
              <span className="text-[#35547a]">{ethClock.ethTimeLabel}</span>
            </div>

            <button
              type="button"
              onClick={() => handleNavClick('profile')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
                activeSection === 'profile'
                  ? isAdminPortal
                    ? 'bg-[#1b314f] text-white border-[#1b314f]'
                    : 'bg-[#5a8fff] text-white border-[#5a8fff]'
                  : 'bg-white text-[#16263d] border-[#cfd9e8] hover:bg-[#eef2f8]'
              }`}
              title={copy.openMyProfile}
            >
              {isAdminPortal ? (
                <ShieldCheck className="w-3.5 h-3.5 text-[#e0894f] shrink-0" />
              ) : (
                <UserCog className="w-3.5 h-3.5 text-[#5a8fff] shrink-0" />
              )}
              <span className="hidden sm:inline">
                {isAdminPortal ? copy.adminProfileLabel : copy.userProfileLabel}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'om' : 'en')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-[#cfd9e8] rounded-lg text-xs font-semibold text-[#16263d] hover:bg-[#eef2f8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Switch language"
            >
              <Globe className="w-3.5 h-3.5 text-[#5a8fff]" />
              <span>{language === 'en' ? 'OM' : 'EN'}</span>
            </button>
          </div>
        </header>

        {/* Admin Portal Switcher Bar */}
        {isAdmin && (
          <div
            className={`border-b px-4 md:px-6 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 no-print ${
              isAdminPortal
                ? 'bg-[#1b314f]/5 border-[#cfd9e8]'
                : 'bg-[#fff4ec] border-[#f2ccb1]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-medium text-[#1b314f] min-w-0">
              <ShieldCheck className="w-4 h-4 text-[#5a8fff] shrink-0" />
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
                    ? 'bg-[#1b314f] text-white'
                    : 'bg-white text-[#16263d] border border-[#cfd9e8] hover:bg-[#eef2f8]'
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
                      ? 'bg-[#5a8fff] text-white'
                      : 'bg-white text-slate-700 border border-[#cfd9e8] hover:bg-[#eef2f8]'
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

      {/* Right Quick-Action Rail harmonized with sunset peach/amber & twilight navy */}
      <aside className="hidden xl:flex w-20 shrink-0 bg-[#fff5ee] border-l border-[#f1d5c2] flex-col items-center py-3 px-1.5 gap-2 no-print">
        <div
          className="text-center pb-2 border-b border-[#f1d5c2] w-full"
          title={`${ethClock.ethDateLabel} · ${ethClock.standardTimeLabel}`}
        >
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#b85d35]">
            {language === 'om' ? "SA'AATII ET" : 'ETH TIME'}
          </div>
          <div className="text-[11px] font-bold text-[#1b314f] tabular-nums mt-0.5">{timeString}</div>
          <div className="text-[9px] font-semibold text-[#35547a] truncate">{periodLabel}</div>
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
                    ? 'bg-[#e9844e] text-white hover:bg-[#d66f3b] shadow-xs'
                    : isActive
                      ? 'bg-[#5a8fff] text-white'
                      : 'text-[#1b314f] hover:bg-[#f7e5d8]'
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
