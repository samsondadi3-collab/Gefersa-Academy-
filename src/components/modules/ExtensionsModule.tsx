import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Flag,
  History,
  Image as ImageIcon,
  Landmark,
  Layers,
  MessageSquarePlus,
  Paperclip,
  Pencil,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { ETHIOPIAN_MONTHS, formatEthiopianDate, toEthiopianDate } from '../../lib/ethiopianCalendar';
import { compressImageToDataUrl, isSafeImageDataUrl } from '../../lib/imageUtils';
import { ensurePrimaryClassInFirestore } from '../../lib/seedData';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import {
  LOGO_ASSET_PATH,
  VALIDATION_LIMITS,
  type CommunityPost,
  type DocumentCategory,
  type FeePayment,
  type ImportHistory,
  type NavSection,
  type PaymentMethod,
  type PaymentStatus,
  type PostCategory,
  type SchoolDocument,
} from '../../types/school';

function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
}

function isSafeDataUrl(url?: string): boolean {
  return Boolean(url && url.startsWith('data:'));
}

// ============================================================================
// 1. FEES, REMOTE PAYMENTS & FINANCE VERIFICATION (wpsp-payment.php)
// ============================================================================
const PAYMENT_METHODS: PaymentMethod[] = [
  'Telebirr',
  'CBE Birr',
  'CBE Bank',
  'Awash Bank',
  'Coop Bank',
  'Abyssinia Bank',
  'Awash Birr',
  'Bank Transfer',
  'Cash Office',
];

const REMOTE_METHODS: PaymentMethod[] = [
  'Telebirr',
  'CBE Birr',
  'CBE Bank',
  'Awash Bank',
  'Coop Bank',
  'Abyssinia Bank',
  'Awash Birr',
  'Bank Transfer',
];

const SEMESTER_OPTIONS = ['Semester 1', 'Semester 2', 'Summer Term', 'Annual'];

function channelToPaymentMethod(channelType?: string): PaymentMethod {
  switch (channelType) {
    case 'Telebirr':
      return 'Telebirr';
    case 'CBE':
      return 'CBE Bank';
    case 'Awash':
      return 'Awash Bank';
    case 'Coop Bank':
      return 'Coop Bank';
    case 'Abyssinia':
      return 'Abyssinia Bank';
    case 'Cash':
      return 'Cash Office';
    default:
      return 'Bank Transfer';
  }
}

const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; labelOm: string; colorClass: string }
> = {
  paid: {
    label: 'Verified Paid',
    labelOm: 'Mirkaneeffame',
    colorClass: 'text-emerald-700 bg-emerald-50',
  },
  pending_verification: {
    label: 'Pending Review',
    labelOm: 'Eegamaa Jira',
    colorClass: 'text-amber-700 bg-amber-50',
  },
  partial: {
    label: 'Partial',
    labelOm: 'Hir’uu',
    colorClass: 'text-amber-700 bg-amber-50',
  },
  unpaid: {
    label: 'Unpaid',
    labelOm: 'Hin Kaffalamne',
    colorClass: 'text-slate-700 bg-slate-100',
  },
  rejected: {
    label: 'Rejected',
    labelOm: 'Kufaa',
    colorClass: 'text-rose-700 bg-rose-50',
  },
};

