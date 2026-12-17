import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  PRIMARY_CLASSES,
  PRIMARY_CLASS_FALLBACKS,
  syncPrimaryClassesAndMaterials,
} from '../lib/seedData';
import { useAuth } from './AuthContext';
import {
  sortClassesByGrade,
  type AdminMarker,
  type AttendanceRecord,
  type CommunityPost,
  type Exam,
  type FeePayment,
  type FinanceTransaction,
  type ImportHistory,
  type LeavePeriod,
  type MarkRecord,
  type NotificationItem,
  type RegistrationRequest,
  type SchoolBankAccount,
  type SchoolClass,
  type SchoolDocument,
  type SchoolEvent,
  type Student,
  type StudentIdCardRequest,
  type Subject,
  type SupportRequest,
  type Teacher,
  type TeacherSubmission,
  type TimetableSlot,
  type TransportRoute,
  type UserProfile,
  type WorkingHour,
} from '../types/school';

interface SchoolDataContextValue {
  classes: SchoolClass[];
  subjects: Subject[];
  students: Student[];
  teachers: Teacher[];
  exams: Exam[];
  marks: MarkRecord[];
  timetable: TimetableSlot[];
  attendance: AttendanceRecord[];
  events: SchoolEvent[];
  notifications: NotificationItem[];
  transport: TransportRoute[];
  leaves: LeavePeriod[];
  registrationRequests: RegistrationRequest[];
  users: UserProfile[];
  admins: AdminMarker[];
  payments: FeePayment[];
  bankAccounts: SchoolBankAccount[];
  financeTransactions: FinanceTransaction[];
  idCardRequests: StudentIdCardRequest[];
  documents: SchoolDocument[];
  posts: CommunityPost[];
  importHistory: ImportHistory[];
  workingHours: WorkingHour[];
  supportRequests: SupportRequest[];
  teacherSubmissions: TeacherSubmission[];
  dataLoading: boolean;
}

const SchoolDataContext = createContext<SchoolDataContextValue | null>(null);

