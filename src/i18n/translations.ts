import type { AppLanguage, NavSection, UserRole } from '../types/school';

export const ROLE_LABELS: Record<AppLanguage, Record<UserRole, string>> = {
  en: {
    admin: 'Administrator',
    teacher: 'Teacher',
    finance: 'Finance Head',
    student: 'Student',
    parent: 'Parent',
  },
  om: {
    admin: 'Bulchaa (Admin)',
    teacher: 'Barsiisaa',
    finance: 'Hogganaa Faayinaansii',
    student: 'Barataa',
    parent: 'Maatii',
  },
};

export const NAV_LABELS: Record<AppLanguage, Record<NavSection, string>> = {
  en: {
    dashboard: 'Dashboard',
    admin_reports: 'Admin & Registrar Hub',
    letterhead: 'Official Letterhead (A4)',
    school_forms: 'School Forms & Vouchers',
    submit_report: 'Send to Admin & Registrar',
    students: 'Students',
    registration_requests: 'Admissions, Roles & Admins',
    teachers: 'Teachers',
    parents: 'Parents',
    classes: 'Classes (KG-1 – Grade 8)',
    subjects: 'Subjects',
    exams: 'Exams',
    marks: 'Marks & Report Cards',
    timetable: 'Timetable',
    student_attendance: 'Student Attendance',
    teacher_attendance: 'Teacher Attendance',
    events: 'Events Calendar',
    notify: 'Notify',
    transport: 'Transport',
    leaves: 'Leave Calendar',
    payments: 'Pay Fees & Receipts',
    finance_manager: 'Finance, Accounts & Revenue',
    id_cards: 'Student ID Cards (2-Sided)',
    documents: 'Learning Materials',
    inventory: 'Library & Inventory',
    behavior: 'Behavior & Merit Log',
    homework: 'Homework Tracker',
    posts: 'Community Posts',
    import_history: 'CSV Bulk Import',
    modules_support: 'Modules & Support',
    settings: 'School Settings',
    policy: 'School & Privacy Policy',
    profile: 'My Profile',
  },
  om: {
    dashboard: 'Gabatee Jalqabaa',
    admin_reports: 'Wiirtuu Admin & Reejistraara',
    letterhead: 'Xalayaa Waajjiraa (A4)',
    school_forms: 'Unkaalee Mana Barumsaa',
    submit_report: 'Admin & Reejistraaraaf Ergi',
    students: 'Barattoota',
    registration_requests: 'Galmee, Gahee & Eeyyama Admin',
    teachers: 'Barsiisota',
    parents: 'Maatii Barattootaa',
    classes: 'Kutaawwan (KG-1 – Kutaa 8)',
    subjects: 'Gosa Barnootaa',
    exams: 'Qormaata',
    marks: 'Qabxii fi Kaardii Gabaasaa',
    timetable: 'Sagantaa Barnootaa',
    student_attendance: 'Hordoffii Barattootaa',
    teacher_attendance: 'Hordoffii Barsiisotaa',
    events: 'Kaaleendarii Taateewwanii',
    notify: 'Beeksisa',
    transport: 'Geejjiba',
    leaves: 'Kaaleendarii Boqonnaa',
    payments: 'Kaffaltii Manaa & Nagahee',
    finance_manager: 'Faayinaansii, Herrega & Galii',
    id_cards: 'ID Barataa (Fuula & Duuba)',
    documents: 'Maatiriyaalii Barnootaa',
    inventory: 'Kitaabotaa & Qabeenya',
    behavior: 'Naamusa & Badhaasaa',
    homework: 'Hojii Manaa',
    posts: 'Marii Hawaasaa',
    import_history: 'Galmee CSV',
    modules_support: 'Kutaalee fi Deeggarsa',
    settings: 'Qindaa’ina Mana Barumsaa',
    policy: 'Seeraa fi Imaammata Iccitii',
    profile: 'Eenyummaa Koo',
  },
};

