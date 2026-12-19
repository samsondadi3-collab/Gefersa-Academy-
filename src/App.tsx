import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SchoolDataProvider } from './context/SchoolDataContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { AppShell } from './components/AppShell';
import { BrandLogo } from './components/BrandLogo';
import { DashboardModule } from './components/modules/DashboardModule';
import {
  ParentsModule,
  RegistrationRequestsModule,
  StudentsModule,
} from './components/modules/StudentsParentsModule';
import { TeachersModule } from './components/modules/TeachersModule';
import {
  ClassesModule,
  ExamsModule,
  MarksModule,
  SubjectsModule,
} from './components/modules/AcademicsModule';
import {
  StudentAttendanceModule,
  TeacherAttendanceModule,
  TimetableModule,
} from './components/modules/TimetableAttendanceModule';
import {
  EventsModule,
  LeavesModule,
  NotifyModule,
  ProfileModule,
  SettingsModule,
  TransportModule,
} from './components/modules/CampusOpsModule';
import {
  CommunityPostsModule,
  DocumentsModule,
  ImportHistoryModule,
  ModulesSupportModule,
  PaymentsModule,
} from './components/modules/ExtensionsModule';
import {
  AdminReportsHubModule,
  SubmitReportToAdminModule,
} from './components/modules/ReportsPortalModule';
import { PolicyModule } from './components/modules/PolicyModule';
import { LetterheadModule } from './components/modules/LetterheadModule';
import { SchoolFormsModule } from './components/modules/SchoolFormsModule';
import { FinanceManagerModule } from './components/modules/FinanceModule';
import { StudentIdCardsModule } from './components/modules/IdCardsModule';
import { LibraryInventoryModule } from './components/modules/LibraryInventoryModule';
import { BehaviorMeritModule } from './components/modules/BehaviorMeritModule';
import { HomeworkModule } from './components/modules/HomeworkModule';
import { UI_COPY } from './i18n/translations';
import type { NavSection } from './types/school';