export function SchoolDataProvider({ children }: { children: React.ReactNode }) {
  const { authReady, user, userProfile, isAdmin, effectiveRole } = useAuth();

  const [classes, setClasses] = useState<SchoolClass[]>(() => sortClassesByGrade(PRIMARY_CLASS_FALLBACKS));
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [marks, setMarks] = useState<MarkRecord[]>([]);
  const [timetable, setTimetable] = useState<TimetableSlot[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [transport, setTransport] = useState<TransportRoute[]>([]);
  const [leaves, setLeaves] = useState<LeavePeriod[]>([]);
  const [registrationRequests, setRegistrationRequests] = useState<RegistrationRequest[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [admins, setAdmins] = useState<AdminMarker[]>([]);
  const [payments, setPayments] = useState<FeePayment[]>([]);
  const [bankAccounts, setBankAccounts] = useState<SchoolBankAccount[]>([]);
  const [financeTransactions, setFinanceTransactions] = useState<FinanceTransaction[]>([]);
  const [idCardRequests, setIdCardRequests] = useState<StudentIdCardRequest[]>([]);
  const [documents, setDocuments] = useState<SchoolDocument[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [importHistory, setImportHistory] = useState<ImportHistory[]>([]);
  const [workingHours, setWorkingHours] = useState<WorkingHour[]>([]);
  const [supportRequests, setSupportRequests] = useState<SupportRequest[]>([]);
  const [teacherSubmissions, setTeacherSubmissions] = useState<TeacherSubmission[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [missingPrimaryInDb, setMissingPrimaryInDb] = useState(false);
  const autoSyncedPrimaryRef = useRef(false);

  useEffect(() => {
    if (!authReady || !user || !isAdmin || !missingPrimaryInDb || autoSyncedPrimaryRef.current) {
      return;
    }
    autoSyncedPrimaryRef.current = true;
    void syncPrimaryClassesAndMaterials(user.uid);
  }, [authReady, user, isAdmin, missingPrimaryInDb]);

  useEffect(() => {
    if (!authReady || !user) {
      setClasses(sortClassesByGrade(PRIMARY_CLASS_FALLBACKS));
      setSubjects([]);
      setStudents([]);
      setTeachers([]);
      setExams([]);
      setMarks([]);
      setTimetable([]);
      setAttendance([]);
      setEvents([]);
      setNotifications([]);
      setTransport([]);
      setLeaves([]);
      setRegistrationRequests([]);
      setUsers([]);
      setAdmins([]);
      setPayments([]);
      setBankAccounts([]);
      setFinanceTransactions([]);
      setIdCardRequests([]);
      setDocuments([]);
      setPosts([]);
      setImportHistory([]);
      setWorkingHours([]);
      setSupportRequests([]);
      setTeacherSubmissions([]);
      setMissingPrimaryInDb(false);
      autoSyncedPrimaryRef.current = false;
      setDataLoading(false);
      return;
    }

    const isActiveMember = isAdmin || userProfile?.status === 'active';
    const unsubs: Unsubscribe[] = [];

    // Classes are readable by any verified user (needed on pending enrollment form too)
    // Always merge KG-1 to Grade 8 defaults so every Select Class dropdown includes them.
    unsubs.push(
      onSnapshot(
        query(collection(db, 'classes'), limit(100)),
        (snap) => {
          const firestoreItems = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SchoolClass, 'id'>) }));
          const firestoreMap = new Map(firestoreItems.map((c) => [c.id, c]));
          const merged: SchoolClass[] = [
            ...PRIMARY_CLASS_FALLBACKS.map((fallback) => firestoreMap.get(fallback.id) || fallback),
            ...firestoreItems.filter((c) => !PRIMARY_CLASS_FALLBACKS.some((f) => f.id === c.id)),
          ];
          setClasses(sortClassesByGrade(merged));
          setMissingPrimaryInDb(PRIMARY_CLASSES.some((pc) => !firestoreMap.has(pc.id)));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'classes')
      )
    );

    if (!isActiveMember) {
      setDataLoading(false);
      return () => {
        unsubs.forEach((u) => u());
      };
    }

    setDataLoading(true);

    const actualIsTeacher = userProfile?.role === 'teacher' && userProfile?.status === 'active';
    const actualIsFinance = userProfile?.role === 'finance' && userProfile?.status === 'active';
    const isStaffMember = isAdmin || actualIsTeacher;
    const baseRole = isAdmin ? 'admin' : userProfile?.role || 'student';

    // Public-to-verified-members academic collections
    unsubs.push(
      onSnapshot(
        query(collection(db, 'subjects'), limit(200)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) }));
          items.sort((a, b) => a.name.localeCompare(b.name));
          setSubjects(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'subjects')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'exams'), limit(100)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Exam, 'id'>) }));
          items.sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
          setExams(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'exams')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'timetable'), limit(300)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TimetableSlot, 'id'>) }));
          setTimetable(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'timetable')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'events'), limit(150)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SchoolEvent, 'id'>) }));
          items.sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
          setEvents(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'events')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'transport'), limit(100)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TransportRoute, 'id'>) }));
          items.sort((a, b) => a.routeName.localeCompare(b.routeName));
          setTransport(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'transport')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'leaves'), limit(100)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeavePeriod, 'id'>) }));
          items.sort((a, b) => (a.fromDate || '').localeCompare(b.fromDate || ''));
          setLeaves(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'leaves')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'documents'), limit(150)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SchoolDocument, 'id'>) }));
          items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
          setDocuments(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'documents')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), limit(150)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityPost, 'id'>) }));
          items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
          setPosts(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'working_hours'), limit(30)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkingHour, 'id'>) }));
          items.sort((a, b) => (a.beginTime || '').localeCompare(b.beginTime || ''));
          setWorkingHours(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'working_hours')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'school_bank_accounts'), limit(50)),
        (snap) => {
          const items = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SchoolBankAccount, 'id'>),
          }));
          items.sort((a, b) => a.bankName.localeCompare(b.bankName));
          setBankAccounts(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'school_bank_accounts')
      )
    );

    // Role-scoped collections
    if (isStaffMember) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'students'), limit(300)),
          (snap) => {
            const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }));
            items.sort((a, b) => a.fullName.localeCompare(b.fullName));
            setStudents(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'students')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'teachers'), limit(150)),
          (snap) => {
            const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Teacher, 'id'>) }));
            items.sort((a, b) => a.fullName.localeCompare(b.fullName));
            setTeachers(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'teachers')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'marks'), limit(500)),
          (snap) => {
            setMarks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MarkRecord, 'id'>) })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'marks')
        )
      );

      if (isAdmin) {
        unsubs.push(
          onSnapshot(
            query(collection(db, 'attendance'), limit(200)),
            (snap) => {
              const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }));
              items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
              setAttendance(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'attendance')
          )
        );
      } else {
        unsubs.push(
          onSnapshot(
            query(collection(db, 'attendance'), where('type', '==', 'student'), limit(200)),
            (snap) => {
              const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }));
              items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
              setAttendance(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'attendance')
          )
        );
      }

      unsubs.push(
        onSnapshot(
          query(collection(db, 'notifications'), limit(100)),
          (snap) => {
            const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }));
            items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
            setNotifications(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
        )
      );

      if (isAdmin) {
        unsubs.push(
          onSnapshot(
            query(collection(db, 'users'), limit(200)),
            (snap) => {
              const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserProfile, 'id'>) }));
              items.sort((a, b) => a.displayName.localeCompare(b.displayName));
              setUsers(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'users')
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'payments'), limit(300)),
            (snap) => {
              const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FeePayment, 'id'>) }));
              items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
              setPayments(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
          )
        );
      } else {
        setUsers([]);
        setPayments([]);
        setAdmins([]);
        setRegistrationRequests([]);
      }

      unsubs.push(
        onSnapshot(
          query(collection(db, 'import_history'), limit(100)),
          (snap) => {
            const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ImportHistory, 'id'>) }));
            items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
            setImportHistory(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'import_history')
        )
      );

      if (isAdmin) {
        unsubs.push(
          onSnapshot(
            query(collection(db, 'support_requests'), limit(100)),
            (snap) => {
              const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportRequest, 'id'>) }));
              items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
              setSupportRequests(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'support_requests')
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'teacher_submissions'), limit(150)),
            (snap) => {
              const items = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<TeacherSubmission, 'id'>),
              }));
              items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
              setTeacherSubmissions(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'teacher_submissions')
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'registration_requests'), limit(150)),
            (snap) => {
              const items = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<RegistrationRequest, 'id'>),
              }));
              items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
              setRegistrationRequests(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'registration_requests')
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'admins'), limit(50)),
            (snap) => {
              const items = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<AdminMarker, 'id'>),
              }));
              setAdmins(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'finance_transactions'), limit(400)),
            (snap) => {
              const items = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<FinanceTransaction, 'id'>),
              }));
              items.sort((a, b) => (b.txDate || '').localeCompare(a.txDate || ''));
              setFinanceTransactions(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'finance_transactions')
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'id_card_requests'), limit(250)),
            (snap) => {
              const items = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<StudentIdCardRequest, 'id'>),
              }));
              items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
              setIdCardRequests(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'id_card_requests')
          )
        );
      } else {
        // Non-admin teachers only see their own submitted reports to Admin
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'support_requests'),
              where('createdBy', '==', user.uid),
              limit(50)
            ),
            (snap) => {
              const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportRequest, 'id'>) }));
              items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
              setSupportRequests(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'support_requests')
          )
        );

        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'teacher_submissions'),
              where('submittedBy', '==', user.uid),
              limit(80)
            ),
            (snap) => {
              const items = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<TeacherSubmission, 'id'>),
              }));
              items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
              setTeacherSubmissions(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'teacher_submissions')
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'id_card_requests'), limit(200)),
            (snap) => {
              const items = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<StudentIdCardRequest, 'id'>),
              }));
              items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
              setIdCardRequests(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'id_card_requests')
          )
        );
        setFinanceTransactions([]);
      }
    } else if (actualIsFinance) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'students'), limit(300)),
          (snap) => {
            const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }));
            items.sort((a, b) => a.fullName.localeCompare(b.fullName));
            setStudents(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'students')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'payments'), limit(300)),
          (snap) => {
            const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FeePayment, 'id'>) }));
            items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
            setPayments(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
        )
      );

      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'support_requests'),
            where('createdBy', '==', user.uid),
            limit(50)
          ),
          (snap) => {
            const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportRequest, 'id'>) }));
            items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
            setSupportRequests(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'support_requests')
        )
      );

      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'notifications'),
            where('receiverType', 'in', ['all', 'student', 'parent', 'class']),
            limit(80)
          ),
          (snap) => {
            const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }));
            items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
            setNotifications(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'finance_transactions'), limit(400)),
          (snap) => {
            const items = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<FinanceTransaction, 'id'>),
            }));
            items.sort((a, b) => (b.txDate || '').localeCompare(a.txDate || ''));
            setFinanceTransactions(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'finance_transactions')
        )
      );
      setIdCardRequests([]);
    } else {
      // Student or Parent scoped queries matching firestore.rules
      const studentFilterField = baseRole === 'parent' ? 'parentUid' : 'userUid';
      const markFilterField = baseRole === 'parent' ? 'parentUid' : 'studentUserUid';

      unsubs.push(
        onSnapshot(
          query(collection(db, 'students'), where(studentFilterField, '==', user.uid), limit(20)),
          (snap) => {
            setStudents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'students')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'marks'), where(markFilterField, '==', user.uid), limit(200)),
          (snap) => {
            setMarks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MarkRecord, 'id'>) })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'marks')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'payments'), where(markFilterField, '==', user.uid), limit(100)),
          (snap) => {
            const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FeePayment, 'id'>) }));
            items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
            setPayments(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'attendance'), where('type', '==', 'student'), limit(150)),
          (snap) => {
            const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }));
            items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
            setAttendance(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'attendance')
        )
      );

      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'notifications'),
            where('receiverType', 'in', ['all', 'student', 'parent', 'class']),
            limit(80)
          ),
          (snap) => {
            const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }));
            items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
            setNotifications(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
        )
      );

      if (baseRole === 'parent') {
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'support_requests'),
              where('createdBy', '==', user.uid),
              limit(50)
            ),
            (snap) => {
              const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportRequest, 'id'>) }));
              items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
              setSupportRequests(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'support_requests')
          )
        );
      } else {
        setSupportRequests([]);
      }

      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'id_card_requests'),
            where('applicantUid', '==', user.uid),
            limit(25)
          ),
          (snap) => {
            const items = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<StudentIdCardRequest, 'id'>),
            }));
            items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
            setIdCardRequests(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'id_card_requests')
        )
      );
      setFinanceTransactions([]);
    }

    setDataLoading(false);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, isAdmin, userProfile?.role, userProfile?.status]);

  const scopedValue = useMemo<SchoolDataContextValue>(() => {
    const uid = user?.uid || '';

    if (effectiveRole === 'admin') {
      return {
        classes,
        subjects,
        students,
        teachers,
        exams,
        marks,
        timetable,
        attendance,
        events,
        notifications,
        transport,
        leaves,
        registrationRequests,
        users,
        admins,
        payments,
        bankAccounts,
        financeTransactions,
        idCardRequests,
        documents,
        posts,
        importHistory,
        workingHours,
        supportRequests,
        teacherSubmissions,
        dataLoading,
      };
    }

    if (effectiveRole === 'teacher') {
      return {
        classes,
        subjects,
        students,
        teachers,
        exams,
        marks,
        timetable,
        attendance: attendance.filter((a) => a.type === 'student'),
        events,
        notifications: notifications.filter(
          (n) => ['all', 'teacher', 'class'].includes(n.receiverType) || (uid && n.createdBy === uid)
        ),
        transport,
        leaves,
        registrationRequests: [],
        users: [],
        admins: [],
        payments: [],
        bankAccounts,
        financeTransactions: [],
        idCardRequests,
        documents,
        posts,
        importHistory,
        workingHours,
        supportRequests: uid ? supportRequests.filter((r) => r.createdBy === uid) : [],
        teacherSubmissions: uid ? teacherSubmissions.filter((s) => s.submittedBy === uid) : [],
        dataLoading,
      };
    }

    if (effectiveRole === 'finance') {
      return {
        classes,
        subjects: [],
        students,
        teachers: [],
        exams: [],
        marks: [],
        timetable: [],
        attendance: [],
        events,
        notifications: notifications.filter(
          (n) => ['all', 'student', 'parent', 'class'].includes(n.receiverType) || (uid && n.createdBy === uid)
        ),
        transport: [],
        leaves: [],
        registrationRequests: [],
        users: [],
        admins: [],
        payments,
        bankAccounts,
        financeTransactions,
        idCardRequests: [],
        documents: [],
        posts,
        importHistory: [],
        workingHours,
        supportRequests: uid ? supportRequests.filter((r) => r.createdBy === uid) : [],
        teacherSubmissions: [],
        dataLoading,
      };
    }

    if (effectiveRole === 'student') {
      const scopedStudents = isAdmin
        ? students.length > 0
          ? [students[0]]
          : []
        : students;
      const studentIds = new Set(scopedStudents.map((s) => s.id));
      const classIds = new Set(scopedStudents.map((s) => s.classId));
      return {
        classes,
        subjects,
        students: scopedStudents,
        teachers: [],
        exams,
        marks: marks.filter((m) => studentIds.has(m.studentId)),
        timetable,
        attendance:
          classIds.size > 0
            ? attendance.filter((a) => a.type === 'student' && (!a.classId || classIds.has(a.classId)))
            : [],
        events,
        notifications: notifications.filter((n) =>
          ['all', 'student', 'class'].includes(n.receiverType)
        ),
        transport,
        leaves,
        registrationRequests: [],
        users: [],
        admins: [],
        payments: payments.filter((p) => studentIds.has(p.studentId)),
        bankAccounts: bankAccounts.filter((b) => b.isActive),
        financeTransactions: [],
        idCardRequests: isAdmin
          ? idCardRequests
          : idCardRequests.filter((c) => c.applicantUid === uid || studentIds.has(c.studentId)),
        documents,
        posts,
        importHistory: [],
        workingHours,
        supportRequests: [],
        teacherSubmissions: [],
        dataLoading,
      };
    }

    // Parent role (or previewing Parent portal)
    const sampleParent = isAdmin ? students.find((s) => s.parentEmail || s.parentName) || students[0] : undefined;
    const scopedChildren = isAdmin
      ? sampleParent
        ? sampleParent.parentEmail
          ? students.filter((s) => s.parentEmail === sampleParent.parentEmail)
          : [sampleParent]
        : []
      : students;
    const childIds = new Set(scopedChildren.map((s) => s.id));
    const childClassIds = new Set(scopedChildren.map((s) => s.classId));

    return {
      classes,
      subjects,
      students: scopedChildren,
      teachers: [],
      exams,
      marks: marks.filter((m) => childIds.has(m.studentId)),
      timetable,
      attendance:
        childClassIds.size > 0
          ? attendance.filter((a) => a.type === 'student' && (!a.classId || childClassIds.has(a.classId)))
          : [],
      events,
      notifications: notifications.filter((n) =>
        ['all', 'parent', 'class'].includes(n.receiverType)
      ),
      transport,
      leaves,
      registrationRequests: [],
      users: [],
      admins: [],
      payments: payments.filter((p) => childIds.has(p.studentId)),
      bankAccounts: bankAccounts.filter((b) => b.isActive),
      financeTransactions: [],
      idCardRequests: isAdmin
        ? idCardRequests
        : idCardRequests.filter((c) => c.applicantUid === uid || childIds.has(c.studentId)),
      documents,
      posts,
      importHistory: [],
      workingHours,
      supportRequests: uid ? supportRequests.filter((r) => r.createdBy === uid) : [],
      teacherSubmissions: [],
      dataLoading,
    };
  }, [
    effectiveRole,
    isAdmin,
    user?.uid,
    classes,
    subjects,
    students,
    teachers,
    exams,
    marks,
    timetable,
    attendance,
    events,
    notifications,
    transport,
    leaves,
    registrationRequests,
    users,
    admins,
    payments,
    bankAccounts,
    financeTransactions,
    idCardRequests,
    documents,
    posts,
    importHistory,
    workingHours,
    supportRequests,
    teacherSubmissions,
    dataLoading,
  ]);

  return (
    <SchoolDataContext.Provider value={scopedValue}>
      {children}
    </SchoolDataContext.Provider>
  );
}

export function useSchoolData() {
  const ctx = useContext(SchoolDataContext);
  if (!ctx) {
    throw new Error('useSchoolData must be used inside SchoolDataProvider');
  }
  return ctx;
}