export function PaymentsModule({
  globalSearch,
  onNavigate,
}: {
  globalSearch: string;
  onNavigate?: (section: NavSection) => void;
}) {
  const { user, userProfile, effectiveRole, language, settings } = useAuth();
  const { payments, students, classes, bankAccounts } = useSchoolData();
  const canVerify = effectiveRole === 'admin' || effectiveRole === 'finance';
  const canViewAll = canVerify;
  const isStudentOrParent = effectiveRole === 'student' || effectiveRole === 'parent';

  const activeBanks = useMemo(
    () => bankAccounts.filter((b) => b.isActive),
    [bankAccounts]
  );

  const currentEth = useMemo(() => toEthiopianDate(new Date()), []);
  const defaultAcademicYear = settings?.academicYear || `${currentEth.year} E.C.`;

  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [quickStudentQuery, setQuickStudentQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FeePayment | null>(null);
  const [remoteModalOpen, setRemoteModalOpen] = useState(false);
  const [payingExisting, setPayingExisting] = useState<FeePayment | null>(null);
  const [rejectTarget, setRejectTarget] = useState<FeePayment | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [receiptItem, setReceiptItem] = useState<FeePayment | null>(null);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [copiedBankId, setCopiedBankId] = useState<string | null>(null);

  const handleCopyAccount = async (bankId: string, accountNumber: string) => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopiedBankId(bankId);
      window.setTimeout(() => {
        setCopiedBankId((prev) => (prev === bankId ? null : prev));
      }, 2000);
    } catch {
      // Fallback if clipboard API is unavailable inside iframe.
      const input = document.createElement('input');
      input.value = accountNumber;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedBankId(bankId);
      window.setTimeout(() => {
        setCopiedBankId((prev) => (prev === bankId ? null : prev));
      }, 2000);
    }
  };

  const [form, setForm] = useState({
    studentId: '',
    parentName: '',
    title: 'Monthly Tuition Fee',
    billingMonth: currentEth.monthNameOm,
    semester: 'Semester 1',
    academicYear: defaultAcademicYear,
    amount: '2800',
    currency: 'ETB',
    status: 'paid' as PaymentStatus,
    bankAccountId: '',
    paymentMethod: 'Telebirr' as PaymentMethod,
    paidDate: new Date().toISOString().slice(0, 10),
    referenceNo: '',
    receiptDataUrl: '',
    notes: '',
  });

  const [remoteForm, setRemoteForm] = useState({
    studentId: '',
    parentName: '',
    title: 'Monthly Tuition Fee',
    billingMonth: currentEth.monthNameOm,
    semester: 'Semester 1',
    academicYear: defaultAcademicYear,
    amount: '2800',
    bankAccountId: '',
    paymentMethod: 'Telebirr' as PaymentMethod,
    paidDate: new Date().toISOString().slice(0, 10),
    referenceNo: '',
    receiptDataUrl: '',
    notes: '',
  });

  const handleReceiptUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'admin' | 'remote'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReceiptError(null);
    setReceiptBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 960, 320000);
      if (target === 'admin') {
        setForm((prev) => ({ ...prev, receiptDataUrl: dataUrl }));
      } else {
        setRemoteForm((prev) => ({ ...prev, receiptDataUrl: dataUrl }));
      }
    } catch (err) {
      setReceiptError(err instanceof Error ? err.message : 'Unable to process receipt image.');
    } finally {
      setReceiptBusy(false);
    }
  };

  const quickMatchedStudents = useMemo(() => {
    const q = quickStudentQuery.trim().toLowerCase();
    if (!q) return [];
    return students
      .filter(
        (s) =>
          s.fullName.toLowerCase().includes(q) ||
          s.rollNo.toLowerCase().includes(q) ||
          (s.className || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [students, quickStudentQuery]);

  const selectedQuickStudent = useMemo(
    () => (selectedStudentId ? students.find((s) => s.id === selectedStudentId) || null : null),
    [students, selectedStudentId]
  );

  const filteredPayments = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return payments.filter((p) => {
      if (selectedStudentId && p.studentId !== selectedStudentId) return false;
      if (classFilter !== 'all' && p.classId !== classFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (p.studentName || '').toLowerCase().includes(q) ||
        (p.rollNo || '').toLowerCase().includes(q) ||
        (p.parentName || '').toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        (p.referenceNo || '').toLowerCase().includes(q) ||
        (p.bankName || '').toLowerCase().includes(q) ||
        (p.paymentMethod || '').toLowerCase().includes(q)
      );
    });
  }, [payments, selectedStudentId, classFilter, statusFilter, globalSearch]);

  const totals = useMemo(() => {
    let collected = 0;
    let pendingAmount = 0;
    let pendingCount = 0;
    let outstanding = 0;
    for (const p of filteredPayments) {
      const amt = Number(p.amount) || 0;
      if (p.status === 'paid') {
        collected += amt;
      } else if (p.status === 'pending_verification') {
        pendingAmount += amt;
        pendingCount++;
      } else {
        outstanding += amt;
      }
    }
    return { collected, pendingAmount, pendingCount, outstanding };
  }, [filteredPayments]);

  const openAdd = (preselectStudentId?: string) => {
    const stId = preselectStudentId || selectedStudentId || students[0]?.id || '';
    const st = students.find((s) => s.id === stId);
    const defaultBank = activeBanks[0];
    setEditing(null);
    setReceiptError(null);
    setForm({
      studentId: stId,
      parentName: st?.parentName || '',
      title: `Tuition Fee — ${currentEth.monthNameOm}`,
      billingMonth: currentEth.monthNameOm,
      semester: 'Semester 1',
      academicYear: defaultAcademicYear,
      amount: '2800',
      currency: 'ETB',
      status: 'paid',
      bankAccountId: defaultBank?.id || '',
      paymentMethod: defaultBank ? channelToPaymentMethod(defaultBank.channelType) : 'Telebirr',
      paidDate: new Date().toISOString().slice(0, 10),
      referenceNo: '',
      receiptDataUrl: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (p: FeePayment) => {
    const st = students.find((s) => s.id === p.studentId);
    setEditing(p);
    setReceiptError(null);
    setForm({
      studentId: p.studentId,
      parentName: p.parentName || st?.parentName || '',
      title: p.title,
      billingMonth: p.billingMonth || currentEth.monthNameOm,
      semester: p.semester || 'Semester 1',
      academicYear: p.academicYear || defaultAcademicYear,
      amount: String(p.amount),
      currency: p.currency || 'ETB',
      status: p.status,
      bankAccountId: p.bankAccountId || '',
      paymentMethod: p.paymentMethod || 'Telebirr',
      paidDate: p.paidDate || '',
      referenceNo: p.referenceNo || '',
      receiptDataUrl: p.receiptDataUrl || '',
      notes: p.notes || '',
    });
    setModalOpen(true);
  };

  const openRemoteNew = () => {
    const st = students[0];
    const defaultBank = activeBanks[0];
    setPayingExisting(null);
    setReceiptError(null);
    setRemoteForm({
      studentId: st?.id || '',
      parentName:
        st?.parentName || (effectiveRole === 'parent' ? userProfile?.displayName || '' : ''),
      title: `Tuition Fee — ${currentEth.monthNameOm}`,
      billingMonth: currentEth.monthNameOm,
      semester: 'Semester 1',
      academicYear: defaultAcademicYear,
      amount: '2800',
      bankAccountId: defaultBank?.id || '',
      paymentMethod: defaultBank ? channelToPaymentMethod(defaultBank.channelType) : 'Telebirr',
      paidDate: new Date().toISOString().slice(0, 10),
      referenceNo: '',
      receiptDataUrl: '',
      notes: '',
    });
    setRemoteModalOpen(true);
  };

  const openRemoteForInvoice = (p: FeePayment) => {
    const st = students.find((s) => s.id === p.studentId);
    const defaultBank = activeBanks.find((b) => b.id === p.bankAccountId) || activeBanks[0];
    setPayingExisting(p);
    setReceiptError(null);
    setRemoteForm({
      studentId: p.studentId,
      parentName:
        p.parentName ||
        st?.parentName ||
        (effectiveRole === 'parent' ? userProfile?.displayName || '' : ''),
      title: p.title,
      billingMonth: p.billingMonth || currentEth.monthNameOm,
      semester: p.semester || 'Semester 1',
      academicYear: p.academicYear || defaultAcademicYear,
      amount: String(p.amount),
      bankAccountId: defaultBank?.id || '',
      paymentMethod: defaultBank
        ? channelToPaymentMethod(defaultBank.channelType)
        : p.paymentMethod && p.paymentMethod !== 'Cash Office'
          ? p.paymentMethod
          : 'Telebirr',
      paidDate: new Date().toISOString().slice(0, 10),
      referenceNo: p.referenceNo || '',
      receiptDataUrl: p.receiptDataUrl || '',
      notes: p.notes || '',
    });
    setRemoteModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canVerify) return;
    const student = students.find((s) => s.id === form.studentId);
    if (!student) return;
    const cls = classes.find((c) => c.id === student.classId);
    const selectedBank = bankAccounts.find((b) => b.id === form.bankAccountId);

    const amountNum = Math.max(0, Math.min(1000000, Number(form.amount) || 0));
    setSaving(true);
    setBanner(null);
    try {
      const verifierPayload =
        form.status === 'paid'
          ? {
              verifiedByUid: user.uid,
              verifiedByName: (userProfile?.displayName || 'Finance / Admin').slice(0, 120),
              verifiedAt: serverTimestamp(),
              rejectionReason: '',
            }
          : {};

      const sharedPeriodAndBank = {
        parentName: (form.parentName.trim() || student.parentName || '').slice(0, 140),
        billingMonth: form.billingMonth.trim().slice(0, 40),
        semester: form.semester.trim().slice(0, 40),
        academicYear: form.academicYear.trim().slice(0, 40),
        bankAccountId: selectedBank?.id || form.bankAccountId || '',
        bankName: (selectedBank?.bankName || '').slice(0, 120),
        bankAccountNumber: (selectedBank?.accountNumber || '').slice(0, 80),
        receiptDataUrl: form.receiptDataUrl || '',
      };

      if (editing) {
        await updateDoc(doc(db, 'payments', editing.id), {
          ...sharedPeriodAndBank,
          title: form.title.trim().slice(0, VALIDATION_LIMITS.paymentTitleMax),
          amount: amountNum,
          currency: form.currency.trim().slice(0, 12) || 'ETB',
          status: form.status,
          paymentMethod: form.paymentMethod,
          paidDate: form.status === 'unpaid' ? '' : form.paidDate.trim().slice(0, 30),
          referenceNo: form.referenceNo.trim().slice(0, 80),
          notes: form.notes.trim().slice(0, VALIDATION_LIMITS.paymentNotesMax),
          studentUserUid: student.userUid || '',
          parentUid: student.parentUid || '',
          ...verifierPayload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'payments', generateDocId('pay')), {
          studentId: student.id,
          studentName: student.fullName.slice(0, 180),
          rollNo: student.rollNo.slice(0, 40),
          classId: student.classId,
          className: (cls?.name || student.className || '').slice(0, 80),
          ...sharedPeriodAndBank,
          studentUserUid: student.userUid || '',
          parentUid: student.parentUid || '',
          title: form.title.trim().slice(0, VALIDATION_LIMITS.paymentTitleMax),
          amount: amountNum,
          currency: form.currency.trim().slice(0, 12) || 'ETB',
          status: form.status,
          paymentMethod: form.paymentMethod,
          paidDate: form.status === 'unpaid' ? '' : form.paidDate.trim().slice(0, 30),
          referenceNo: form.referenceNo.trim().slice(0, 80),
          notes: form.notes.trim().slice(0, VALIDATION_LIMITS.paymentNotesMax),
          ...verifierPayload,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setModalOpen(false);
      setBanner('Fee payment record saved.');
    } catch (err) {
      handleFirestoreError(
        err,
        editing ? OperationType.UPDATE : OperationType.CREATE,
        editing ? `payments/${editing.id}` : 'payments'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (activeBanks.length > 0 && !remoteForm.bankAccountId) {
      setReceiptError('Please select one of the school bank accounts below.');
      return;
    }
    const selectedBank = bankAccounts.find((b) => b.id === remoteForm.bankAccountId);
    const chosenMethod = selectedBank
      ? channelToPaymentMethod(selectedBank.channelType)
      : remoteForm.paymentMethod;

    setSaving(true);
    setBanner(null);
    try {
      const periodAndBank = {
        parentName: remoteForm.parentName.trim().slice(0, 140),
        billingMonth: remoteForm.billingMonth.trim().slice(0, 40),
        semester: remoteForm.semester.trim().slice(0, 40),
        academicYear: remoteForm.academicYear.trim().slice(0, 40),
        bankAccountId: selectedBank?.id || '',
        bankName: (selectedBank?.bankName || '').slice(0, 120),
        bankAccountNumber: (selectedBank?.accountNumber || '').slice(0, 80),
        receiptDataUrl: remoteForm.receiptDataUrl || '',
      };

      if (payingExisting) {
        await updateDoc(doc(db, 'payments', payingExisting.id), {
          ...periodAndBank,
          status: 'pending_verification',
          paymentMethod: chosenMethod,
          paidDate: remoteForm.paidDate.trim().slice(0, 30),
          referenceNo: remoteForm.referenceNo.trim().slice(0, 80),
          notes: remoteForm.notes.trim().slice(0, VALIDATION_LIMITS.paymentNotesMax),
          submittedByUid: user.uid,
          submittedAt: serverTimestamp(),
          rejectionReason: '',
          updatedAt: serverTimestamp(),
        });
      } else {
        const student = students.find((s) => s.id === remoteForm.studentId);
        if (!student) return;
        const cls = classes.find((c) => c.id === student.classId);
        const amountNum = Math.max(1, Math.min(1000000, Number(remoteForm.amount) || 0));
        await setDoc(doc(db, 'payments', generateDocId('pay')), {
          studentId: student.id,
          studentName: student.fullName.slice(0, 180),
          rollNo: student.rollNo.slice(0, 40),
          classId: student.classId,
          className: (cls?.name || student.className || '').slice(0, 80),
          ...periodAndBank,
          parentName: (remoteForm.parentName.trim() || student.parentName || '').slice(0, 140),
          studentUserUid: student.userUid || (effectiveRole === 'student' ? user.uid : ''),
          parentUid: student.parentUid || (effectiveRole === 'parent' ? user.uid : ''),
          title: remoteForm.title.trim().slice(0, VALIDATION_LIMITS.paymentTitleMax),
          amount: amountNum,
          currency: 'ETB',
          status: 'pending_verification',
          paymentMethod: chosenMethod,
          paidDate: remoteForm.paidDate.trim().slice(0, 30),
          referenceNo: remoteForm.referenceNo.trim().slice(0, 80),
          notes: remoteForm.notes.trim().slice(0, VALIDATION_LIMITS.paymentNotesMax),
          submittedByUid: user.uid,
          submittedAt: serverTimestamp(),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setRemoteModalOpen(false);
      setPayingExisting(null);
      setBanner(
        language === 'om'
          ? 'Nagaheen kaffaltii keessan Admin fi Faayinaansiif ergameera. Akkuma mirkanaa’een nagahee maxxansuun ni banama.'
          : 'Payment receipt & details submitted! Admin and the Finance Head will verify your bank transfer shortly.'
      );
    } catch (err) {
      handleFirestoreError(
        err,
        payingExisting ? OperationType.UPDATE : OperationType.CREATE,
        payingExisting ? `payments/${payingExisting.id}` : 'payments'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyApprove = async (p: FeePayment) => {
    if (!user || !canVerify) return;
    setSaving(true);
    setBanner(null);
    try {
      await updateDoc(doc(db, 'payments', p.id), {
        status: 'paid',
        verifiedByUid: user.uid,
        verifiedByName: (userProfile?.displayName || 'Finance / Admin').slice(0, 120),
        verifiedAt: serverTimestamp(),
        rejectionReason: '',
        updatedAt: serverTimestamp(),
      });
      setBanner(`Verified and approved fee payment for ${p.studentName || p.studentId}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `payments/${p.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canVerify || !rejectTarget) return;
    setSaving(true);
    setBanner(null);
    try {
      await updateDoc(doc(db, 'payments', rejectTarget.id), {
        status: 'rejected',
        rejectionReason:
          rejectionReason.trim().slice(0, 300) || 'Reference number or slip could not be verified.',
        verifiedByUid: user.uid,
        verifiedByName: (userProfile?.displayName || 'Finance / Admin').slice(0, 120),
        verifiedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRejectTarget(null);
      setRejectionReason('');
      setBanner('Payment returned for correction.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `payments/${rejectTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'payments', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `payments/${id}`);
    }
  };

  const selectedRemoteStudent = students.find((s) => s.id === remoteForm.studentId);
  const selectedAdminStudent = students.find((s) => s.id === form.studentId);

  return (
    <div className="space-y-5">
      {banner && (
        <div className="p-3.5 rounded-xl bg-[#e8f5f1] border border-[#b9ddd2] text-sm text-[#0b5546] flex items-center justify-between gap-3 no-print">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-semibold">
            ×
          </button>
        </div>
      )}

      {/* Official School Bank Accounts Strip */}
      <div className="bg-white border border-[#dce4e0] rounded-xl p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-[#e8f5f1] text-[#0d7c66] shrink-0">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0f2422] font-heading">
                {language === 'om'
                  ? 'Kaffaltii Manaa — Baankiiwwan Bulchiinsa Mana Barumsaa'
                  : 'Pay School Fees from Home (Kaffaltii Manaa)'}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {language === 'om'
                  ? 'Kaffaltii keessan baankii Bulchiinsi Mana Barumsaa qopheesse keessaa tokkotti ergaatii, nagahee (receipt) suuraa kaasaa ergaa.'
                  : 'Transfer school fees into any School Administration bank account below, then upload your receipt slip with student ID, grade, month/semester/year, and parent name.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('school_forms')}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#dce4e0] bg-[#f4f9f6] text-[#0b3936] text-xs font-semibold rounded-lg hover:bg-[#e8f5f1] whitespace-nowrap shrink-0 cursor-pointer"
                title={
                  language === 'om'
                    ? 'Bara barumsaa, ji’a fi gosa kaffaltii filachuun unka A4 maxxansi'
                    : 'Choose academic year, month, and fee type to print an A4 voucher'
                }
              >
                <ClipboardList className="w-3.5 h-3.5 text-[#0d7c66]" />
                {language === 'om' ? 'Unka Baankii (A4)' : 'Bank Fee Voucher'}
              </button>
            )}
            {isStudentOrParent && students.length > 0 && (
              <button
                type="button"
                onClick={openRemoteNew}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#0a6351] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                {language === 'om' ? 'Nagahee Ergi' : 'Upload Receipt'}
              </button>
            )}
          </div>
        </div>

        {/* Unlinked Student/Parent Actionable Guidance */}
        {isStudentOrParent && students.length === 0 && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-amber-950 leading-relaxed max-w-2xl">
              <div className="font-bold">
                {language === 'om'
                  ? 'Nagahee erguuf profaayiliin barataa keessan Bulchiinsa Mana Barumsaa waliin hidhamuu qaba.'
                  : 'Your student profile must be linked by School Administration before uploading receipts.'}
              </div>
              <p className="text-amber-900 mt-0.5">
                {language === 'om'
                  ? 'Maqaa guutuu barataa, kutaa (KG-1 – Kutaa 8) fi lakkoofsa galmee (yoo qabaattan) erguun akka hidhamu gaafadhaa.'
                  : 'Send the student full name, grade (KG-1 – Grade 8), and admission number so the school office can link your account.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('submit_report')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0b3936] text-white text-xs font-semibold rounded-lg hover:bg-[#0d7c66] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {language === 'om' ? 'Gaaffii Hidhamiinsa Barataa Ergi' : 'Request Student Link'}
                </button>
              )}
              {settings?.phone && (
                <a
                  href={`tel:${settings.phone.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-amber-300 text-amber-950 text-xs font-semibold rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0 tabular-nums"
                >
                  <Phone className="w-3.5 h-3.5 text-amber-700" />
                  {settings.phone}
                </a>
              )}
            </div>
          </div>
        )}

        {/* Linked Student Grade & Period Fee Summary for Parents/Students */}
        {isStudentOrParent && students.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {students.map((st) => {
              const stPaid = payments
                .filter((p) => p.studentId === st.id && p.status === 'paid')
                .reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
              const stDue = payments
                .filter((p) => p.studentId === st.id && p.status !== 'paid')
                .reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
              return (
                <div
                  key={st.id}
                  className="p-3 rounded-lg bg-[#f4f9f6] border border-[#dce4e0] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#0b3936] truncate">{st.fullName}</div>
                    <div className="text-slate-600 truncate tabular-nums">
                      {st.className || st.classId} · ID: {st.rollNo}
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="font-semibold text-emerald-700">
                      {stPaid.toLocaleString()} ETB
                    </div>
                    <div className={`text-[11px] font-medium ${stDue > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                      {stDue > 0
                        ? language === 'om'
                          ? `Hafe: ${stDue.toLocaleString()} ETB`
                          : `Due: ${stDue.toLocaleString()} ETB`
                        : language === 'om'
                          ? 'Kaffalameera'
                          : 'Cleared'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activeBanks.length === 0 ? (
          <div className="p-3 rounded-lg bg-[#f8fbf9] border border-dashed border-[#dce4e0] text-xs text-slate-600 space-y-1">
            <div className="font-medium text-slate-700">
              {canVerify
                ? language === 'om'
                  ? 'Herregni baankii mana barumsaa ammaaf hin qophoofne. Faayinaansii, Herrega & Galii → Bulchaa Baankii banuun CBE, Telebirr, Awash, ykn Coop Bank dabali.'
                  : 'No school bank accounts added yet. Open Finance, Accounts & Revenue → Bank Account Manager to configure CBE, Telebirr, Awash, or Coop Bank accounts.'
                : students.length > 0
                  ? language === 'om'
                    ? 'Herregni baankii Bulchiinsa Mana Barumsaan qophaa’aa jira. Ammas kaffaltii ergitan lakkoofsa ref fi suuraa nagahee "Nagahee Ergi" cuqaasuun erguu dandeessu.'
                    : 'School bank accounts are being configured by School Administration. You can still submit a transfer reference and receipt image using Upload Receipt.'
                  : language === 'om'
                    ? 'Herregni baankii (CBE, Awash, Coop, Telebirr) Bulchiinsa Mana Barumsaan qophaa’aa jira. Yeroo qophaa’u lakkoofsi herregaa asitti ni mul’ata.'
                    : 'Official school bank accounts (CBE, Awash, Coop, Telebirr) are being configured by School Administration and will appear here once activated.'}
            </div>
            <div className="text-[11px] text-slate-500">
              {language === 'om'
                ? 'Hubachiisa: "Unka Baankii (A4)" cuqaasuun bara barumsaa, ji’a kaffaltii fi kutaa barataa filachuun unka maxxanfamu argattu.'
                : 'Tip: Clicking "Bank Fee Voucher" lets you select the academic year, billing month, and student grade to print an A4 voucher.'}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeBanks.map((bank) => {
              const isCopied = copiedBankId === bank.id;
              return (
                <div
                  key={bank.id}
                  className="p-3 rounded-lg bg-[#f8fbf9] border border-[#dce4e0] flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#0d7c66] uppercase">
                      {bank.channelType}
                    </span>
                    <span className="text-[11px] text-slate-500">{bank.branchOrCode || ''}</span>
                  </div>
                  <div className="text-sm font-bold text-[#0f2422]">{bank.bankName}</div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-mono text-sm font-bold text-[#0b3936] tabular-nums truncate">
                      {bank.accountNumber}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyAccount(bank.id, bank.accountNumber)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md border border-[#dce4e0] bg-white text-[#0b3936] hover:bg-[#e8f5f1] shrink-0 whitespace-nowrap cursor-pointer"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-700" />
                          <span>{language === 'om' ? 'Koppii Ta’e' : 'Copied'}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>{language === 'om' ? 'Koppii' : 'Copy'}</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {bank.accountHolder}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Fee Collection Lookup Panel (Admin & Finance only) */}
      {canVerify && students.length > 0 && (
        <div className="bg-white border border-[#dce4e0] rounded-xl p-4 space-y-3 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0b3936]">
              <Search className="w-4 h-4 text-[#0d7c66]" />
              <span>Quick Fee Collection — Search Student by Admission No or Name</span>
            </div>
            {selectedQuickStudent && (
              <button
                type="button"
                onClick={() => {
                  setSelectedStudentId(null);
                  setQuickStudentQuery('');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Clear ({selectedQuickStudent.fullName})
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={quickStudentQuery}
                onChange={(e) => {
                  setQuickStudentQuery(e.target.value);
                  if (!e.target.value.trim()) setSelectedStudentId(null);
                }}
                placeholder="Type Name or Admission / Roll No (e.g. GFA-0101)..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#f8fbf9] border border-[#dce4e0] rounded-lg focus:outline-none focus:bg-white focus:border-[#0d7c66]"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (quickMatchedStudents.length > 0) {
                  setSelectedStudentId(quickMatchedStudents[0].id);
                }
              }}
              disabled={quickMatchedStudents.length === 0}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <span>Load Fees</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {quickMatchedStudents.length > 0 && (
            <div className="divide-y divide-slate-100 border border-[#e2e8e5] rounded-lg bg-[#fcfdfc]">
              {quickMatchedStudents.map((st) => {
                const pendingSum = payments
                  .filter((p) => p.studentId === st.id && p.status !== 'paid')
                  .reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
                const isSelected = selectedStudentId === st.id;
                return (
                  <div
                    key={st.id}
                    className={`px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
                      isSelected ? 'bg-[#e8f5f1]' : 'hover:bg-[#f6f8f7]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedStudentId(st.id)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <span className="font-mono font-semibold text-[#0b3936] mr-2">
                        {st.rollNo}
                      </span>
                      <span className="font-semibold text-[#0f2422]">{st.fullName}</span>
                      <span className="text-slate-500 ml-2">
                        · {st.className || st.classId}
                        {st.parentName ? ` · Parent: ${st.parentName}` : ''}
                      </span>
                    </button>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-bold tabular-nums ${
                          pendingSum > 0 ? 'text-rose-600' : 'text-emerald-700'
                        }`}
                      >
                        {pendingSum > 0
                          ? `Pending: ${pendingSum.toLocaleString()} ETB`
                          : 'Cleared'}
                      </span>
                      {canVerify && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStudentId(st.id);
                            openAdd(st.id);
                          }}
                          className="px-2.5 py-1 bg-[#0b3936] text-white rounded-md font-semibold hover:bg-[#0d7c66] cursor-pointer"
                        >
                          Collect Fee
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5 no-print">
        <div className="bg-white border border-[#e2e8e5] rounded-xl p-3 sm:p-4">
          <div className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-slate-500 leading-tight">
            {language === 'om' ? 'Galmee Kaffaltii' : 'Payment Records'}
          </div>
          <div className="text-lg sm:text-2xl font-bold text-[#0f2422] mt-1 tabular-nums">
            {filteredPayments.length}
          </div>
        </div>
        <div className="bg-white border border-[#e2e8e5] rounded-xl p-3 sm:p-4">
          <div className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-slate-500 leading-tight">
            {language === 'om' ? 'Mirkaneeffame' : 'Verified Paid'}
          </div>
          <div className="text-lg sm:text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            {totals.collected.toLocaleString()} <span className="text-[11px] font-semibold">ETB</span>
          </div>
        </div>
        <div className="bg-white border border-[#e2e8e5] rounded-xl p-3 sm:p-4">
          <div className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-slate-500 leading-tight">
            {language === 'om' ? 'Eegamaa Jira' : 'Pending Review'}
          </div>
          <div className="text-lg sm:text-2xl font-bold text-amber-700 mt-1 tabular-nums">
            {totals.pendingAmount.toLocaleString()} <span className="text-[11px] font-semibold">ETB</span>
          </div>
          <div className="text-[10px] sm:text-xs text-slate-500 mt-0.5 tabular-nums">
            {totals.pendingCount}{' '}
            {language === 'om' ? 'mirkaneessuu eega' : 'awaiting approval'}
          </div>
        </div>
        <div className="bg-white border border-[#e2e8e5] rounded-xl p-3 sm:p-4">
          <div className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-slate-500 leading-tight">
            {language === 'om' ? 'Hin Kaffalamne / Kufaa' : 'Unpaid / Returned'}
          </div>
          <div className="text-lg sm:text-2xl font-bold text-rose-600 mt-1 tabular-nums">
            {totals.outstanding.toLocaleString()} <span className="text-[11px] font-semibold">ETB</span>
          </div>
        </div>
      </div>

      {canVerify && totals.pendingCount > 0 && statusFilter !== 'pending_verification' && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="text-xs sm:text-sm font-medium text-amber-900">
            {totals.pendingCount} remote student/parent fee payment
            {totals.pendingCount > 1 ? 's are' : ' is'} waiting for Admin &amp; Finance Head
            verification.
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter('pending_verification')}
            className="px-3 py-1.5 text-xs font-semibold bg-amber-600 text-white rounded-lg hover:bg-amber-700 whitespace-nowrap shrink-0"
          >
            Review Pending Queue
          </button>
        </div>
      )}

      <div className="bg-white border border-[#e2e8e5] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-3">
          {canViewAll && (
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
            >
              <option value="all">
                {language === 'om' ? 'Kutaa Hunda (KG-1 – 8)' : 'All Grades (KG-1 – 8)'}
              </option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | PaymentStatus)}
            className="px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
          >
            <option value="all">{language === 'om' ? 'Hunda' : 'All Statuses'}</option>
            <option value="pending_verification">
              {language === 'om' ? 'Eegamaa Jira' : 'Pending Review'}
            </option>
            <option value="paid">{language === 'om' ? 'Mirkaneeffame' : 'Verified Paid'}</option>
            <option value="partial">{language === 'om' ? 'Hir’uu' : 'Partial'}</option>
            <option value="unpaid">{language === 'om' ? 'Hin Kaffalamne' : 'Unpaid'}</option>
            <option value="rejected">{language === 'om' ? 'Kufaa' : 'Rejected'}</option>
          </select>
        </div>

        {canVerify && (
          <div className="flex flex-wrap items-center gap-2">
            {students.length === 0 && onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="px-3 py-2 text-xs font-semibold border border-amber-200 bg-amber-50 text-amber-900 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {language === 'om'
                  ? 'Dura Barataa Dabali (Students)'
                  : 'Add Student First'}
              </button>
            )}
            <button
              type="button"
              onClick={() => openAdd()}
              disabled={students.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-sm font-semibold rounded-lg hover:bg-[#0a6351] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Record Fee Payment
            </button>
          </div>
        )}
      </div>

      <div className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#e2e8e5] bg-[#f6f8f7] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">
                  {language === 'om' ? 'Barataa fi Maatii' : 'Student & Parent'}
                </th>
                <th className="py-3 px-4">{language === 'om' ? 'Kutaa' : 'Grade'}</th>
                <th className="py-3 px-4">
                  {language === 'om' ? 'Yeroo fi Kaffaltii' : 'Period & Fee'}
                </th>
                <th className="py-3 px-4">{language === 'om' ? 'Hanga' : 'Amount'}</th>
                <th className="py-3 px-4">
                  {language === 'om' ? 'Baankii, Ref & Nagahee' : 'Bank, Ref & Slip'}
                </th>
                <th className="py-3 px-4">{language === 'om' ? 'Haala' : 'Status'}</th>
                <th className="py-3 px-4 text-right no-print">
                  {language === 'om' ? 'Gocha' : 'Actions'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredPayments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 px-4">
                    <div className="font-medium text-slate-700">
                      {language === 'om'
                        ? 'Kaffaltii kanaan dura galmaa’e hin jiru.'
                        : 'No fee payment records found.'}
                    </div>
                    {isStudentOrParent && students.length === 0 && (
                      <div className="text-xs text-slate-500 mt-1">
                        {language === 'om'
                          ? 'Sababa: Profaayiliin barataa keessan Bulchiinsa Mana Barumsaa waliin hin hidhamne.'
                          : 'Reason: Your student profile has not been linked by School Administration yet.'}
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                filteredPayments.map((p) => {
                  const meta = PAYMENT_STATUS_META[p.status] || PAYMENT_STATUS_META.unpaid;
                  const canPayRow =
                    isStudentOrParent &&
                    (p.status === 'unpaid' || p.status === 'partial' || p.status === 'rejected');

                  return (
                    <tr key={p.id} className="hover:bg-[#f6f8f7]/60">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0f2422]">
                          {p.studentName || p.studentId}
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          ID: {p.rollNo || p.studentId}
                        </div>
                        {p.parentName && (
                          <div className="text-[11px] text-slate-500">Parent: {p.parentName}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700">{p.className || p.classId}</td>
                      <td className="py-3 px-4 text-slate-800">
                        <div className="font-medium">{p.title}</div>
                        {(p.billingMonth || p.semester || p.academicYear) && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {[p.billingMonth, p.semester, p.academicYear].filter(Boolean).join(' · ')}
                          </div>
                        )}
                        {p.rejectionReason && (
                          <div className="text-xs text-rose-600 mt-0.5">
                            Note: {p.rejectionReason}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#0f2422] tabular-nums whitespace-nowrap">
                        {Number(p.amount).toLocaleString()} {p.currency || 'ETB'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                        <div className="font-semibold text-slate-800">
                          {p.bankName || p.paymentMethod || '—'}
                        </div>
                        {p.bankAccountNumber && (
                          <div className="font-mono text-[11px] text-slate-500">
                            {p.bankAccountNumber}
                          </div>
                        )}
                        <div>
                          {p.paidDate ? formatEthiopianDate(p.paidDate, language) : '—'}
                        </div>
                        {p.referenceNo && (
                          <div className="font-mono text-slate-500">Ref: {p.referenceNo}</div>
                        )}
                        {isSafeImageDataUrl(p.receiptDataUrl) && (
                          <button
                            type="button"
                            onClick={() => setReceiptItem(p)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0d7c66] hover:underline mt-0.5 cursor-pointer"
                          >
                            <ImageIcon className="w-3 h-3" />
                            View Uploaded Slip
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-xs font-semibold whitespace-nowrap ${meta.colorClass}`}
                        >
                          {language === 'om' ? meta.labelOm : meta.label}
                        </span>
                        {p.verifiedByName && p.status === 'paid' && (
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            By {p.verifiedByName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right no-print">
                        <div className="inline-flex items-center gap-1.5">
                          {canPayRow && (
                            <button
                              type="button"
                              onClick={() => openRemoteForInvoice(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351] whitespace-nowrap shrink-0"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              Pay Now
                            </button>
                          )}
                          {canVerify && p.status === 'pending_verification' && (
                            <>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleVerifyApprove(p)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 whitespace-nowrap shrink-0"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectTarget(p);
                                  setRejectionReason('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 text-rose-700 text-xs font-semibold rounded-lg hover:bg-rose-100 whitespace-nowrap shrink-0"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setReceiptItem(p)}
                            className="p-1.5 text-slate-500 hover:text-[#0d7c66] hover:bg-[#e8f5f1] rounded-lg"
                            title="View Receipt"
                          >
                            <CreditCard className="w-4 h-4" />
                          </button>
                          {canVerify && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(p)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                                title="Edit"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(p.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                                title="Delete"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin / Finance Head Create or Edit Fee Record */}
      {modalOpen && canVerify && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0f2422] font-heading">
                {editing ? 'Update Fee Payment' : 'Record Fee Payment'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Student *</label>
                <select
                  required
                  disabled={Boolean(editing)}
                  value={form.studentId}
                  onChange={(e) => {
                    const st = students.find((s) => s.id === e.target.value);
                    setForm({
                      ...form,
                      studentId: e.target.value,
                      parentName: st?.parentName || form.parentName,
                    });
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white disabled:bg-slate-50"
                >
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} — ID: {st.rollNo} ({st.className || st.classId})
                    </option>
                  ))}
                </select>
                {selectedAdminStudent && (
                  <div className="text-[11px] text-slate-500 mt-1">
                    ID: <span className="font-mono">{selectedAdminStudent.rollNo}</span> · Grade:{' '}
                    {selectedAdminStudent.className || selectedAdminStudent.classId}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Parent / Guardian Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={form.parentName}
                    onChange={(e) => setForm({ ...form, parentName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Fee Description *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Month (Eth) *</label>
                  <select
                    value={form.billingMonth}
                    onChange={(e) => setForm({ ...form, billingMonth: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {ETHIOPIAN_MONTHS.map((m) => (
                      <option key={m.month} value={m.om}>
                        {m.om} ({m.am})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Semester *</label>
                  <select
                    value={form.semester}
                    onChange={(e) => setForm({ ...form, semester: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {SEMESTER_OPTIONS.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Year *</label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={form.academicYear}
                    onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Amount *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={1000000}
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">School Bank</label>
                  <select
                    value={form.bankAccountId}
                    onChange={(e) => {
                      const bank = bankAccounts.find((b) => b.id === e.target.value);
                      setForm({
                        ...form,
                        bankAccountId: e.target.value,
                        paymentMethod: bank
                          ? channelToPaymentMethod(bank.channelType)
                          : form.paymentMethod,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="">Manual / Cash</option>
                    {bankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bankName} ({b.accountNumber})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status *</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as PaymentStatus })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="paid">Verified Paid</option>
                    <option value="pending_verification">Pending Review</option>
                    <option value="partial">Partial</option>
                    <option value="unpaid">Unpaid</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Method</label>
                  <select
                    value={form.paymentMethod}
                    onChange={(e) =>
                      setForm({ ...form, paymentMethod: e.target.value as PaymentMethod })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Paid Date</label>
                  <input
                    type="date"
                    value={form.paidDate}
                    onChange={(e) => setForm({ ...form, paidDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Receipt / Ref No.
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.referenceNo}
                    onChange={(e) => setForm({ ...form, referenceNo: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Receipt Slip Photo (Optional)
                </label>
                {receiptError && <p className="text-xs text-rose-600 mb-1">{receiptError}</p>}
                {isSafeImageDataUrl(form.receiptDataUrl) ? (
                  <div className="relative rounded-xl overflow-hidden border border-[#dce4e0]">
                    <img
                      src={form.receiptDataUrl}
                      alt="Uploaded payment receipt"
                      className="w-full h-36 object-contain bg-slate-50"
                    />
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, receiptDataUrl: '' }))}
                      className="absolute top-2 right-2 px-2 py-1 bg-slate-900/75 text-white text-xs rounded-lg"
                    >
                      Remove Slip
                    </button>
                  </div>
                ) : (
                  <label className="inline-flex items-center gap-2 px-3 py-2 bg-[#f6f8f7] border border-dashed border-[#dce4e0] rounded-lg text-xs font-medium text-[#0f2422] cursor-pointer hover:bg-white">
                    <Upload className="w-4 h-4 text-[#0d7c66]" />
                    <span>{receiptBusy ? 'Processing receipt...' : 'Upload Receipt Image'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleReceiptUpload(e, 'admin')}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  maxLength={300}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-[#dce4e0] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0d7c66] rounded-lg hover:bg-[#0a6351]"
                >
                  {saving ? 'Saving...' : 'Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Remote Payment from Home Modal (Students & Parents) */}
      {remoteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-[#0f2422] font-heading">
                  {language === 'om'
                    ? 'Kaffaltii Manaa (Pay School Fees from Home)'
                    : 'Pay School Fee from Home'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {language === 'om'
                    ? 'Baankii Admin kaa’etti kaffalaatii, nagahee upload gochuun maqaa barataa, ID, kutaa, ji’a/simisteera/waggaa fi maqaa maatii guutaa.'
                    : 'Select an official school bank, upload your bank receipt image, and verify student & parent details.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRemoteModalOpen(false);
                  setPayingExisting(null);
                }}
                className="p-1 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {receiptError && (
              <div className="mb-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {receiptError}
              </div>
            )}

            <form onSubmit={handleRemoteSubmit} className="space-y-4">
              {/* Student & Parent Identity Block */}
              <div className="p-3.5 rounded-xl bg-[#f8fbf9] border border-[#dce4e0] space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Student (Name · ID · Grade) *
                  </label>
                  <select
                    required
                    disabled={Boolean(payingExisting)}
                    value={remoteForm.studentId}
                    onChange={(e) => {
                      const st = students.find((s) => s.id === e.target.value);
                      setRemoteForm({
                        ...remoteForm,
                        studentId: e.target.value,
                        parentName: st?.parentName || remoteForm.parentName,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white disabled:bg-slate-50"
                  >
                    {students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName} — ID: {st.rollNo} — {st.className || st.classId}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedRemoteStudent && (
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="p-2 rounded bg-white border border-slate-100">
                      <div className="text-[10px] text-slate-500 uppercase">Student ID</div>
                      <div className="font-mono font-bold text-[#0b3936]">
                        {selectedRemoteStudent.rollNo}
                      </div>
                    </div>
                    <div className="p-2 rounded bg-white border border-slate-100">
                      <div className="text-[10px] text-slate-500 uppercase">Grade / Class</div>
                      <div className="font-semibold text-[#0f2422]">
                        {selectedRemoteStudent.className || selectedRemoteStudent.classId}
                      </div>
                    </div>
                    <div className="p-2 rounded bg-white border border-slate-100">
                      <div className="text-[10px] text-slate-500 uppercase">Student Name</div>
                      <div className="font-semibold text-[#0f2422] truncate">
                        {selectedRemoteStudent.fullName}
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Parent / Guardian Name (Maqaa Maatii) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    placeholder="Full name of parent or guardian"
                    value={remoteForm.parentName}
                    onChange={(e) => setRemoteForm({ ...remoteForm, parentName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  />
                </div>
              </div>

              {/* Billing Period: Month, Semester, Year */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Month (Ji’a Kaffaltii) *
                  </label>
                  <select
                    value={remoteForm.billingMonth}
                    onChange={(e) =>
                      setRemoteForm({ ...remoteForm, billingMonth: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {ETHIOPIAN_MONTHS.map((m) => (
                      <option key={m.month} value={m.om}>
                        {m.om} ({m.am})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Semester (Simisteera) *
                  </label>
                  <select
                    value={remoteForm.semester}
                    onChange={(e) => setRemoteForm({ ...remoteForm, semester: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {SEMESTER_OPTIONS.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Academic Year (Waggaa) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={remoteForm.academicYear}
                    onChange={(e) =>
                      setRemoteForm({ ...remoteForm, academicYear: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Fee Description *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(payingExisting)}
                    maxLength={120}
                    value={remoteForm.title}
                    onChange={(e) => setRemoteForm({ ...remoteForm, title: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount (ETB) *
                  </label>
                  <input
                    type="number"
                    required
                    disabled={Boolean(payingExisting)}
                    min={1}
                    max={1000000}
                    value={remoteForm.amount}
                    onChange={(e) => setRemoteForm({ ...remoteForm, amount: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg tabular-nums disabled:bg-slate-50"
                  />
                </div>
              </div>

              {/* Admin-Configured School Bank Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    School Bank Account Used *
                  </label>
                  {activeBanks.length > 0 ? (
                    <select
                      required
                      value={remoteForm.bankAccountId}
                      onChange={(e) => {
                        const bank = activeBanks.find((b) => b.id === e.target.value);
                        setRemoteForm({
                          ...remoteForm,
                          bankAccountId: e.target.value,
                          paymentMethod: bank
                            ? channelToPaymentMethod(bank.channelType)
                            : remoteForm.paymentMethod,
                        });
                      }}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                    >
                      <option value="">Select Admin School Bank</option>
                      {activeBanks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.bankName} — {b.accountNumber}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={remoteForm.paymentMethod}
                      onChange={(e) =>
                        setRemoteForm({
                          ...remoteForm,
                          paymentMethod: e.target.value as PaymentMethod,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                    >
                      {REMOTE_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Date ({formatEthiopianDate(remoteForm.paidDate, language)}) *
                  </label>
                  <input
                    type="date"
                    required
                    value={remoteForm.paidDate}
                    onChange={(e) => setRemoteForm({ ...remoteForm, paidDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Transaction Reference / Receipt No. *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  placeholder="e.g. TB-9482104 or FT26105..."
                  value={remoteForm.referenceNo}
                  onChange={(e) => setRemoteForm({ ...remoteForm, referenceNo: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg font-mono"
                />
              </div>

              {/* Upload Bank Receipt / Screenshot */}
              <div className="p-3.5 rounded-xl bg-[#f6f8f7] border border-[#dce4e0] space-y-2">
                <label className="block text-xs font-semibold text-[#0b3936]">
                  Upload Payment Receipt Image (Suuraa Nagahee Upload Godhi) *
                </label>
                {isSafeImageDataUrl(remoteForm.receiptDataUrl) ? (
                  <div className="relative rounded-xl overflow-hidden border border-[#dce4e0] bg-white">
                    <img
                      src={remoteForm.receiptDataUrl}
                      alt="Bank transfer slip"
                      className="w-full h-44 object-contain"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setRemoteForm((prev) => ({ ...prev, receiptDataUrl: '' }))
                      }
                      className="absolute top-2 right-2 px-2.5 py-1 bg-slate-900/75 text-white text-xs rounded-lg"
                    >
                      Change Image
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 px-4 py-3 bg-white border border-dashed border-[#0d7c66]/50 rounded-lg text-xs font-semibold text-[#0b5546] cursor-pointer hover:bg-[#e8f5f1]">
                    <Camera className="w-4 h-4 text-[#0d7c66]" />
                    <span>
                      {receiptBusy
                        ? 'Compressing receipt photo...'
                        : 'Upload Bank Slip / Mobile Transfer Screenshot'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleReceiptUpload(e, 'remote')}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Additional Payer Notes
                </label>
                <input
                  type="text"
                  maxLength={300}
                  placeholder="Sender phone number or extra details"
                  value={remoteForm.notes}
                  onChange={(e) => setRemoteForm({ ...remoteForm, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setRemoteModalOpen(false);
                    setPayingExisting(null);
                  }}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-[#dce4e0] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || receiptBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0d7c66] rounded-lg hover:bg-[#0a6351]"
                >
                  <Send className="w-4 h-4" />
                  {saving ? 'Submitting...' : 'Submit Payment & Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Payment Reason Modal (Admin & Finance Head) */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#0f2422] font-heading">
                Return Payment for Correction
              </h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-1 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 mb-3">
              {rejectTarget.studentName} · {rejectTarget.title} (
              {Number(rejectTarget.amount).toLocaleString()} {rejectTarget.currency || 'ETB'})
            </p>
            <form onSubmit={handleRejectSubmit} className="space-y-4">
              <textarea
                rows={3}
                required
                maxLength={300}
                placeholder="Explain why the reference could not be matched so the family can resubmit..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-[#dce4e0] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700"
                >
                  {saving ? 'Saving...' : 'Reject Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Official Fee Receipt Modal (A4 / A5) */}
      {receiptItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border-2 border-[#0b3936] rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-7 shadow-xl print-reset">
            {/* Official Header with Cropped Logo */}
            <div className="flex items-start justify-between gap-3 border-b-2 border-[#0d7c66] pb-4 mb-4">
              <div className="flex items-center gap-3">
                <img
                  src={LOGO_ASSET_PATH}
                  alt={settings?.schoolName || 'Gefersa Academy'}
                  className="h-12 w-auto object-contain shrink-0"
                />
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#0d7c66]">
                    {settings?.schoolName || 'Gefersa Academy'}
                  </div>
                  <h4 className="text-base sm:text-lg font-extrabold text-[#0b3936] font-heading">
                    {language === 'om' ? 'NAGAHEE KAFFALTII' : 'OFFICIAL FEE RECEIPT'}
                  </h4>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                    Receipt #: GA-RCP-{receiptItem.id.slice(-6).toUpperCase()}
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setReceiptItem(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 no-print"
                >
                  <X className="w-5 h-5" />
                </button>
                <span
                  className={`px-2.5 py-0.5 text-[11px] font-bold uppercase rounded-md border ${
                    receiptItem.status === 'paid'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : receiptItem.status === 'pending_verification'
                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                        : 'bg-rose-50 border-rose-300 text-rose-800'
                  }`}
                >
                  {language === 'om'
                    ? (PAYMENT_STATUS_META[receiptItem.status] || PAYMENT_STATUS_META.unpaid).labelOm
                    : (PAYMENT_STATUS_META[receiptItem.status] || PAYMENT_STATUS_META.unpaid).label}
                </span>
              </div>
            </div>

            {/* Receipt Details Table */}
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                <span className="text-slate-500">
                  {language === 'om' ? 'Maqaa Barataa' : 'Student Name'}
                </span>
                <span className="font-bold text-[#0f2422] text-right">{receiptItem.studentName}</span>
              </div>
              <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                <span className="text-slate-500">
                  {language === 'om' ? 'ID / Lakkoofsa Galmee' : 'Student ID / Roll No.'}
                </span>
                <span className="font-mono font-semibold text-slate-800">
                  {receiptItem.rollNo || '—'}
                </span>
              </div>
              <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                <span className="text-slate-500">
                  {language === 'om' ? 'Kutaa' : 'Grade / Class'}
                </span>
                <span className="font-medium text-slate-800">{receiptItem.className}</span>
              </div>
              <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                <span className="text-slate-500">
                  {language === 'om' ? 'Maqaa Maatii' : 'Parent / Guardian'}
                </span>
                <span className="font-medium text-slate-800">{receiptItem.parentName || '—'}</span>
              </div>
              <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                <span className="text-slate-500">
                  {language === 'om' ? 'Gosa Kaffaltii' : 'Fee Description'}
                </span>
                <span className="font-semibold text-[#0b3936] text-right">{receiptItem.title}</span>
              </div>
              <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                <span className="text-slate-500">
                  {language === 'om' ? 'Ji’a · Semisteera · Bara' : 'Month · Semester · Year'}
                </span>
                <span className="text-slate-800 text-right">
                  {[receiptItem.billingMonth, receiptItem.semester, receiptItem.academicYear]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </span>
              </div>
              <div className="flex justify-between items-center gap-3 p-3 rounded-lg bg-[#e8f5f1] border border-[#b9ddd2]">
                <span className="font-bold text-[#0b3936]">
                  {language === 'om' ? 'Hanga Kaffalame' : 'Total Amount'}
                </span>
                <span className="text-lg font-extrabold text-[#0b3936] tabular-nums">
                  {Number(receiptItem.amount).toLocaleString()} {receiptItem.currency || 'ETB'}
                </span>
              </div>
              <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                <span className="text-slate-500">
                  {language === 'om' ? 'Baankii & Herrega' : 'Bank & Account'}
                </span>
                <span className="text-slate-800 text-right">
                  {receiptItem.bankName || receiptItem.paymentMethod || '—'}
                  {receiptItem.bankAccountNumber ? ` (${receiptItem.bankAccountNumber})` : ''}
                </span>
              </div>
              <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                <span className="text-slate-500">
                  {language === 'om' ? 'Guyyaa Kaffaltii' : 'Payment Date'}
                </span>
                <span className="tabular-nums text-right">
                  {receiptItem.paidDate
                    ? `${formatEthiopianDate(receiptItem.paidDate, language)} (${receiptItem.paidDate})`
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                <span className="text-slate-500">
                  {language === 'om' ? 'Lakkoofsa Reference' : 'Reference No.'}
                </span>
                <span className="font-mono text-xs">{receiptItem.referenceNo || '—'}</span>
              </div>
              {receiptItem.verifiedByName && (
                <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                  <span className="text-slate-500">
                    {language === 'om' ? 'Kan Mirkaneesse' : 'Verified By'}
                  </span>
                  <span className="text-emerald-700 font-semibold">{receiptItem.verifiedByName}</span>
                </div>
              )}
              {isSafeImageDataUrl(receiptItem.receiptDataUrl) && (
                <div className="pt-3 border-t border-slate-100">
                  <div className="text-xs font-semibold text-slate-600 mb-1.5">
                    {language === 'om'
                      ? 'Suuraa Nagahee Baankii'
                      : 'Attached Bank Transfer Slip / Nagahee'}
                  </div>
                  <img
                    src={receiptItem.receiptDataUrl}
                    alt="Attached receipt slip"
                    className="w-full max-h-52 object-contain rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
              )}
              {receiptItem.notes && (
                <div className="pt-2 border-t border-slate-100 text-xs text-slate-600">
                  {receiptItem.notes}
                </div>
              )}
            </div>

            {/* Signature & Official Stamp Footer */}
            <div className="grid grid-cols-2 gap-4 pt-6 mt-5 border-t border-[#dce4e0] text-xs text-center">
              <div>
                <div className="border-b border-slate-400 h-10 mb-1" />
                <div className="font-semibold text-[#0b3936]">
                  {receiptItem.verifiedByName || (language === 'om' ? 'Herrega Qabaa' : 'Cashier / Finance')}
                </div>
                <div className="text-[10px] text-slate-500">
                  {language === 'om' ? 'Mallattoo' : 'Authorized Signature'}
                </div>
              </div>
              <div className="border border-dashed border-[#0d7c66]/60 rounded-lg h-14 flex flex-col items-center justify-center text-[10px] text-[#0d7c66] font-semibold">
                <span>{language === 'om' ? 'CHAAPPAA MANA BARUMSAA' : 'SCHOOL STAMP'}</span>
                <span className="text-[9px] text-slate-400">{settings?.schoolName || 'Gefersa Academy'}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-sm font-semibold rounded-lg hover:bg-[#0a6351]"
              >
                <Printer className="w-4 h-4" />
                {language === 'om' ? 'Printii Godhi' : 'Print Receipt'}
              </button>
              <button
                type="button"
                onClick={() => setReceiptItem(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-[#dce4e0] rounded-lg"
              >
                {language === 'om' ? 'Cufi' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. GRADE-BY-GRADE LEARNING MATERIALS LIBRARY & READER (wpsp-documents.php)
// ============================================================================
const DOC_CATEGORIES: DocumentCategory[] = [
  'Reading Lesson',
  'Syllabus',
  'Assignment',
  'Study Guide',
  'Policy',
  'Form',
];

const MAX_UPLOAD_BYTES = 300 * 1024; // 300 KB raw file => <= 450k base64 chars in Firestore rules

export function DocumentsModule({
  globalSearch,
  onNavigate,
}: {
  globalSearch: string;
  onNavigate?: (section: NavSection) => void;
}) {
  const { user, userProfile, effectiveRole, language } = useAuth();
  const { documents, classes } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';

  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | DocumentCategory>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SchoolDocument | null>(null);
  const [readingDoc, setReadingDoc] = useState<SchoolDocument | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    category: 'Reading Lesson' as DocumentCategory,
    classId: '',
    subjectName: '',
    description: '',
    contentBody: '',
    resourceUrl: '',
    fileName: '',
    fileMime: '',
    fileDataUrl: '',
  });

  const filteredDocs = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return documents.filter((d) => {
      if (
        ['[LIB] ', '[INV] ', '[EXS] ', '[BEH] ', '[HMK] ', '[MLK] ', '[AUD] ', '[PTM] '].some((p) =>
          d.title.startsWith(p)
        )
      ) {
        return false;
      }
      if (gradeFilter !== 'all') {
        if (gradeFilter === 'general') {
          if (d.classId) return false;
        } else if (d.classId !== gradeFilter) {
          return false;
        }
      }
      if (categoryFilter !== 'all' && d.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        (d.description || '').toLowerCase().includes(q) ||
        (d.subjectName || '').toLowerCase().includes(q) ||
        (d.contentBody || '').toLowerCase().includes(q) ||
        (d.className || '').toLowerCase().includes(q)
      );
    });
  }, [documents, gradeFilter, categoryFilter, globalSearch]);

  const openAdd = () => {
    setEditing(null);
    setFileError(null);
    setForm({
      title: '',
      category: 'Reading Lesson',
      classId: gradeFilter !== 'all' && gradeFilter !== 'general' ? gradeFilter : classes[0]?.id || '',
      subjectName: '',
      description: '',
      contentBody: '',
      resourceUrl: '',
      fileName: '',
      fileMime: '',
      fileDataUrl: '',
    });
    setModalOpen(true);
  };

  const openEdit = (d: SchoolDocument) => {
    setEditing(d);
    setFileError(null);
    setForm({
      title: d.title,
      category: d.category,
      classId: d.classId || '',
      subjectName: d.subjectName || '',
      description: d.description || '',
      contentBody: d.contentBody || '',
      resourceUrl: d.resourceUrl || '',
      fileName: d.fileName || '',
      fileMime: d.fileMime || '',
      fileDataUrl: d.fileDataUrl || '',
    });
    setModalOpen(true);
  };

  const handleMaterialFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setFileError(
        `File is too large (${Math.round(file.size / 1024)} KB). Please attach a file under 300 KB or paste lesson text directly below.`
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl.length > 445000) {
        setFileError('Encoded file exceeds 445 KB limit. Please choose a smaller PDF or image.');
        return;
      }
      setForm((prev) => ({
        ...prev,
        fileName: file.name.slice(0, 140),
        fileMime: (file.type || 'application/octet-stream').slice(0, 100),
        fileDataUrl: dataUrl,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cls = classes.find((c) => c.id === form.classId);
    const payload = {
      title: form.title.trim().slice(0, VALIDATION_LIMITS.docTitleMax),
      category: form.category,
      classId: form.classId,
      className: cls?.name || 'All Grades (KG-1 – Grade 8)',
      subjectName: form.subjectName.trim().slice(0, 100),
      description: form.description.trim().slice(0, VALIDATION_LIMITS.docDescMax),
      contentBody: form.contentBody.trim().slice(0, 15000),
      resourceUrl: form.resourceUrl.trim().slice(0, 500),
      fileName: form.fileName.trim().slice(0, 140),
      fileMime: form.fileMime.trim().slice(0, 100),
      fileDataUrl: form.fileDataUrl.slice(0, 450000),
      authorName: (userProfile?.displayName || 'Gefersa Faculty').slice(0, 120),
    };
    setSaving(true);
    try {
      if (editing) {
        await updateDoc(doc(db, 'documents', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'documents', generateDocId('doc')), {
          ...payload,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(
        err,
        editing ? OperationType.UPDATE : OperationType.CREATE,
        editing ? `documents/${editing.id}` : 'documents'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'documents', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `documents/${id}`);
    }
  };

  return (
    <div className="space-y-5">
      {/* Grade-by-Grade Navigation Strip (KG-1 to Grade 8) */}
      <div className="bg-white border border-[#e2e8e5] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0f2422] font-heading">
              Grade-by-Grade Reading &amp; Learning Materials (KG-1 – Grade 8)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Select a grade below to read posted lessons, study guides, and uploaded worksheets.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('school_forms')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#dce4e0] bg-[#f4f9f6] text-[#0b3936] text-xs font-semibold rounded-lg hover:bg-[#e8f5f1] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ClipboardList className="w-4 h-4 text-[#0d7c66]" />
                {language === 'om' ? 'Unkaalee Mana Barumsaa (A4)' : 'Interactive School Forms (A4)'}
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-sm font-semibold rounded-lg hover:bg-[#0a6351] whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4" />
                Upload Material / Lesson
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => setGradeFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              gradeFilter === 'all'
                ? 'bg-[#0b3936] text-white'
                : 'bg-[#f6f8f7] text-slate-700 hover:bg-[#e8f5f1] hover:text-[#0b5546]'
            }`}
          >
            All Grades ({documents.length})
          </button>
          {classes.map((c) => {
            const count = documents.filter((d) => d.classId === c.id).length;
            const shortLabel = c.code || c.name.split('—')[0].trim();
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setGradeFilter(c.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  gradeFilter === c.id
                    ? 'bg-[#0d7c66] text-white'
                    : 'bg-[#f6f8f7] text-slate-700 hover:bg-[#e8f5f1] hover:text-[#0b5546]'
                }`}
              >
                {shortLabel} ({count})
              </button>
            );
          })}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | DocumentCategory)}
            className="ml-auto px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
          >
            <option value="all">All Material Types</option>
            {DOC_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredDocs.length === 0 ? (
          <div className="col-span-full bg-white border border-[#e2e8e5] rounded-xl p-10 text-center text-sm text-slate-500">
            No learning materials uploaded for this grade filter yet.
          </div>
        ) : (
          filteredDocs.map((d) => (
            <div
              key={d.id}
              className="bg-white border border-[#e2e8e5] rounded-xl p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0d7c66]">
                    <FileText className="w-3.5 h-3.5" />
                    {d.category}
                  </span>
                  <span className="font-medium text-slate-600 truncate">
                    {d.className || 'All Grades'}
                  </span>
                </div>
                <h4 className="text-base font-bold text-[#0f2422] font-heading">{d.title}</h4>
                {d.subjectName && (
                  <div className="text-xs font-medium text-[#0b5546] mt-0.5">{d.subjectName}</div>
                )}
                <p className="text-sm text-slate-600 mt-2 leading-relaxed line-clamp-3">
                  {d.description ||
                    (d.contentBody
                      ? d.contentBody.slice(0, 140)
                      : 'Open to read or download this learning material.')}
                </p>
                {d.fileName && (
                  <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-slate-500 bg-[#f6f8f7] px-2.5 py-1 rounded-md">
                    <Paperclip className="w-3.5 h-3.5 text-[#0d7c66]" />
                    <span className="truncate max-w-[200px]">{d.fileName}</span>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <div className="text-xs text-slate-400 truncate">{d.authorName || 'Faculty'}</div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setReadingDoc(d)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0b5546] bg-[#e8f5f1] rounded-lg hover:bg-[#d5ece5] whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Read
                  </button>
                  {isSafeDataUrl(d.fileDataUrl) && (
                    <a
                      href={d.fileDataUrl}
                      download={d.fileName || 'learning-material'}
                      className="p-1.5 text-[#0d7c66] hover:bg-[#e8f5f1] rounded-lg"
                      title={`Download ${d.fileName || 'file'}`}
                    >
                      <Download className="w-4 h-4" />
                    </a>
                  )}
                  {d.resourceUrl && isSafeHttpUrl(d.resourceUrl) && (
                    <a
                      href={d.resourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 text-[#0d7c66] hover:bg-[#e8f5f1] rounded-lg"
                      title="Open external link"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEdit(d)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                        title="Edit material"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(d.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                        title="Delete material"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* In-App Lesson & Material Reader Modal */}
      {readingDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-[#e2e8e5] flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-[#0d7c66]">
                  {readingDoc.category} · {readingDoc.className || 'All Grades'}
                  {readingDoc.subjectName ? ` · ${readingDoc.subjectName}` : ''}
                </div>
                <h3 className="text-lg font-bold text-[#0f2422] font-heading mt-1">
                  {readingDoc.title}
                </h3>
                <div className="text-xs text-slate-500 mt-0.5">
                  Prepared by {readingDoc.authorName || 'Gefersa Faculty'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReadingDoc(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {readingDoc.description && (
                <div className="p-3.5 rounded-xl bg-[#f6f8f7] border border-[#e2e8e5] text-sm text-slate-700 leading-relaxed">
                  {readingDoc.description}
                </div>
              )}

              {readingDoc.contentBody ? (
                <article className="text-sm sm:text-[15px] text-[#0f2422] leading-7 whitespace-pre-line font-sans">
                  {readingDoc.contentBody}
                </article>
              ) : (
                <p className="text-sm text-slate-500 italic">
                  No inline lesson text provided. Use the download or external link below to study
                  this resource.
                </p>
              )}

              {isSafeDataUrl(readingDoc.fileDataUrl) && readingDoc.fileMime?.startsWith('image/') && (
                <div className="border border-[#e2e8e5] rounded-xl overflow-hidden bg-[#f6f8f7] p-2">
                  <img
                    src={readingDoc.fileDataUrl}
                    alt={readingDoc.fileName || readingDoc.title}
                    className="max-h-80 w-full object-contain rounded-lg"
                  />
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#e2e8e5] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {isSafeDataUrl(readingDoc.fileDataUrl) && (
                  <a
                    href={readingDoc.fileDataUrl}
                    download={readingDoc.fileName || 'learning-material'}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351]"
                  >
                    <Download className="w-4 h-4" />
                    Download {readingDoc.fileName || 'Attachment'}
                  </a>
                )}
                {readingDoc.resourceUrl && isSafeHttpUrl(readingDoc.resourceUrl) && (
                  <a
                    href={readingDoc.resourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#dce4e0] text-[#0b5546] text-xs font-semibold rounded-lg hover:bg-[#e8f5f1]"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Open External Resource
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={() => setReadingDoc(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-[#dce4e0] rounded-lg hover:bg-slate-50"
              >
                Close Reader
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Teacher / Admin Upload or Edit Learning Material Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0f2422] font-heading">
                {editing ? 'Update Learning Material' : 'Upload Grade Learning Material'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Material Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  placeholder="e.g. Afaan Oromoo Kutaa 3: Dubbisa fi Hiika"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as DocumentCategory })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {DOC_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Grade Level (KG-1 – 8)
                  </label>
                  <select
                    value={form.classId}
                    onChange={(e) => setForm({ ...form, classId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="">All Grades (KG-1 – 8)</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subject Name
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    placeholder="e.g. Mathematics"
                    value={form.subjectName}
                    onChange={(e) => setForm({ ...form, subjectName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Short Summary
                </label>
                <input
                  type="text"
                  maxLength={600}
                  placeholder="Brief overview for students and parents..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Reading Lesson / Study Notes (Students read this directly in-app)
                </label>
                <textarea
                  rows={6}
                  maxLength={15000}
                  placeholder="Type or paste the full lesson notes, reading passage, and homework exercises..."
                  value={form.contentBody}
                  onChange={(e) => setForm({ ...form, contentBody: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg leading-relaxed"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-[#f6f8f7] border border-[#e2e8e5] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-700">
                    Attach Worksheet / PDF / Image (max 300 KB)
                  </label>
                  {form.fileName && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, fileName: '', fileMime: '', fileDataUrl: '' })
                      }
                      className="text-xs font-semibold text-rose-600 hover:underline"
                    >
                      Remove File
                    </button>
                  )}
                </div>
                <label className="flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-dashed border-[#c7d3ce] rounded-lg text-xs font-medium text-slate-700 cursor-pointer hover:bg-[#e8f5f1]">
                  <Upload className="w-4 h-4 text-[#0d7c66]" />
                  <span>{form.fileName ? `Attached: ${form.fileName}` : 'Choose File to Upload'}</span>
                  <input
                    type="file"
                    accept=".pdf,.txt,.doc,.docx,.png,.jpg,.jpeg,.webp"
                    onChange={handleMaterialFileChange}
                    className="hidden"
                  />
                </label>
                {fileError && <div className="text-xs text-rose-600">{fileError}</div>}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  External Link (Optional https:// URL)
                </label>
                <input
                  type="url"
                  maxLength={500}
                  placeholder="https://..."
                  value={form.resourceUrl}
                  onChange={(e) => setForm({ ...form, resourceUrl: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-[#dce4e0] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0d7c66] rounded-lg hover:bg-[#0a6351]"
                >
                  {saving ? 'Saving...' : 'Save Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. COMMUNITY POSTS & REPORTED MODERATION (wpsp-posts.php + wpsp-reportedposts.php)
// ============================================================================
const POST_CATEGORIES: PostCategory[] = ['General', 'Academic', 'Club', 'Achievement'];

export function CommunityPostsModule({ globalSearch }: { globalSearch: string }) {
  const { user, userProfile, effectiveRole } = useAuth();
  const { posts } = useSchoolData();
  const isStaff = effectiveRole === 'admin' || effectiveRole === 'teacher';
  const isAdminRole = effectiveRole === 'admin';

  const [viewTab, setViewTab] = useState<'feed' | 'photos' | 'reported'>('feed');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PostCategory>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<CommunityPost | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [lightboxPost, setLightboxPost] = useState<CommunityPost | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    category: 'General' as PostCategory,
    content: '',
    imageDataUrl: '',
  });

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    setPhotoBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 960, 320000);
      setForm((prev) => ({ ...prev, imageDataUrl: dataUrl }));
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to upload photo.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const photoCount = useMemo(
    () => posts.filter((p) => isSafeImageDataUrl(p.imageDataUrl)).length,
    [posts]
  );
  const reportedCount = useMemo(() => posts.filter((p) => p.reported).length, [posts]);

  const filteredPosts = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return posts.filter((p) => {
      if (viewTab === 'reported' && !p.reported) return false;
      if (viewTab === 'photos' && !isSafeImageDataUrl(p.imageDataUrl)) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q)
      );
    });
  }, [posts, viewTab, categoryFilter, globalSearch]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await setDoc(doc(db, 'posts', generateDocId('pst')), {
        title: form.title.trim().slice(0, VALIDATION_LIMITS.postTitleMax),
        content: form.content.trim().slice(0, VALIDATION_LIMITS.postContentMax),
        category: form.category,
        authorUid: user.uid,
        authorName: (userProfile?.displayName || 'School Member').slice(0, 120),
        authorRole: effectiveRole,
        imageDataUrl: form.imageDataUrl || '',
        reported: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setModalOpen(false);
      setPhotoError(null);
      setForm({ title: '', category: 'General', content: '', imageDataUrl: '' });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posts');
    } finally {
      setSaving(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !reportTarget) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'posts', reportTarget.id), {
        reported: true,
        reportReason: reportReason.trim().slice(0, 300) || 'Flagged for review',
        reportedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      setReportTarget(null);
      setReportReason('');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posts/${reportTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDismissReport = async (postId: string) => {
    try {
      await updateDoc(doc(db, 'posts', postId), {
        reported: false,
        reportReason: '',
        reportedBy: '',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
    }
  };

  const handleDelete = async (postId: string) => {
    try {
      await deleteDoc(doc(db, 'posts', postId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#e2e8e5] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewTab('feed')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              viewTab === 'feed'
                ? 'bg-[#0b3936] text-white'
                : 'bg-[#f6f8f7] text-slate-700 hover:bg-slate-200'
            }`}
          >
            Campus Feed ({posts.length})
          </button>
          <button
            type="button"
            onClick={() => setViewTab('photos')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              viewTab === 'photos'
                ? 'bg-[#0d7c66] text-white'
                : 'bg-[#e8f5f1] text-[#0b5546] hover:bg-[#d5ece5]'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            Campus Photos ({photoCount})
          </button>
          {isStaff && (
            <button
              type="button"
              onClick={() => setViewTab('reported')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                viewTab === 'reported'
                  ? 'bg-rose-600 text-white'
                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Reported ({reportedCount})
            </button>
          )}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | PostCategory)}
            className="px-3 py-2 text-xs border border-[#dce4e0] rounded-lg bg-white"
          >
            <option value="all">All Topics</option>
            {POST_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {isAdminRole && (
            <button
              type="button"
              onClick={() => {
                setPhotoError(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0b3936] text-white text-xs font-semibold rounded-lg hover:bg-[#0d4d49] whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              Post Campus Photo
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPhotoError(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-sm font-semibold rounded-lg hover:bg-[#0a6351] whitespace-nowrap"
          >
            <MessageSquarePlus className="w-4 h-4" />
            New Post
          </button>
        </div>
      </div>

      <div className={viewTab === 'photos' ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4' : 'space-y-4'}>
        {filteredPosts.length === 0 ? (
          <div className="col-span-full bg-white border border-[#e2e8e5] rounded-xl p-10 text-center text-sm text-slate-500">
            {viewTab === 'reported'
              ? 'No reported posts awaiting moderation.'
              : viewTab === 'photos'
                ? 'No campus photos posted yet.'
                : 'No community posts published yet.'}
          </div>
        ) : (
          filteredPosts.map((post) => {
            const canDelete = isStaff || post.authorUid === user?.uid;
            const hasPhoto = isSafeImageDataUrl(post.imageDataUrl);
            return (
              <div key={post.id} className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden">
                {hasPhoto && (
                  <button
                    type="button"
                    onClick={() => setLightboxPost(post)}
                    className="block w-full text-left bg-slate-100 border-b border-[#e2e8e5] group"
                  >
                    <img
                      src={post.imageDataUrl}
                      alt={post.title}
                      className={`w-full object-cover group-hover:opacity-95 transition-opacity ${
                        viewTab === 'photos' ? 'h-52' : 'max-h-80'
                      }`}
                    />
                  </button>
                )}
                <div className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs text-slate-500 mb-1 flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#0d7c66]">{post.category}</span>
                        <span>·</span>
                        <span className="font-medium text-slate-700">{post.authorName}</span>
                        {post.authorRole && (
                          <span className="capitalize text-slate-400">({post.authorRole})</span>
                        )}
                        {post.reported && (
                          <span className="text-rose-600 font-semibold">· Flagged for Review</span>
                        )}
                      </div>
                      <h4 className="text-base font-bold text-[#0f2422] font-heading">{post.title}</h4>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!post.reported && (
                        <button
                          type="button"
                          onClick={() => {
                            setReportTarget(post);
                            setReportReason('');
                          }}
                          className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg"
                          title="Report post"
                        >
                          <Flag className="w-4 h-4" />
                        </button>
                      )}
                      {isStaff && post.reported && (
                        <button
                          type="button"
                          onClick={() => handleDismissReport(post.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-lg hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(post.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                          title="Delete post"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm text-slate-700 mt-2.5 leading-relaxed whitespace-pre-line">
                    {post.content}
                  </p>

                  {isStaff && post.reported && post.reportReason && (
                    <div className="mt-3 p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                      Report reason: {post.reportReason}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-lg w-full p-6 my-8 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0b3936] font-heading">
                Create Campus Post / Photo
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePost} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Topic *</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value as PostCategory })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                >
                  {POST_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Message *</label>
                <textarea
                  rows={4}
                  required
                  maxLength={1500}
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Attach Campus Photo (Suuraa Maxxansi — Optional)
                </label>
                {photoError && (
                  <p className="text-xs text-rose-600 mb-1.5">{photoError}</p>
                )}
                {isSafeImageDataUrl(form.imageDataUrl) ? (
                  <div className="relative rounded-xl overflow-hidden border border-[#dce4e0]">
                    <img
                      src={form.imageDataUrl}
                      alt="Post photo preview"
                      className="w-full h-44 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, imageDataUrl: '' }))}
                      className="absolute top-2 right-2 px-2.5 py-1 bg-slate-900/75 text-white text-xs rounded-lg"
                    >
                      Remove Photo
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 px-4 py-3 bg-[#f6f8f7] border border-dashed border-[#dce4e0] rounded-xl text-xs font-medium text-[#0f2422] cursor-pointer hover:bg-white">
                    <Camera className="w-4 h-4 text-[#0d7c66]" />
                    <span>{photoBusy ? 'Compressing photo...' : 'Choose Photo (JPG / PNG / WebP)'}</span>
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-[#dce4e0] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || photoBusy}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0d7c66] rounded-lg hover:bg-[#0a6351] disabled:opacity-60"
                >
                  {saving ? 'Publishing...' : 'Publish Post'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {lightboxPost && isSafeImageDataUrl(lightboxPost.imageDataUrl) && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          onClick={() => setLightboxPost(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxPost.imageDataUrl}
              alt={lightboxPost.title}
              className="w-full max-h-[70vh] object-contain bg-slate-900"
            />
            <div className="p-4 flex items-start justify-between gap-4">
              <div>
                <h4 className="font-bold text-[#0f2422] font-heading">{lightboxPost.title}</h4>
                <p className="text-xs text-slate-600 mt-1">{lightboxPost.content}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPost(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900 font-heading">
                Report Post for Review
              </h3>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="p-1 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">Post: {reportTarget.title}</p>
            <form onSubmit={handleReportSubmit} className="space-y-4">
              <textarea
                rows={3}
                required
                maxLength={300}
                placeholder="Describe why this post should be reviewed by school administrators..."
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700"
                >
                  {saving ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. CSV BULK IMPORT & IMPORT HISTORY MODULE (wpsp-importhistory.php)
// ============================================================================
function parseCsvLines(raw: string): string[][] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const cols: string[] = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          cols.push(current.trim());
          current = '';
        } else {
          current += ch;
        }
      }
      cols.push(current.trim());
      return cols;
    });
}

export function ImportHistoryModule() {
  const { user, userProfile, effectiveRole } = useAuth();
  const { classes, importHistory } = useSchoolData();
  const isAdmin = effectiveRole === 'admin';

  const [importType, setImportType] = useState<'Student' | 'Teacher'>('Student');
  const [defaultClassId, setDefaultClassId] = useState(classes[0]?.id || '');
  const [parsedRows, setParsedRows] = useState<string[][]>([]);
  const [importing, setImporting] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const downloadTemplate = () => {
    const csv =
      importType === 'Student'
        ? 'RollNo,FirstName,LastName,Gender,Email,Phone,ParentName,ParentPhone\nGA-905,Chala,Bekele,Male,chala@student.gefersa.edu.et,+251911001122,Bekele Tulu,+251911223344\n'
        : 'FirstName,LastName,Email,Phone,Gender,Qualification,Position\nBirhanu,Desta,birhanu@gefersaacademy.edu.et,+251911554433,Male,B.Ed Biology,Biology Teacher\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gefersa_${importType.toLowerCase()}_template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const rows = parseCsvLines(text);
      if (rows.length < 2) {
        setErrorMsg('CSV must include a header row and at least 1 data row.');
        setParsedRows([]);
        return;
      }
      setParsedRows(rows.slice(1, 51));
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = async () => {
    if (!user || parsedRows.length === 0) return;
    setErrorMsg(null);
    setStatusMsg(null);

    if (importType === 'Student' && !defaultClassId) {
      setErrorMsg('Please select a target class for imported students.');
      return;
    }

    const targetClass = classes.find((c) => c.id === defaultClassId);
    const collectionName = importType === 'Student' ? 'students' : 'teachers';
    const batch = writeBatch(db);
    const createdIds: string[] = [];

    try {
      if (importType === 'Student') {
        await ensurePrimaryClassInFirestore(defaultClassId);
      }
      for (const row of parsedRows) {
        if (importType === 'Student') {
          const [rollNo, firstName, lastName, genderRaw, email, phone, parentName, parentPhone] =
            row;
          if (!rollNo || !firstName || !lastName) continue;
          const id = generateDocId('stu');
          createdIds.push(id);
          const gender =
            genderRaw === 'Female' || genderRaw === 'Other' ? genderRaw : 'Male';
          batch.set(doc(db, 'students', id), {
            rollNo: rollNo.slice(0, 40),
            firstName: firstName.slice(0, 60),
            lastName: lastName.slice(0, 60),
            fullName: `${firstName} ${lastName}`.slice(0, 180),
            gender,
            email: (email || '').slice(0, 200),
            phone: (phone || '').slice(0, 30),
            classId: defaultClassId,
            className: (targetClass?.name || '').slice(0, 80),
            parentName: (parentName || '').slice(0, 140),
            parentPhone: (parentPhone || '').slice(0, 30),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const [firstName, lastName, email, phone, genderRaw, qualification, position] = row;
          if (!firstName || !lastName || !email) continue;
          const id = generateDocId('tch');
          createdIds.push(id);
          const gender =
            genderRaw === 'Female' || genderRaw === 'Other' ? genderRaw : 'Male';
          batch.set(doc(db, 'teachers', id), {
            firstName: firstName.slice(0, 60),
            lastName: lastName.slice(0, 60),
            fullName: `${firstName} ${lastName}`.slice(0, 180),
            email: email.slice(0, 200),
            phone: (phone || '').slice(0, 30),
            gender,
            qualification: (qualification || '').slice(0, 120),
            position: (position || '').slice(0, 100),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (createdIds.length === 0) {
        setErrorMsg('No valid rows matched the required CSV columns.');
        return;
      }

      setImporting(true);
      const historyId = generateDocId('imp');
      batch.set(doc(db, 'import_history', historyId), {
        importType,
        rowCount: createdIds.length,
        collectionName,
        docIds: createdIds,
        undone: false,
        importedBy: user.uid,
        importerName: (userProfile?.displayName || 'Administrator').slice(0, 120),
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setParsedRows([]);
      setStatusMsg(`Imported ${createdIds.length} ${importType.toLowerCase()} records.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, collectionName);
    } finally {
      setImporting(false);
    }
  };

  const handleUndo = async (item: ImportHistory) => {
    if (!isAdmin || item.undone) return;
    setUndoingId(item.id);
    setErrorMsg(null);
    try {
      const batch = writeBatch(db);
      for (const id of item.docIds) {
        batch.delete(doc(db, item.collectionName, id));
      }
      batch.update(doc(db, 'import_history', item.id), {
        undone: true,
      });
      await batch.commit();
      setStatusMsg(`Rolled back ${item.rowCount} imported ${item.importType} records.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `import_history/${item.id}`);
    } finally {
      setUndoingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 font-heading">
              Bulk CSV Roster Importer
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload up to 50 student or teacher rows per batch with one-click rollback history.
            </p>
          </div>
          <button
            type="button"
            onClick={downloadTemplate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50"
          >
            <Download className="w-4 h-4" />
            Download {importType} CSV Template
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Import Target</label>
            <select
              value={importType}
              onChange={(e) => {
                setImportType(e.target.value as 'Student' | 'Teacher');
                setParsedRows([]);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="Student">Students</option>
              {isAdmin && <option value="Teacher">Teachers</option>}
            </select>
          </div>

          {importType === 'Student' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Assign Target Class *
              </label>
              <select
                value={defaultClassId}
                onChange={(e) => setDefaultClassId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Select Class</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">CSV File</label>
            <label className="flex items-center justify-center gap-2 px-4 py-2 bg-slate-50 border border-dashed border-slate-300 rounded-lg text-sm font-medium text-slate-700 cursor-pointer hover:bg-slate-100">
              <Upload className="w-4 h-4 text-teal-600" />
              <span>Choose .csv file</span>
              <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusMsg && (
          <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-800">
            {statusMsg}
          </div>
        )}

        {parsedRows.length > 0 && (
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 tabular-nums">
                Previewing {parsedRows.length} rows ready to import
              </span>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={importing}
                className="px-4 py-2 bg-teal-600 text-white text-xs font-semibold rounded-lg hover:bg-teal-700 disabled:opacity-50"
              >
                {importing ? 'Importing...' : `Confirm Import (${parsedRows.length})`}
              </button>
            </div>
            <div className="overflow-x-auto max-h-48 border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <tbody className="divide-y divide-slate-100">
                  {parsedRows.slice(0, 8).map((row, idx) => (
                    <tr key={idx}>
                      {row.slice(0, 6).map((cell, ci) => (
                        <td key={ci} className="py-2 px-3 text-slate-700 truncate max-w-[160px]">
                          {cell || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <History className="w-4 h-4 text-teal-600" />
          <h3 className="text-sm font-bold text-slate-900 font-heading">Import History Log</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Rows</th>
                <th className="py-3 px-4">Imported By</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Status</th>
                {isAdmin && <th className="py-3 px-4 text-right">Rollback</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {importHistory.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 5} className="py-8 text-center text-slate-500">
                    No bulk CSV imports recorded yet.
                  </td>
                </tr>
              ) : (
                importHistory.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{item.importType}</td>
                    <td className="py-3 px-4 tabular-nums text-slate-700">{item.rowCount}</td>
                    <td className="py-3 px-4 text-slate-600">{item.importerName || 'Staff'}</td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                      {item.createdAt ? item.createdAt.toDate().toLocaleDateString() : 'Recent'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-semibold ${
                          item.undone ? 'text-slate-400' : 'text-emerald-700'
                        }`}
                      >
                        {item.undone ? 'Rolled Back' : 'Active'}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-right">
                        {!item.undone && (
                          <button
                            type="button"
                            disabled={undoingId === item.id}
                            onClick={() => handleUndo(item)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 rounded-lg hover:bg-rose-100 disabled:opacity-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            {undoingId === item.id ? 'Undoing...' : 'Undo Import'}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5. MODULES & CUSTOMIZATION SUPPORT (wpsp-addons.php + wpsp-customization.php)
// ============================================================================
const ACADEMY_MODULES = [
  {
    name: 'Admissions & Roster',
    scope: 'Students, Teachers, Parents & Registration Approvals',
    status: 'Enabled',
  },
  {
    name: 'Academics & Gradebook',
    scope: 'Classes, Subjects, Mark Fields, Exams & Printable Report Cards',
    status: 'Enabled',
  },
  {
    name: 'Timetable & Class Hours',
    scope: 'Conflict-checked weekly schedules & custom bell periods',
    status: 'Enabled',
  },
  {
    name: 'Daily Attendance',
    scope: 'Student & Faculty attendance tracking with class summaries',
    status: 'Enabled',
  },
  {
    name: 'Fees & Payments',
    scope: 'Tuition fee ledger, parent visibility & printable fee receipts',
    status: 'Enabled',
  },
  {
    name: 'Documents & Community',
    scope: 'Shared syllabi library, campus posts & moderation queue',
    status: 'Enabled',
  },
  {
    name: 'CSV Bulk Import',
    scope: 'Batch student/teacher imports with full undo rollback log',
    status: 'Enabled',
  },
  {
    name: 'Transport & Leave Calendar',
    scope: 'School bus routes, driver contacts & holiday schedule',
    status: 'Enabled',
  },
];

export function ModulesSupportModule() {
  const { user, userProfile, effectiveRole } = useAuth();
  const { supportRequests } = useSchoolData();
  const isAdmin = effectiveRole === 'admin';

  const [form, setForm] = useState({
    name: userProfile?.displayName || '',
    email: userProfile?.email || '',
    requestType: 'Feature Customization',
    description: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSubmitting(true);
    setBanner(null);
    try {
      await setDoc(doc(db, 'support_requests', generateDocId('req')), {
        name: form.name.trim().slice(0, 120),
        email: form.email.trim().slice(0, 200),
        requestType: form.requestType.trim().slice(0, 60),
        description: form.description.trim().slice(0, VALIDATION_LIMITS.supportDescMax),
        status: 'open',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setForm((prev) => ({ ...prev, description: '' }));
      setBanner('Your customization request has been recorded.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'support_requests');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStatus = async (id: string, current: 'open' | 'reviewed') => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'support_requests', id), {
        status: current === 'open' ? 'reviewed' : 'open',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `support_requests/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Layers className="w-4 h-4 text-teal-600" />
          <h3 className="text-base font-bold text-slate-900 font-heading">
            Active Gefersa Academy Modules
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {ACADEMY_MODULES.map((mod) => (
            <div key={mod.name} className="p-3.5 border border-slate-200 rounded-xl bg-slate-50/40">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-sm font-bold text-slate-900">{mod.name}</span>
                <span className="text-[11px] font-semibold text-emerald-700">{mod.status}</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">{mod.scope}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <h3 className="text-base font-bold text-slate-900 font-heading">
            Request School Portal Customization
          </h3>
          {banner && (
            <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-800">
              {banner}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Your Name *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
              <input
                type="email"
                required
                maxLength={200}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Request Type</label>
            <select
              value={form.requestType}
              onChange={(e) => setForm({ ...form, requestType: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="Feature Customization">Feature Customization</option>
              <option value="Grading & Report Card Layout">Grading & Report Card Layout</option>
              <option value="Afaan Oromo Translation Update">Afaan Oromo Translation Update</option>
              <option value="Data Migration Assistance">Data Migration Assistance</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Request Details *
            </label>
            <textarea
              rows={4}
              required
              maxLength={1500}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe the requested enhancement or campus workflow..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-lg hover:bg-teal-700"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900 font-heading">
            Submitted Support Requests
          </h3>
          {supportRequests.length === 0 ? (
            <p className="text-sm text-slate-500">No customization requests submitted yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {supportRequests.map((req) => (
                <div key={req.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{req.requestType}</span>
                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => toggleStatus(req.id, req.status)}
                        className={`text-xs font-semibold px-2 py-0.5 rounded ${
                          req.status === 'reviewed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {req.status === 'reviewed' ? 'Reviewed' : 'Open'}
                      </button>
                    ) : (
                      <span className="text-xs font-semibold capitalize text-slate-500">
                        {req.status}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{req.description}</p>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {req.name} ({req.email})
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