function GefersaWorkspace() {
  const { authReady, user, userProfile, isAdmin, effectiveRole, language } = useAuth();
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');

  useEffect(() => {
    const adminOnly: NavSection[] = [
      'admin_reports',
      'letterhead',
      'teacher_attendance',
      'registration_requests',
      'settings',
      'modules_support',
    ];
    const staffOnly: NavSection[] = [
      'teachers',
      'parents',
      'import_history',
      'inventory',
    ];
    const reportSenderAllowed: NavSection[] = ['admin', 'teacher', 'finance', 'parent'].includes(effectiveRole)
      ? ['submit_report']
      : [];
    const financeAllowed: NavSection[] = [
      'dashboard',
      'school_forms',
      'submit_report',
      'payments',
      'finance_manager',
      'students',
      'notify',
      'posts',
      'events',
      'policy',
      'profile',
    ];

    if (adminOnly.includes(activeSection) && effectiveRole !== 'admin') {
      setActiveSection('dashboard');
    } else if (
      activeSection === 'finance_manager' &&
      effectiveRole !== 'admin' &&
      effectiveRole !== 'finance'
    ) {
      setActiveSection('dashboard');
    } else if (
      activeSection === 'submit_report' &&
      reportSenderAllowed.length === 0
    ) {
      setActiveSection('dashboard');
    } else if (effectiveRole === 'teacher' && activeSection === 'payments') {
      setActiveSection('dashboard');
    } else if (
      effectiveRole === 'finance' &&
      !financeAllowed.includes(activeSection)
    ) {
      setActiveSection('payments');
    } else if (
      staffOnly.includes(activeSection) &&
      effectiveRole !== 'admin' &&
      effectiveRole !== 'teacher'
    ) {
      setActiveSection('dashboard');
    } else if (activeSection === 'students' && effectiveRole === 'student') {
      setActiveSection('dashboard');
    }
  }, [effectiveRole, activeSection]);

  if (!authReady) {
    return (
      <div className="min-h-screen relative overflow-hidden bg-[radial-gradient(circle_at_top_right,#d8efe3_0%,#edf7f2_38%,#ffffff_85%)] flex flex-col items-center justify-center p-6 text-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-24 w-80 h-80 rounded-full bg-[#f5e7c2]/55 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#b7e4cc]/45 blur-2xl"
        />

        <div className="relative z-10 flex flex-col items-center max-w-md w-full">
          <BrandLogo size="lg" className="mb-5 shadow-md" />
          <div className="text-xs font-semibold uppercase tracking-widest text-[#0d7c66] mb-1">
            Gefersa Academy · KG-1 – Grade 8
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-heading tracking-tight text-[#0b3936]">
            {language === 'om' ? (
              <>
                Bulchiinsa <span className="text-[#d97706]">Mana Barumsaa</span>
              </>
            ) : (
              <>
                School <span className="text-[#d97706]">Management</span>
              </>
            )}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1.5">
            {language === 'om'
              ? 'Galmee · Kaffaltii · Hordoffii · Qormaata'
              : 'Admissions · Fees · Attendance · Exams'}
          </p>

          <div className="w-64 h-1.5 bg-[#dcece3] rounded-full overflow-hidden mt-6">
            <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#0d7c66] to-[#d97706] animate-boot-progress" />
          </div>
          <div className="text-xs font-medium text-slate-500 mt-2.5">
            {language === 'om'
              ? 'Barattootaa fi kutaawwan qulqulleessaa jira...'
              : 'Checking students and classes...'}
          </div>
        </div>
      </div>
    );
  }

  const isActiveUser = user && (isAdmin || userProfile?.status === 'active');

  if (!isActiveUser) {
    return <LoginScreen />;
  }

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardModule onNavigate={setActiveSection} />;
      case 'admin_reports':
        return <AdminReportsHubModule onNavigate={setActiveSection} />;
      case 'letterhead':
        return <LetterheadModule />;
      case 'school_forms':
        return <SchoolFormsModule onNavigate={setActiveSection} />;
      case 'submit_report':
        return <SubmitReportToAdminModule />;
      case 'students':
        return <StudentsModule globalSearch={globalSearch} />;
      case 'registration_requests':
        return <RegistrationRequestsModule />;
      case 'teachers':
        return <TeachersModule globalSearch={globalSearch} />;
      case 'parents':
        return <ParentsModule globalSearch={globalSearch} />;
      case 'classes':
        return <ClassesModule globalSearch={globalSearch} />;
      case 'subjects':
        return <SubjectsModule globalSearch={globalSearch} />;
      case 'exams':
        return <ExamsModule globalSearch={globalSearch} />;
      case 'marks':
        return <MarksModule onNavigate={setActiveSection} />;
      case 'timetable':
        return <TimetableModule />;
      case 'student_attendance':
        return <StudentAttendanceModule />;
      case 'teacher_attendance':
        return <TeacherAttendanceModule />;
      case 'events':
        return <EventsModule globalSearch={globalSearch} />;
      case 'notify':
        return <NotifyModule globalSearch={globalSearch} />;
      case 'transport':
        return <TransportModule globalSearch={globalSearch} />;
      case 'leaves':
        return <LeavesModule />;
      case 'payments':
        return <PaymentsModule globalSearch={globalSearch} onNavigate={setActiveSection} />;
      case 'finance_manager':
        return <FinanceManagerModule onNavigate={setActiveSection} />;
      case 'id_cards':
        return <StudentIdCardsModule onNavigate={setActiveSection} />;
      case 'documents':
        return <DocumentsModule globalSearch={globalSearch} onNavigate={setActiveSection} />;
      case 'inventory':
        return <LibraryInventoryModule globalSearch={globalSearch} />;
      case 'behavior':
        return <BehaviorMeritModule globalSearch={globalSearch} />;
      case 'homework':
        return <HomeworkModule globalSearch={globalSearch} />;
      case 'posts':
        return <CommunityPostsModule globalSearch={globalSearch} />;
      case 'import_history':
        return <ImportHistoryModule />;
      case 'modules_support':
        return <ModulesSupportModule />;
      case 'settings':
        return <SettingsModule />;
      case 'policy':
        return <PolicyModule />;
      case 'profile':
        return <ProfileModule onNavigate={setActiveSection} />;
      default:
        return <DashboardModule onNavigate={setActiveSection} />;
    }
  };

  return (
    <AppShell
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
    >
      {renderSection()}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SchoolDataProvider>
          <GefersaWorkspace />
        </SchoolDataProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