export const UI_COPY: Record<AppLanguage, {
  brandTitle: string;
  brandSubtitle: string;
  adminPortalLabel: string;
  userPortalLabel: string;
  reportsGroup: string;
  signInTitle: string;
  signInSubtitle: string;
  signInGoogle: string;
  loginTab: string;
  registerTab: string;
  registerTitle: string;
  registerSubtitle: string;
  verifyAndRegister: string;
  signOut: string;
  loading: string;
  pendingTitle: string;
  pendingSubtitle: string;
  submitRequest: string;
  requestSubmitted: string;
  loadStarterData: string;
  starterDataDesc: string;
  searchPlaceholder: string;
  viewAs: string;
  academicOverview: string;
  campusOps: string;
  administration: string;
  directory: string;
  totalStudents: string;
  totalTeachers: string;
  totalClasses: string;
  upcomingExams: string;
  recentNotices: string;
  calendarEvents: string;
  noDataYet: string;
  save: string;
  cancel: string;
  add: string;
  edit: string;
  delete: string;
  print: string;
  exportCsv: string;
  allClasses: string;
  adminProfileLabel: string;
  userProfileLabel: string;
  backToAdmin: string;
  previewUserBadge: string;
  openMyProfile: string;
  policyLink: string;
  policyAgreeLabel: string;
}> = {
  en: {
    brandTitle: 'Gefersa Academy',
    brandSubtitle: 'Primary School Portal (KG-1 – Grade 8)',
    adminPortalLabel: 'Admin Portal',
    userPortalLabel: 'Users Portal',
    reportsGroup: 'Admin Reports & Governance',
    signInTitle: 'Log In to Gefersa Academy',
    signInSubtitle: 'Separate portals for School Administration (reports & governance) and Campus Users (teachers, parents, students & staff).',
    signInGoogle: 'Log In with Google',
    loginTab: 'Log In',
    registerTab: 'Register',
    registerTitle: 'Create School Registration',
    registerSubtitle: 'New students (KG-1 – Grade 8), parents, teachers, or finance staff can register online and verify with Google.',
    verifyAndRegister: 'Verify with Google & Submit Registration',
    signOut: 'Sign Out',
    loading: 'Connecting to Gefersa Academy...',
    pendingTitle: 'Complete Registration for Admin Approval',
    pendingSubtitle: 'Submit your details below. New student, parent, teacher, and staff accounts require Administrator approval before portal access opens.',
    submitRequest: 'Submit for Admin Approval',
    requestSubmitted: 'Your registration is pending Administrator approval. Access unlocks automatically once approved.',
    loadStarterData: 'Load KG-1 – Grade 8 Starter Data',
    starterDataDesc: 'Populate Gefersa Academy with KG-1 through Grade 8 classes, primary subjects, students, learning materials, and fee records.',
    searchPlaceholder: 'Search students, grades, materials...',
    viewAs: 'Portal / Role View',
    academicOverview: 'Overview & Learning',
    directory: 'People & Admissions',
    campusOps: 'Academics & Attendance',
    administration: 'Finance & Campus',
    totalStudents: 'Enrolled Students',
    totalTeachers: 'Faculty Members',
    totalClasses: 'KG-1 to Grade 8',
    upcomingExams: 'Scheduled Exams',
    recentNotices: 'Recent Notices',
    calendarEvents: 'Academic Calendar',
    noDataYet: 'No records recorded yet.',
    save: 'Save Changes',
    cancel: 'Cancel',
    add: 'Add Record',
    edit: 'Edit',
    delete: 'Delete',
    print: 'Print View',
    exportCsv: 'Export CSV',
    allClasses: 'All Grades',
    adminProfileLabel: 'Administrator Profile',
    userProfileLabel: 'Campus User Profile',
    backToAdmin: 'Back to Admin Portal',
    previewUserBadge: 'Previewing User View',
    openMyProfile: 'Open Profile',
    policyLink: 'School & Privacy Policy',
    policyAgreeLabel: 'I have read and agree to Gefersa Academy School & Privacy Policy.',
  },
  om: {
    brandTitle: 'Gefersa Academy',
    brandSubtitle: 'Mana Barumsaa Sad. 1ffaa (KG-1 – Kutaa 8)',
    adminPortalLabel: 'Kutaa Adimiinii',
    userPortalLabel: 'Kutaa Fayyadamtootaa',
    reportsGroup: 'Gabaasaalee fi Bulchiinsa Admin',
    signInTitle: 'Gafarsaa Akkaadaamiitti Seeni (Log In)',
    signInSubtitle: 'Kutaa Bulchiinsa Adimiinii (gabaasaalee fi to’annoo) fi Kutaa Fayyadamtootaa (barsiisota, maatii, barattootaa fi hojjettoota) addaan baafame.',
    signInGoogle: 'Google dhaan Seeni (Log In)',
    loginTab: 'Seeni (Log In)',
    registerTab: 'Galmaa’i (Register)',
    registerTitle: 'Galmee Haaraa Uumi',
    registerSubtitle: 'Barattoonni haaraan (KG-1 – Kutaa 8), maatiin, barsiisonni fi hojjettoonni mana taa’anii galmaa’uu danda’u.',
    verifyAndRegister: 'Google dhaan Mirkaneessi & Galmaa’i',
    signOut: 'Ba’i',
    loading: 'Gefersa Academy waliin walqunnamsiisaa jira...',
    pendingTitle: 'Galmee Xumuri — Eeyyama Adimiinii Eegi',
    pendingSubtitle: 'Odeeffannoo keessan guutaa ergaa. Barattoonni, maatiin, barsiisonnii fi hojjettoonni haaraan eeyyama Adimiinii (Approve) booda gara sirnaatti seenu.',
    submitRequest: 'Eeyyama Adimiiniif Ergi',
    requestSubmitted: 'Gaaffiin galmee keessanii eeyyama Adimiinii (Approve) eegaa jira. Akkuma mirkanaa’een ofumaan banama.',
    loadStarterData: 'Ragaalee KG-1 – Kutaa 8 Fe’i',
    starterDataDesc: 'Kutaawwan KG-1 hanga Kutaa 8, gosa barnootaa, barattoota, maatiriyaalii fi kaffaltii fakkeenyaa fe’i.',
    searchPlaceholder: 'Barbaadi...',
    viewAs: 'Portalii / Gahee',
    academicOverview: 'Waliigalaa fi Dubbisa',
    directory: 'Namootaa fi Galmee',
    campusOps: 'Barnootaa fi Hordoffii',
    administration: 'Faayinaansii fi Tajaajila',
    totalStudents: 'Barattoota Galmaa’an',
    totalTeachers: 'Barsiisota',
    totalClasses: 'Kutaawwan (KG-1 – 8)',
    upcomingExams: 'Qormaatawwan Qophaa’an',
    recentNotices: 'Beeksisawwan Dhiyoo',
    calendarEvents: 'Kaaleendarii Barnootaa',
    noDataYet: 'Ragaan galmaa’e hin jiru.',
    save: 'Olkaa’i',
    cancel: 'Haqi',
    add: 'Dabali',
    edit: 'Gulaali',
    delete: 'Balleessi',
    print: 'Maxxansi',
    exportCsv: 'CSV Buusi',
    allClasses: 'Kutaa Hunda',
    adminProfileLabel: 'Eenyummaa Adimiinii',
    userProfileLabel: 'Eenyummaa Fayyadamaa',
    backToAdmin: 'Gara Adimiiniitti Deebi’i',
    previewUserBadge: 'Ilaalcha Fayyadamaa',
    openMyProfile: 'Eenyummaa Koo',
    policyLink: 'Seeraa fi Imaammata Iccitii',
    policyAgreeLabel: 'Seera Mana Barumsaa fi Imaammata Iccitii Gefersa Academy dubbiseera, nan fudhaddha.',
  },
};
