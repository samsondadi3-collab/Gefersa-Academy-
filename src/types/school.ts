import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'teacher' | 'finance' | 'student' | 'parent';
export type UserStatus = 'active' | 'pending' | 'inactive';
export type AppLanguage = 'en' | 'om';

export type NavSection =
  | 'dashboard'
  | 'admin_reports'
  | 'letterhead'
  | 'school_forms'
  | 'submit_report'
  | 'students'
  | 'registration_requests'
  | 'teachers'
  | 'parents'
  | 'classes'
  | 'subjects'
  | 'exams'
  | 'marks'
  | 'timetable'
  | 'student_attendance'
  | 'teacher_attendance'
  | 'events'
  | 'notify'
  | 'transport'
  | 'leaves'
  | 'payments'
  | 'finance_manager'
  | 'id_cards'
  | 'documents'
  | 'inventory'
  | 'behavior'
  | 'homework'
  | 'posts'
  | 'import_history'
  | 'modules_support'
  | 'settings'
  | 'policy'
  | 'profile';

export interface GradeBand {
  grade: string;
  minPercent: number;
  maxPercent: number;
  remark: string;
}

export const DEFAULT_GRADING_SCALE: GradeBand[] = [
  { grade: 'A+', minPercent: 90, maxPercent: 100, remark: 'Excellent' },
  { grade: 'A', minPercent: 80, maxPercent: 89, remark: 'Very Good' },
  { grade: 'B+', minPercent: 70, maxPercent: 79, remark: 'Good' },
  { grade: 'B', minPercent: 60, maxPercent: 69, remark: 'Satisfactory' },
  { grade: 'C', minPercent: 50, maxPercent: 59, remark: 'Pass' },
  { grade: 'D', minPercent: 40, maxPercent: 49, remark: 'Needs Support' },
  { grade: 'F', minPercent: 0, maxPercent: 39, remark: 'Fail' },
];

export const VALIDATION_LIMITS = {
  idMax: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  displayNameMax: 120,
  firstNameMax: 60,
  lastNameMax: 60,
  fullNameMax: 180,
  emailMax: 200,
  phoneMax: 30,
  driverPhonePattern: /^[0-9+\-\s()]{7,20}$/,
  driverNamePattern: /^[a-zA-Z\s'.-]+$/,
  addressMax: 250,
  classNameMax: 80,
  subjectNameMax: 100,
  examNameMax: 120,
  rollNoMax: 40,
  remarksMax: 300,
  eventTitleMax: 120,
  eventDescMax: 500,
  notifySubjectMax: 160,
  notifyMessageMax: 1500,
  vehicleNumberMax: 40,
  routeNameMax: 140,
  driverNameMax: 100,
  leaveReasonMax: 240,
  maxScoreLimit: 1000,
  capacityLimit: 500,
  paymentTitleMax: 120,
  paymentNotesMax: 300,
  docTitleMax: 140,
  docDescMax: 600,
  postTitleMax: 140,
  postContentMax: 1500,
  hourNameMax: 80,
  supportDescMax: 1500,
} as const;

export const LOGO_ASSET_PATH = '/assets/gefersa-logo.png';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'samsondadi3@gmail.com';

export interface AdminMarker {
  id: string;
  uid: string;
  email: string;
  createdAt?: Timestamp;
}

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  phone?: string;
  address?: string;
  photoUrl?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SchoolSettings {
  id: string;
  schoolName: string;
  academicYear: string;
  motto: string;
  address?: string;
  phone?: string;
  email?: string;
  workingHoursStart?: string;
  workingHoursEnd?: string;
  dateFormat?: string;
  gradingScaleJson?: string;
  seeded?: boolean;
  updatedAt?: Timestamp;
}

export interface SchoolClass {
  id: string;
  name: string;
  code?: string;
  capacity: number;
  teacherId?: string;
  teacherName?: string;
  startDate?: string;
  endDate?: string;
  feeType: 'free' | 'paid';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Subject {
  id: string;
  classId: string;
  className?: string;
  name: string;
  code?: string;
  bookName?: string;
  teacherId?: string;
  teacherName?: string;
  markFields?: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Student {
  id: string;
  rollNo: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  fullName: string;
  email?: string;
  phone?: string;
  gender: 'Male' | 'Female' | 'Other';
  dob?: string;
  doj?: string;
  bloodGroup?: string;
  classId: string;
  className?: string;
  address?: string;
  permanentAddress?: string;
  zipcode?: string;
  parentName?: string;
  parentEmail?: string;
  parentPhone?: string;
  parentUid?: string;
  userUid?: string;
  photoDataUrl?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Teacher {
  id: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  fullName: string;
  email: string;
  phone?: string;
  gender?: 'Male' | 'Female' | 'Other';
  qualification?: string;
  position?: string;
  workingHours?: string;
  doj?: string;
  address?: string;
  userUid?: string;
  photoDataUrl?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Exam {
  id: string;
  classId: string;
  className?: string;
  name: string;
  startDate: string;
  endDate: string;
  subjectIds: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MarkRecord {
  id: string;
  classId: string;
  examId: string;
  subjectId: string;
  studentId: string;
  studentUserUid?: string;
  parentUid?: string;
  studentName?: string;
  rollNo?: string;
  score: string;
  maxScore: number;
  grade?: string;
  remarks?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type DayOfWeek = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';

export interface TimetableSlot {
  id: string;
  classId: string;
  day: DayOfWeek;
  sessionIndex: number;
  sessionLabel?: string;
  subjectId?: string;
  subjectName?: string;
  teacherId?: string;
  teacherName?: string;
  isBreak: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AttendanceRecord {
  id: string;
  type: 'student' | 'teacher';
  classId?: string;
  date: string;
  absentIds: string[];
  reasons?: Record<string, string>;
  recordedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SchoolEvent {
  id: string;
  title: string;
  description?: string;
  startDate: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  color?: string;
  imageDataUrl?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface NotificationItem {
  id: string;
  subject: string;
  message: string;
  receiverType: 'all' | 'teacher' | 'student' | 'parent' | 'class';
  classId?: string;
  type: 'notice' | 'email' | 'sms';
  senderName?: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface TransportRoute {
  id: string;
  vehicleNumber: string;
  busNumber?: string;
  routeName: string;
  driverName: string;
  driverPhone: string;
  routeFees?: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LeavePeriod {
  id: string;
  classId: string;
  className?: string;
  fromDate: string;
  toDate: string;
  reason?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RegistrationRequest {
  id: string;
  applicantUid: string;
  fullName: string;
  email: string;
  phone?: string;
  requestedRole: 'student' | 'teacher' | 'parent' | 'finance';
  classId?: string;
  className?: string;
  gender?: 'Male' | 'Female' | 'Other';
  guardianName?: string;
  guardianPhone?: string;
  address?: string;
  status: 'pending' | 'approved' | 'disapproved';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PaymentMethod =
  | 'Telebirr'
  | 'CBE Birr'
  | 'CBE Bank'
  | 'Awash Bank'
  | 'Coop Bank'
  | 'Abyssinia Bank'
  | 'Awash Birr'
  | 'Bank Transfer'
  | 'Cash Office';
export type PaymentStatus = 'paid' | 'unpaid' | 'partial' | 'pending_verification' | 'rejected';

export interface FeePayment {
  id: string;
  studentId: string;
  studentName?: string;
  rollNo?: string;
  classId: string;
  className?: string;
  parentName?: string;
  studentUserUid?: string;
  parentUid?: string;
  title: string;
  billingMonth?: string;
  semester?: string;
  academicYear?: string;
  amount: number;
  currency?: string;
  status: PaymentStatus;
  paymentMethod?: PaymentMethod;
  bankAccountId?: string;
  bankName?: string;
  bankAccountNumber?: string;
  paidDate?: string;
  referenceNo?: string;
  receiptDataUrl?: string;
  notes?: string;
  submittedByUid?: string;
  submittedAt?: Timestamp;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: Timestamp;
  rejectionReason?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SchoolBankAccount {
  id: string;
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  branchOrCode?: string;
  channelType: 'CBE' | 'Telebirr' | 'Awash' | 'Coop Bank' | 'Abyssinia' | 'Cash' | 'Other';
  isActive: boolean;
  notes?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type FinanceTxType = 'income' | 'expense';

export interface FinanceTransaction {
  id: string;
  type: FinanceTxType;
  category: string;
  title: string;
  amount: number;
  currency?: string;
  txDate: string;
  ethiopianMonth?: string;
  ethiopianYear?: number;
  bankAccountId?: string;
  bankAccountName?: string;
  paymentMethod?: string;
  referenceNo?: string;
  partyName?: string;
  notes?: string;
  recordedBy: string;
  recordedByName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudentIdCardRequest {
  id: string;
  studentId: string;
  applicantUid: string;
  rollNo: string;
  fullName: string;
  classId: string;
  className?: string;
  dob?: string;
  bloodGroup?: string;
  gender?: 'Male' | 'Female' | 'Other';
  parentName?: string;
  parentPhone?: string;
  address?: string;
  academicYear: string;
  photoDataUrl?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNotes?: string;
  approvedBy?: string;
  approvedByName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type DocumentCategory =
  | 'Reading Lesson'
  | 'Syllabus'
  | 'Assignment'
  | 'Study Guide'
  | 'Policy'
  | 'Form';

export interface SchoolDocument {
  id: string;
  title: string;
  category: DocumentCategory;
  classId?: string;
  className?: string;
  subjectName?: string;
  description?: string;
  contentBody?: string;
  resourceUrl?: string;
  fileName?: string;
  fileMime?: string;
  fileDataUrl?: string;
  authorName?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type AssessmentKind =
  | 'Test'
  | 'Mid Exam'
  | 'Assignment'
  | 'Final Exam'
  | 'Exam Paper'
  | 'Roster Count'
  | 'Student Admission';

export interface TeacherSubmission {
  id: string;
  submissionType: 'marks' | 'roster_count' | 'combined' | 'exam_paper';
  assessmentType?: AssessmentKind;
  semester?: string;
  classId: string;
  className?: string;
  studentCount: number;
  presentCount?: number;
  examId?: string;
  examName?: string;
  subjectId?: string;
  subjectName?: string;
  marksCount?: number;
  averageScore?: number;
  fileName?: string;
  fileMime?: string;
  fileDataUrl?: string;
  examBody?: string;
  notes?: string;
  status: 'submitted' | 'approved' | 'revision_requested';
  submittedBy: string;
  submittedByName?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewNotes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PostCategory = 'General' | 'Academic' | 'Club' | 'Achievement';

export interface CommunityPost {
  id: string;
  title: string;
  content: string;
  category: PostCategory;
  authorUid: string;
  authorName: string;
  authorRole?: string;
  imageDataUrl?: string;
  reported: boolean;
  reportReason?: string;
  reportedBy?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ImportHistory {
  id: string;
  importType: 'Student' | 'Teacher' | 'Parent' | 'Mark';
  rowCount: number;
  collectionName: string;
  docIds: string[];
  undone: boolean;
  importedBy: string;
  importerName?: string;
  createdAt?: Timestamp;
}

export interface WorkingHour {
  id: string;
  hourName: string;
  beginTime: string;
  endTime: string;
  type: 'teaching' | 'break';
  createdAt?: Timestamp;
}

export interface SupportRequest {
  id: string;
  name: string;
  email: string;
  requestType: string;
  description: string;
  status: 'open' | 'reviewed';
  senderRole?: UserRole;
  studentName?: string;
  adminReply?: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface OfficialLetter {
  id: string;
  refNo: string;
  letterDate: string;
  recipient?: string;
  subject: string;
  body: string;
  headerTitleOm?: string;
  headerTitleEn?: string;
  tagline?: string;
  addressLine?: string;
  contactLine?: string;
  signatoryName?: string;
  signatoryTitle?: string;
  accentStyle?: 'emerald' | 'classic' | 'gold';
  showLogo?: boolean;
  showStampBox?: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const PRIMARY_GRADE_OPTIONS = [
  { id: 'cls_kg1', name: 'KG-1 — Kindergarten 1', code: 'KG1' },
  { id: 'cls_kg2', name: 'KG-2 — Kindergarten 2', code: 'KG2' },
  { id: 'cls_kg3', name: 'KG-3 — Kindergarten 3', code: 'KG3' },
  { id: 'cls_grade1', name: 'Grade 1 — Kutaa 1', code: 'G1' },
  { id: 'cls_grade2', name: 'Grade 2 — Kutaa 2', code: 'G2' },
  { id: 'cls_grade3', name: 'Grade 3 — Kutaa 3', code: 'G3' },
  { id: 'cls_grade4', name: 'Grade 4 — Kutaa 4', code: 'G4' },
  { id: 'cls_grade5', name: 'Grade 5 — Kutaa 5', code: 'G5' },
  { id: 'cls_grade6', name: 'Grade 6 — Kutaa 6', code: 'G6' },
  { id: 'cls_grade7', name: 'Grade 7 — Kutaa 7', code: 'G7' },
  { id: 'cls_grade8', name: 'Grade 8 — Kutaa 8', code: 'G8' },
] as const;

export function getGradeSortRank(name: string): number {
  const lower = name.toLowerCase();
  const kgMatch = lower.match(/kg[\s\-]*(\d+)/);
  if (kgMatch) return Number(kgMatch[1]);
  const gradeMatch = lower.match(/(?:grade|kutaa)\s*(\d+)/);
  if (gradeMatch) return 10 + Number(gradeMatch[1]);
  return 100;
}

export function sortClassesByGrade<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const rankDiff = getGradeSortRank(a.name) - getGradeSortRank(b.name);
    if (rankDiff !== 0) return rankDiff;
    return a.name.localeCompare(b.name);
  });
}

export function computeLetterGrade(score: string, maxScore: number, scale: GradeBand[] = DEFAULT_GRADING_SCALE): string {
  const trimmed = score.trim().toUpperCase();
  if (trimmed === 'AB') return 'AB';
  const numeric = Number(trimmed);
  if (Number.isNaN(numeric) || maxScore <= 0) return '-';
  const pct = (numeric / maxScore) * 100;
  const matched = scale.find((band) => pct >= band.minPercent && pct <= band.maxPercent)
    ?? scale.find((band) => pct >= band.minPercent);
  return matched ? matched.grade : 'F';
}

export function parseGradingScale(json?: string): GradeBand[] {
  if (!json) return DEFAULT_GRADING_SCALE;
  try {
    const parsed = JSON.parse(json) as GradeBand[];
    if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0].grade === 'string') {
      return parsed;
    }
  } catch {
    return DEFAULT_GRADING_SCALE;
  }
  return DEFAULT_GRADING_SCALE;
}
