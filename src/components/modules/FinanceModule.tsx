import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  Bell,
  Building2,
  Download,
  FileSpreadsheet,
  Landmark,
  Pencil,
  Plus,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  ETHIOPIAN_MONTHS,
  formatEthiopianDate,
  toEthiopianDate,
} from '../../lib/ethiopianCalendar';
import {
  downloadExcelWorkbook,
  FINANCE_EXCEL_TEMPLATES,
} from '../../lib/excelTemplates';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import type {
  FinanceTransaction,
  FinanceTxType,
  NavSection,
  SchoolBankAccount,
} from '../../types/school';
import { StaffPayrollModule } from './StaffPayrollModule';
import { FeeOverduePanel } from './FeeOverduePanel';
import { SchoolAnalyticsPanel } from './SchoolAnalyticsPanel';

const INCOME_CATEGORIES = [
  'Tuition Fee Batch',
  'Registration & Admission',
  'Book & Uniform Sales',
  'Transport Fee',
  'ID Card & Transcript Fee',
  'Grants & Donations',
  'Other Income',
];

const EXPENSE_CATEGORIES = [
  'Staff Salaries & Payroll',
  'Teaching Materials & Stationery',
  'Rent, Water & Electricity',
  'Campus Maintenance & Repairs',
  'Bus Fuel & Transport Service',
  'Technology & Internet',
  'Government Tax & Pension',
  'Other Expense',
];

const BANK_CHANNELS: SchoolBankAccount['channelType'][] = [
  'CBE',
  'Telebirr',
  'Awash',
  'Coop Bank',
  'Abyssinia',
  'Cash',
  'Other',
];

type FinanceTab = 'gdp' | 'analytics' | 'overdue' | 'ledger' | 'payroll' | 'accounts' | 'templates';

export function FinanceManagerModule({
  onNavigate,
}: {
  onNavigate?: (section: NavSection) => void;
}) {
  const { user, userProfile, effectiveRole, language, settings } = useAuth();
  const { payments, bankAccounts, financeTransactions } = useSchoolData();
  const canManage = effectiveRole === 'admin' || effectiveRole === 'finance';

  const [tab, setTab] = useState<FinanceTab>('gdp');
  const [txFilter, setTxFilter] = useState<'all' | FinanceTxType>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  // Transaction Modal
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<FinanceTransaction | null>(null);
  const [txForm, setTxForm] = useState({
    type: 'expense' as FinanceTxType,
    category: EXPENSE_CATEGORIES[0],
    title: '',
    amount: '',
    txDate: new Date().toISOString().slice(0, 10),
    bankAccountId: '',
    paymentMethod: 'Bank Transfer',
    referenceNo: '',
    partyName: '',
    notes: '',
  });

  // Bank Account Modal
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [editingBank, setEditingBank] = useState<SchoolBankAccount | null>(null);
  const [bankForm, setBankForm] = useState({
    bankName: 'Commercial Bank of Ethiopia (CBE)',
    accountHolder: 'Gefersa Academy Primary School',
    accountNumber: '',
    branchOrCode: '',
    channelType: 'CBE' as SchoolBankAccount['channelType'],
    isActive: true,
    notes: '',
  });

  // Compute Ethiopian month KPI & Monthly School GDP (Tuition + Finance Income - Finance Expenses)
  const monthlyGdpRows = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        monthName: string;
        ethYear: number;
        tuitionIncome: number;
        otherIncome: number;
        expenses: number;
      }
    >();

    const ensureBucket = (ethYear: number, ethMonthNum: number, monthName: string) => {
      const key = `${ethYear}-${String(ethMonthNum).padStart(2, '0')}`;
      const existing = map.get(key);
      if (existing) return existing;
      const created = {
        key,
        monthName,
        ethYear,
        tuitionIncome: 0,
        otherIncome: 0,
        expenses: 0,
      };
      map.set(key, created);
      return created;
    };

    for (const p of payments) {
      if (p.status !== 'paid') continue;
      const eth = toEthiopianDate(p.paidDate || new Date());
      const bucket = ensureBucket(eth.year, eth.month, eth.monthNameOm);
      bucket.tuitionIncome += Number(p.amount) || 0;
    }

    for (const tx of financeTransactions) {
      const eth = toEthiopianDate(tx.txDate || new Date());
      const matchedMonth = ETHIOPIAN_MONTHS.find((m) => m.om === tx.ethiopianMonth);
      const ethYear = tx.ethiopianYear || eth.year;
      const ethMonthNum = matchedMonth?.month || eth.month;
      const monthName = tx.ethiopianMonth || eth.monthNameOm;
      const bucket = ensureBucket(ethYear, ethMonthNum, monthName);
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') bucket.otherIncome += amt;
      else bucket.expenses += amt;
    }

    const sorted = Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
    return sorted.map((row, idx) => {
      const grossGdp = row.tuitionIncome + row.otherIncome;
      const netSurplus = grossGdp - row.expenses;
      const marginPct = grossGdp > 0 ? Math.round((netSurplus / grossGdp) * 1000) / 10 : 0;
      const prevGross = idx > 0 ? sorted[idx - 1].tuitionIncome + sorted[idx - 1].otherIncome : 0;
      const growthPct =
        idx > 0 && prevGross > 0
          ? Math.round(((grossGdp - prevGross) / prevGross) * 1000) / 10
          : null;
      return {
        ...row,
        grossGdp,
        netSurplus,
        marginPct,
        growthPct,
      };
    });
  }, [payments, financeTransactions]);

  const totals = useMemo(() => {
    let tuitionCollected = 0;
    for (const p of payments) {
      if (p.status === 'paid') tuitionCollected += Number(p.amount) || 0;
    }
    let ledgerIncome = 0;
    let totalExpenses = 0;
    for (const tx of financeTransactions) {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') ledgerIncome += amt;
      else totalExpenses += amt;
    }
    const grossSchoolGdp = tuitionCollected + ledgerIncome;
    const netBalance = grossSchoolGdp - totalExpenses;
    const margin = grossSchoolGdp > 0 ? Math.round((netBalance / grossSchoolGdp) * 1000) / 10 : 0;
    return { tuitionCollected, ledgerIncome, grossSchoolGdp, totalExpenses, netBalance, margin };
  }, [payments, financeTransactions]);

  const accountBalances = useMemo(() => {
    const stats = new Map<string, { inflow: number; outflow: number; count: number }>();
    const touch = (id: string) => {
      if (!stats.has(id)) stats.set(id, { inflow: 0, outflow: 0, count: 0 });
      return stats.get(id)!;
    };

    for (const p of payments) {
      if (p.status !== 'paid' || !p.bankAccountId) continue;
      const entry = touch(p.bankAccountId);
      entry.inflow += Number(p.amount) || 0;
      entry.count += 1;
    }

    for (const tx of financeTransactions) {
      if (!tx.bankAccountId) continue;
      const entry = touch(tx.bankAccountId);
      if (tx.type === 'income') entry.inflow += Number(tx.amount) || 0;
      else entry.outflow += Number(tx.amount) || 0;
      entry.count += 1;
    }
    return stats;
  }, [payments, financeTransactions]);

  const filteredTransactions = useMemo(() => {
    return financeTransactions.filter((tx) => {
      if (txFilter !== 'all' && tx.type !== txFilter) return false;
      if (monthFilter !== 'all' && (tx.ethiopianMonth || '') !== monthFilter) return false;
      return true;
    });
  }, [financeTransactions, txFilter, monthFilter]);

  const maxChartValue = useMemo(
    () => Math.max(1, ...monthlyGdpRows.map((r) => Math.max(r.grossGdp, r.expenses))),
    [monthlyGdpRows]
  );

  const openAddTx = (presetType: FinanceTxType) => {
    setEditingTx(null);
    setTxForm({
      type: presetType,
      category: presetType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0],
      title: '',
      amount: '',
      txDate: new Date().toISOString().slice(0, 10),
      bankAccountId: bankAccounts.find((b) => b.isActive)?.id || '',
      paymentMethod: 'Bank Transfer',
      referenceNo: '',
      partyName: '',
      notes: '',
    });
    setTxModalOpen(true);
  };

  const openEditTx = (tx: FinanceTransaction) => {
    setEditingTx(tx);
    setTxForm({
      type: tx.type,
      category: tx.category,
      title: tx.title,
      amount: String(tx.amount),
      txDate: tx.txDate,
      bankAccountId: tx.bankAccountId || '',
      paymentMethod: tx.paymentMethod || 'Bank Transfer',
      referenceNo: tx.referenceNo || '',
      partyName: tx.partyName || '',
      notes: tx.notes || '',
    });
    setTxModalOpen(true);
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canManage) return;
    const eth = toEthiopianDate(txForm.txDate);
    const bank = bankAccounts.find((b) => b.id === txForm.bankAccountId);
    const amountNum = Math.max(0, Math.min(100000000, Number(txForm.amount) || 0));

    const payload = {
      type: txForm.type,
      category: txForm.category.trim().slice(0, 80),
      title: txForm.title.trim().slice(0, 140),
      amount: amountNum,
      currency: 'ETB',
      txDate: txForm.txDate,
      ethiopianMonth: eth.monthNameOm,
      ethiopianYear: eth.year,
      bankAccountId: txForm.bankAccountId || '',
      bankAccountName: bank ? `${bank.bankName} (${bank.accountNumber})`.slice(0, 120) : '',
      paymentMethod: txForm.paymentMethod.trim().slice(0, 40),
      referenceNo: txForm.referenceNo.trim().slice(0, 80),
      partyName: txForm.partyName.trim().slice(0, 140),
      notes: txForm.notes.trim().slice(0, 300),
    };

    setSaving(true);
    setBanner(null);
    try {
      if (editingTx) {
        await updateDoc(doc(db, 'finance_transactions', editingTx.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'finance_transactions', generateDocId('fin')), {
          ...payload,
          recordedBy: user.uid,
          recordedByName: (userProfile?.displayName || 'Finance Office').slice(0, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setTxModalOpen(false);
      setBanner(
        language === 'om'
          ? 'Galmeen baasii/galii sirriitti olkaa’ameera.'
          : 'Finance ledger entry saved successfully.'
      );
    } catch (err) {
      handleFirestoreError(
        err,
        editingTx ? OperationType.UPDATE : OperationType.CREATE,
        editingTx ? `finance_transactions/${editingTx.id}` : 'finance_transactions'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTx = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'finance_transactions', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `finance_transactions/${id}`);
    }
  };

  const openAddBank = () => {
    setEditingBank(null);
    setBankForm({
      bankName: 'Commercial Bank of Ethiopia (CBE)',
      accountHolder: settings?.schoolName || 'Gefersa Academy Primary School',
      accountNumber: '',
      branchOrCode: '',
      channelType: 'CBE',
      isActive: true,
      notes: '',
    });
    setBankModalOpen(true);
  };

  const openEditBank = (acct: SchoolBankAccount) => {
    setEditingBank(acct);
    setBankForm({
      bankName: acct.bankName,
      accountHolder: acct.accountHolder,
      accountNumber: acct.accountNumber,
      branchOrCode: acct.branchOrCode || '',
      channelType: acct.channelType,
      isActive: acct.isActive,
      notes: acct.notes || '',
    });
    setBankModalOpen(true);
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canManage) return;
    const payload = {
      bankName: bankForm.bankName.trim().slice(0, 120),
      accountHolder: bankForm.accountHolder.trim().slice(0, 140),
      accountNumber: bankForm.accountNumber.trim().slice(0, 80),
      branchOrCode: bankForm.branchOrCode.trim().slice(0, 80),
      channelType: bankForm.channelType,
      isActive: bankForm.isActive,
      notes: bankForm.notes.trim().slice(0, 300),
    };
    setSaving(true);
    setBanner(null);
    try {
      if (editingBank) {
        await updateDoc(doc(db, 'school_bank_accounts', editingBank.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'school_bank_accounts', generateDocId('bnk')), {
          ...payload,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setBankModalOpen(false);
      setBanner(
        language === 'om'
          ? 'Herregni baankii mana barumsaa olkaa’ameera. Maatiin amma kanaan kaffaluu danda’u.'
          : 'School bank account saved. Parents & students can now select it for home fee payments.'
      );
    } catch (err) {
      handleFirestoreError(
        err,
        editingBank ? OperationType.UPDATE : OperationType.CREATE,
        editingBank ? `school_bank_accounts/${editingBank.id}` : 'school_bank_accounts'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBank = async (acct: SchoolBankAccount) => {
    try {
      await updateDoc(doc(db, 'school_bank_accounts', acct.id), {
        isActive: !acct.isActive,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `school_bank_accounts/${acct.id}`);
    }
  };

  const handleDeleteBank = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'school_bank_accounts', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `school_bank_accounts/${id}`);
    }
  };

  const exportLiveTuitionExcel = () => {
    downloadExcelWorkbook({
      filename: 'Gefersa_Live_Tuition_Register.xls',
      sheetName: 'Tuition Register',
      title: `${settings?.schoolName || 'Gefersa Academy'} — Live Tuition Payments`,
      subtitle: `Generated ${formatEthiopianDate(new Date(), language, true)}`,
      headers: [
        'Student ID',
        'Student Name',
        'Grade / Class',
        'Parent Name',
        'Billing Month',
        'Semester',
        'Academic Year',
        'Bank Account',
        'Method',
        'Reference No',
        'Amount (ETB)',
        'Status',
        'Paid Date',
      ],
      rows: payments.map((p) => [
        p.rollNo || p.studentId,
        p.studentName || '',
        p.className || p.classId,
        p.parentName || '',
        p.billingMonth || '',
        p.semester || '',
        p.academicYear || '',
        p.bankName ? `${p.bankName} (${p.bankAccountNumber || ''})` : '',
        p.paymentMethod || '',
        p.referenceNo || '',
        Number(p.amount) || 0,
        p.status,
        p.paidDate || '',
      ]),
    });
  };

  const exportLiveLedgerExcel = () => {
    downloadExcelWorkbook({
      filename: 'Gefersa_Live_Income_Expense_Ledger.xls',
      sheetName: 'Income & Expense',
      title: `${settings?.schoolName || 'Gefersa Academy'} — Income & Expense Ledger`,
      subtitle: `Generated ${formatEthiopianDate(new Date(), language, true)}`,
      headers: [
        'Date (G.C.)',
        'Ethiopian Month',
        'Type',
        'Category',
        'Title',
        'Bank / Account',
        'Reference No',
        'Paid By / To',
        'Income (ETB)',
        'Expense (ETB)',
        'Notes',
      ],
      rows: financeTransactions.map((tx) => [
        tx.txDate,
        `${tx.ethiopianMonth || ''} ${tx.ethiopianYear || ''}`.trim(),
        tx.type === 'income' ? 'Income' : 'Expense',
        tx.category,
        tx.title,
        tx.bankAccountName || '',
        tx.referenceNo || '',
        tx.partyName || '',
        tx.type === 'income' ? Number(tx.amount) || 0 : 0,
        tx.type === 'expense' ? Number(tx.amount) || 0 : 0,
        tx.notes || '',
      ]),
    });
  };

  const exportLiveGdpExcel = () => {
    downloadExcelWorkbook({
      filename: 'Gefersa_Live_Monthly_Revenue_Report.xls',
      sheetName: 'Monthly Revenue',
      title: `${settings?.schoolName || 'Gefersa Academy'} — Monthly School Gross Revenue Report`,
      subtitle: `Generated ${formatEthiopianDate(new Date(), language, true)}`,
      headers: [
        'Ethiopian Month',
        'Ethiopian Year',
        'Verified Tuition Revenue (ETB)',
        'Other School Income (ETB)',
        'Gross Revenue (ETB)',
        'Operating Expenses (ETB)',
        'Net Surplus / Deficit (ETB)',
        'Net Margin (%)',
        'MoM Growth (%)',
      ],
      rows: monthlyGdpRows.map((r) => [
        r.monthName,
        r.ethYear,
        r.tuitionIncome,
        r.otherIncome,
        r.grossGdp,
        r.expenses,
        r.netSurplus,
        `${r.marginPct}%`,
        r.growthPct === null ? '—' : `${r.growthPct > 0 ? '+' : ''}${r.growthPct}%`,
      ]),
    });
  };

  if (!canManage) {
    return (
      <div className="bg-white border border-[#dce4e0] rounded-xl p-10 text-center text-sm text-slate-600">
        Finance &amp; Account Management is restricted to School Administration and the Finance Head.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {banner && (
        <div className="p-3.5 rounded-xl bg-[#e8f5f1] border border-[#b9ddd2] text-sm text-[#0b5546] flex items-center justify-between gap-3">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-semibold">
            ×
          </button>
        </div>
      )}

      {/* Top Financial KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0b3936] text-white rounded-xl p-4">
          <div className="flex items-center justify-between text-emerald-200 text-xs font-semibold uppercase tracking-wider">
            <span>{language === 'om' ? 'Galii Waliigalaa' : 'Gross Revenue'}</span>
            <TrendingUp className="w-4 h-4 text-amber-300" />
          </div>
          <div className="text-2xl font-bold mt-1.5 tabular-nums">
            {totals.grossSchoolGdp.toLocaleString()} <span className="text-xs font-semibold">ETB</span>
          </div>
          <div className="text-[11px] text-emerald-100/80 mt-1 tabular-nums">
            {language === 'om'
              ? `Kaffaltii barumsaa: ${totals.tuitionCollected.toLocaleString()} · Kan biroo: ${totals.ledgerIncome.toLocaleString()}`
              : `Tuition: ${totals.tuitionCollected.toLocaleString()} · Other: ${totals.ledgerIncome.toLocaleString()}`}
          </div>
        </div>

        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>{language === 'om' ? 'Baasii Waliigalaa' : 'Total Expenses'}</span>
            <ArrowDownRight className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-rose-600 mt-1.5 tabular-nums">
            {totals.totalExpenses.toLocaleString()} <span className="text-xs font-semibold">ETB</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {financeTransactions.filter((t) => t.type === 'expense').length}{' '}
            {language === 'om' ? 'nagahee baasii' : 'expense vouchers'}
          </div>
        </div>

        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>{language === 'om' ? 'Bu’aa Qulqulluu' : 'Net Surplus / Profit'}</span>
            <ArrowUpRight className="w-4 h-4 text-[#0d7c66]" />
          </div>
          <div
            className={`text-2xl font-bold mt-1.5 tabular-nums ${
              totals.netBalance >= 0 ? 'text-[#0d7c66]' : 'text-rose-600'
            }`}
          >
            {totals.netBalance.toLocaleString()} <span className="text-xs font-semibold">ETB</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {language === 'om' ? `Reeshoo bu’aa: ${totals.margin}%` : `Margin: ${totals.margin}%`}
          </div>
        </div>

        <div className="bg-white border border-[#dce4e0] rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>{language === 'om' ? 'Herrega Baankii' : 'Configured Accounts'}</span>
            <Landmark className="w-4 h-4 text-[#0d7c66]" />
          </div>
          <div className="text-2xl font-bold text-[#0f2422] mt-1.5 tabular-nums">
            {bankAccounts.filter((b) => b.isActive).length}{' '}
            <span className="text-xs font-medium text-slate-400">/ {bankAccounts.length}</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {language === 'om' ? 'Kan hojjetan / Walii gala' : 'Active / Total accounts'}
          </div>
        </div>
      </div>

      {/* Warning banner when no bank accounts are active */}
      {bankAccounts.filter((b) => b.isActive).length === 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-amber-950 leading-relaxed">
            <strong className="font-semibold">
              {language === 'om'
                ? 'Herregni baankii hojjetu hin jiru (0 / ' + bankAccounts.length + ').'
                : `No active bank accounts configured (0 / ${bankAccounts.length}).`}
            </strong>{' '}
            {language === 'om'
              ? 'Maatiin lakkoofsa herrega baankii arguun kaffaluu akka danda’aniif CBE, Awash, Coop ykn Telebirr dabalaatii banaa.'
              : 'Add and activate at least one CBE, Awash, Coop, or Telebirr account so families can pay fees from home.'}
          </div>
          <button
            type="button"
            onClick={() => {
              setTab('accounts');
              openAddBank();
            }}
            className="px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {language === 'om' ? 'Baankii Dabali' : 'Add Bank Account'}
          </button>
        </div>
      )}

      {/* Sub-navigation & Separated Quick Action Bar */}
      <div className="bg-white border border-[#dce4e0] rounded-xl p-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'gdp' as FinanceTab, labelEn: 'Monthly Revenue', labelOm: 'Galii Ji’aa', icon: BarChart3 },
            { id: 'analytics' as FinanceTab, labelEn: 'School Analytics', labelOm: 'Chaartii Waggaa', icon: TrendingUp },
            { id: 'overdue' as FinanceTab, labelEn: 'Overdue & SMS', labelOm: 'Kaffaltii Hafe & SMS', icon: Bell },
            { id: 'ledger' as FinanceTab, labelEn: 'Income & Expense', labelOm: 'Galii fi Baasii', icon: Wallet },
            { id: 'payroll' as FinanceTab, labelEn: 'Payroll & Payslips', labelOm: 'Mindaa & Payslip', icon: Banknote },
            { id: 'accounts' as FinanceTab, labelEn: 'Bank Accounts', labelOm: 'Bulchaa Baankii', icon: Landmark },
            { id: 'templates' as FinanceTab, labelEn: 'Excel Templates', labelOm: 'Template Excel', icon: FileSpreadsheet },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#0b3936] text-white'
                    : 'bg-[#f6f8f7] text-slate-700 hover:bg-[#e8f5f1] hover:text-[#0b5546]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {language === 'om' ? item.labelOm : item.labelEn}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2.5 border-t border-slate-100">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
            {language === 'om' ? 'Gocha:' : 'Actions:'}
          </span>
          <button
            type="button"
            onClick={() => openAddTx('income')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {language === 'om' ? 'Galii Galmeessi' : 'Add Income'}
          </button>
          <button
            type="button"
            onClick={() => openAddTx('expense')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-600 text-white text-xs font-semibold rounded-lg hover:bg-rose-700 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {language === 'om' ? 'Baasii Galmeessi' : 'Add Expense'}
          </button>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="px-3.5 py-1.5 border border-[#dce4e0] bg-[#f8fbf9] text-[#0b3936] text-xs font-semibold rounded-lg hover:bg-[#e8f5f1] cursor-pointer whitespace-nowrap shrink-0"
            >
              {language === 'om' ? 'Kaffaltii Mirkaneessi' : 'Verify Tuition Slips'}
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: Monthly School Revenue & Financial Performance */}
      {tab === 'gdp' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#dce4e0] rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-[#0b3936] font-heading">
                  {language === 'om'
                    ? 'Guddina Galii Mana Barumsaa Ji’a Ji’aan (Kaaleendarii Itoophiyaa)'
                    : 'Monthly School Revenue & Expense Performance (Ethiopian Calendar)'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {language === 'om'
                    ? 'Kaffaltii barumsaa mirkanaa’e fi galii biroo baasii hojii ji’a Itoophiyaa waliin wal bira qaba.'
                    : 'Combines verified Tuition Payments + Recorded Other Income against Operating Expenses each Ethiopian month.'}
                </p>
              </div>
              <button
                type="button"
                onClick={exportLiveGdpExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#dce4e0] text-[#0b5546] text-xs font-semibold rounded-lg hover:bg-[#e8f5f1] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                {language === 'om' ? 'Excel Buufadhu' : 'Export Revenue Excel'}
              </button>
            </div>

            {monthlyGdpRows.length === 0 ? (
              <div className="p-10 text-center border border-dashed border-[#dce4e0] rounded-lg bg-[#f8fbf9] text-sm text-slate-500">
                {language === 'om'
                  ? 'Guddina galii ji’aa ilaaluuf galii, baasii ykn kaffaltii barumsaa mirkanaa’e jalqabaa galmeessaa.'
                  : 'Record your first income, expense, or verified tuition payment to see monthly school revenue growth.'}
              </div>
            ) : (
              <>
                <div className="flex items-center gap-5 text-xs text-slate-600 mb-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-[#0d7c66]" />{' '}
                    {language === 'om' ? 'Galii Waliigalaa' : 'Gross Revenue (Income)'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-rose-500" />{' '}
                    {language === 'om' ? 'Baasii Hojii' : 'Operating Expenses'}
                  </span>
                </div>
                <div className="h-52 flex items-end justify-around gap-3 pt-6 pb-2 border-b border-slate-100 overflow-x-auto">
                  {monthlyGdpRows.slice(-8).map((row) => {
                    const gdpHeight = Math.max(6, Math.round((row.grossGdp / maxChartValue) * 100));
                    const expHeight =
                      row.expenses > 0 ? Math.max(6, Math.round((row.expenses / maxChartValue) * 100)) : 0;
                    return (
                      <div
                        key={row.key}
                        className="min-w-[80px] flex-1 max-w-[110px] flex flex-col items-center gap-1.5 h-full justify-end"
                      >
                        <div className="text-[10px] font-bold text-[#0b3936] tabular-nums">
                          {(row.grossGdp / 1000).toFixed(1)}k
                        </div>
                        <div className="w-full flex items-end justify-center gap-1.5 h-36">
                          <div
                            className="w-6 bg-[#0d7c66] rounded-t-sm"
                            style={{ height: `${gdpHeight}%` }}
                            title={`Gross Revenue: ${row.grossGdp.toLocaleString()} ETB`}
                          />
                          {row.expenses > 0 && (
                            <div
                              className="w-6 bg-rose-500 rounded-t-sm"
                              style={{ height: `${expHeight}%` }}
                              title={`Expenses: ${row.expenses.toLocaleString()} ETB`}
                            />
                          )}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-700 text-center">
                          {row.monthName}
                          <div className="text-[10px] text-slate-400 tabular-nums">{row.ethYear}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <div className="bg-white border border-[#dce4e0] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e2e8e5] bg-[#f6f8f7] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">
                      {language === 'om' ? 'Ji’a Itoophiyaa' : 'Ethiopian Month'}
                    </th>
                    <th className="py-3 px-4 text-right">
                      {language === 'om' ? 'Galii Barumsaa' : 'Tuition Revenue'}
                    </th>
                    <th className="py-3 px-4 text-right">
                      {language === 'om' ? 'Galii Biroo' : 'Other Income'}
                    </th>
                    <th className="py-3 px-4 text-right">
                      {language === 'om' ? 'Galii Waliigalaa' : 'Gross Revenue'}
                    </th>
                    <th className="py-3 px-4 text-right">
                      {language === 'om' ? 'Baasii' : 'Expenses'}
                    </th>
                    <th className="py-3 px-4 text-right">
                      {language === 'om' ? 'Bu’aa Hafe' : 'Net Surplus'}
                    </th>
                    <th className="py-3 px-4 text-right">
                      {language === 'om' ? 'Reeshoo / Guddina' : 'Margin / Growth'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {monthlyGdpRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        {language === 'om'
                          ? 'Sochiin faayinaansii ji’aa ammaaf hin jiru.'
                          : 'No monthly financial activity yet.'}
                      </td>
                    </tr>
                  ) : (
                    monthlyGdpRows.map((r) => (
                      <tr key={r.key} className="hover:bg-[#f6f8f7]/60">
                        <td className="py-3 px-4 font-semibold text-[#0b3936]">
                          {r.monthName} <span className="text-slate-400 font-normal">{r.ethYear} ALH</span>
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                          {r.tuitionIncome.toLocaleString()} ETB
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                          {r.otherIncome.toLocaleString()} ETB
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-bold text-[#0b3936]">
                          {r.grossGdp.toLocaleString()} ETB
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-semibold text-rose-600">
                          {r.expenses.toLocaleString()} ETB
                        </td>
                        <td
                          className={`py-3 px-4 text-right tabular-nums font-bold ${
                            r.netSurplus >= 0 ? 'text-[#0d7c66]' : 'text-rose-600'
                          }`}
                        >
                          {r.netSurplus.toLocaleString()} ETB
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-xs">
                          <span className="font-semibold text-slate-700">{r.marginPct}%</span>
                          {r.growthPct !== null && (
                            <span
                              className={`ml-2 font-semibold ${
                                r.growthPct >= 0 ? 'text-emerald-700' : 'text-rose-600'
                              }`}
                            >
                              {r.growthPct >= 0 ? '+' : ''}
                              {r.growthPct}% MoM
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Full Income & Expense Ledger */}
      {tab === 'ledger' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#dce4e0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={txFilter}
                onChange={(e) => setTxFilter(e.target.value as 'all' | FinanceTxType)}
                className="px-3 py-2 text-xs font-medium border border-[#dce4e0] rounded-lg bg-white"
              >
                <option value="all">
                  {language === 'om' ? 'Hunda (Galii fi Baasii)' : 'All Entries (Income & Expenses)'}
                </option>
                <option value="income">
                  {language === 'om' ? 'Galii Qofa' : 'Income Only'}
                </option>
                <option value="expense">
                  {language === 'om' ? 'Baasii Qofa' : 'Expenses Only'}
                </option>
              </select>
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="px-3 py-2 text-xs font-medium border border-[#dce4e0] rounded-lg bg-white"
              >
                <option value="all">
                  {language === 'om' ? 'Ji’oota Itoophiyaa Hunda' : 'All Ethiopian Months'}
                </option>
                {ETHIOPIAN_MONTHS.map((m) => (
                  <option key={m.month} value={m.om}>
                    {m.om} ({m.am})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={exportLiveLedgerExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#dce4e0] text-[#0b5546] text-xs font-semibold rounded-lg hover:bg-[#e8f5f1] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {language === 'om' ? 'Galmee Excel Buufadhu' : 'Export Ledger Excel'}
            </button>
          </div>

          <div className="bg-white border border-[#dce4e0] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e2e8e5] bg-[#f6f8f7] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">
                      {language === 'om' ? 'Guyyaa (ALH / G.C.)' : 'Date (Eth / G.C.)'}
                    </th>
                    <th className="py-3 px-4">
                      {language === 'om' ? 'Gosa fi Ramaddii' : 'Type & Category'}
                    </th>
                    <th className="py-3 px-4">{language === 'om' ? 'Ibsa' : 'Description'}</th>
                    <th className="py-3 px-4">
                      {language === 'om' ? 'Herrega / Qaama' : 'Account / Party'}
                    </th>
                    <th className="py-3 px-4 text-right">{language === 'om' ? 'Hanga' : 'Amount'}</th>
                    <th className="py-3 px-4 text-right">{language === 'om' ? 'Gocha' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        {language === 'om'
                          ? 'Galmeen galii ykn baasii ammaaf hin jiru.'
                          : 'No income or expense entries recorded yet.'}
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-[#f6f8f7]/60">
                        <td className="py-3 px-4 text-xs tabular-nums">
                          <div className="font-semibold text-[#0b3936]">
                            {tx.ethiopianMonth || toEthiopianDate(tx.txDate).monthNameOm}{' '}
                            {tx.ethiopianYear || toEthiopianDate(tx.txDate).year}
                          </div>
                          <div className="text-slate-500">{tx.txDate}</div>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span
                            className={`inline-block px-2 py-0.5 rounded font-semibold uppercase ${
                              tx.type === 'income'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {tx.type === 'income' ? 'Income' : 'Expense'}
                          </span>
                          <div className="text-slate-600 mt-0.5">{tx.category}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0f2422]">{tx.title}</div>
                          {tx.notes && <div className="text-xs text-slate-500">{tx.notes}</div>}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <div>{tx.bankAccountName || tx.paymentMethod || 'Cash Office'}</div>
                          <div className="text-slate-400">
                            {tx.partyName ? `${tx.partyName} · ` : ''}
                            {tx.referenceNo || ''}
                          </div>
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-bold tabular-nums whitespace-nowrap ${
                            tx.type === 'income' ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : '−'}
                          {Number(tx.amount).toLocaleString()} {tx.currency || 'ETB'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditTx(tx)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                              title="Edit"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTx(tx.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: School Bank Account Manager */}
      {tab === 'accounts' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#dce4e0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0b3936] font-heading">
                {language === 'om'
                  ? 'Baankiiwwan Kaffaltii Mana Barumsaa (Bulchiinsa & Faayinaansii)'
                  : 'Official School Bank & Mobile Accounts'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {language === 'om'
                  ? 'Herregoonni hojjetan kallattiin fuula "Kaffaltii Manaa & Nagahee" maatii irratti mul’atu.'
                  : 'Active accounts appear directly on the Parent & Student "Pay School Fees from Home" screen.'}
              </p>
            </div>
            <button
              type="button"
              onClick={openAddBank}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {language === 'om' ? 'Baankii Haaraa Dabali' : 'Add Bank Account'}
            </button>
          </div>

          {bankAccounts.length === 0 ? (
            <div className="bg-white border border-dashed border-[#dce4e0] rounded-xl p-10 text-center space-y-3">
              <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-700">
                {language === 'om'
                  ? 'Herregni baankii mana barumsaa ammaaf hin qophoofne.'
                  : 'No school bank accounts configured yet.'}
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {language === 'om'
                  ? 'Maatiin herrega mana barumsaa mirkanaa’etti akka kaffalaniif CBE, Telebirr Merchant, Awash, ykn Coop Bank asitti dabalaa.'
                  : 'Add your CBE, Telebirr Merchant, Awash, or Coop Bank accounts here so families pay into verified school accounts.'}
              </p>
              <button
                type="button"
                onClick={openAddBank}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351] cursor-pointer"
              >
                <Plus className="w-4 h-4" />{' '}
                {language === 'om' ? 'Baankii Jalqabaa Dabali' : 'Add First Bank Account'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {bankAccounts.map((acct) => {
                const st = accountBalances.get(acct.id) || { inflow: 0, outflow: 0, count: 0 };
                const net = st.inflow - st.outflow;
                return (
                  <div
                    key={acct.id}
                    className={`bg-white border rounded-xl p-5 flex flex-col justify-between gap-4 ${
                      acct.isActive ? 'border-[#dce4e0]' : 'border-slate-200 opacity-70'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#e8f5f1] text-[#0b5546]">
                          {acct.channelType}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            acct.isActive ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {acct.isActive ? '● Active' : '○ Paused'}
                        </span>
                      </div>
                      <h4 className="text-base font-bold text-[#0f2422] font-heading mt-2.5">
                        {acct.bankName}
                      </h4>
                      <div className="font-mono text-sm font-bold text-[#0b3936] mt-1 tabular-nums">
                        {acct.accountNumber}
                      </div>
                      <div className="text-xs text-slate-600 mt-1">
                        Holder: <span className="font-medium">{acct.accountHolder}</span>
                      </div>
                      {acct.branchOrCode && (
                        <div className="text-xs text-slate-500 mt-0.5">Branch/Code: {acct.branchOrCode}</div>
                      )}
                      {acct.notes && (
                        <p className="text-xs text-slate-500 mt-2">{acct.notes}</p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-3">
                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="p-2 rounded bg-[#f6f8f7]">
                          <div className="text-[10px] text-slate-500">Inflow</div>
                          <div className="font-bold text-emerald-700 tabular-nums">
                            {st.inflow.toLocaleString()}
                          </div>
                        </div>
                        <div className="p-2 rounded bg-[#f6f8f7]">
                          <div className="text-[10px] text-slate-500">Outflow</div>
                          <div className="font-bold text-rose-600 tabular-nums">
                            {st.outflow.toLocaleString()}
                          </div>
                        </div>
                        <div className="p-2 rounded bg-[#f6f8f7]">
                          <div className="text-[10px] text-slate-500">Net</div>
                          <div className="font-bold text-[#0b3936] tabular-nums">
                            {net.toLocaleString()}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleBank(acct)}
                          className="text-xs font-semibold text-[#0d7c66] hover:underline cursor-pointer"
                        >
                          {acct.isActive ? 'Pause for Parents' : 'Activate'}
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditBank(acct)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBank(acct.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'payroll' && <StaffPayrollModule />}

      {/* TAB 4: Excel Sheet Templates & Live Workbooks */}
      {tab === 'templates' && (
        <div className="space-y-5">
          <div className="bg-[#0b3936] text-white rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold font-heading">
                {language === 'om'
                  ? 'Ragaalee Ammaa Bifa Excel (.xls) Buusi'
                  : 'Export Live School Financial Workbooks (.xls)'}
              </h3>
              <p className="text-xs text-emerald-100/85 mt-1">
                Download live, styled Excel workbooks directly from Gefersa Academy Firestore records.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={exportLiveTuitionExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#10947a] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {language === 'om' ? 'Excel Kaffaltii Barumsaa' : 'Live Tuition Sheet'}
              </button>
              <button
                type="button"
                onClick={exportLiveLedgerExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/10 border border-white/25 text-white text-xs font-semibold rounded-lg hover:bg-white/20 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {language === 'om' ? 'Excel Galii fi Baasii' : 'Live Income & Expense'}
              </button>
              <button
                type="button"
                onClick={exportLiveGdpExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/10 border border-white/25 text-white text-xs font-semibold rounded-lg hover:bg-white/20 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {language === 'om' ? 'Excel Galii Ji’aa' : 'Live Monthly Revenue'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {FINANCE_EXCEL_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white border border-[#dce4e0] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2 text-[#0d7c66] text-xs font-bold uppercase tracking-wider">
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Excel Template · {tpl.sheetName}</span>
                  </div>
                  <h4 className="text-base font-bold text-[#0f2422] font-heading mt-2">
                    {language === 'om' ? tpl.titleOm : tpl.titleEn}
                  </h4>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    {language === 'om' ? tpl.descriptionOm : tpl.descriptionEn}
                  </p>
                  <div className="mt-3 text-[11px] text-slate-500 font-mono bg-[#f6f8f7] rounded-lg p-2.5 border border-slate-100">
                    {tpl.headers.length} columns: {tpl.headers.slice(0, 5).join(', ')}...
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    downloadExcelWorkbook({
                      filename: tpl.filename,
                      sheetName: tpl.sheetName,
                      title: `${settings?.schoolName || 'Gefersa Academy'} — ${tpl.titleEn}`,
                      subtitle: tpl.descriptionEn,
                      headers: tpl.headers,
                      rows: tpl.sampleRows,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0b3936] text-white text-xs font-semibold rounded-lg hover:bg-[#0d7c66] cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download Excel Template
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'analytics' && <SchoolAnalyticsPanel />}
      {tab === 'overdue' && <FeeOverduePanel />}

      {/* Modal: Record/Edit Income or Expense */}
      {txModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-lg w-full p-6 shadow-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0f2422] font-heading">
                {editingTx
                  ? 'Update Financial Entry'
                  : txForm.type === 'income'
                    ? 'Record School Income (Galii)'
                    : 'Record School Expense (Baasii)'}
              </h3>
              <button type="button" onClick={() => setTxModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTx} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type *</label>
                  <select
                    value={txForm.type}
                    onChange={(e) => {
                      const nextType = e.target.value as FinanceTxType;
                      setTxForm({
                        ...txForm,
                        type: nextType,
                        category: nextType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0],
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="income">Income (Galii)</option>
                    <option value="expense">Expense (Baasii)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
                  <select
                    value={txForm.category}
                    onChange={(e) => setTxForm({ ...txForm, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {(txForm.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description / Title *</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  placeholder="e.g. Monthly Teacher Salaries — Muddee"
                  value={txForm.title}
                  onChange={(e) => setTxForm({ ...txForm, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Amount (ETB) *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100000000}
                    value={txForm.amount}
                    onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Date ({formatEthiopianDate(txForm.txDate, language)}) *
                  </label>
                  <input
                    type="date"
                    required
                    value={txForm.txDate}
                    onChange={(e) => setTxForm({ ...txForm, txDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">School Bank / Account</label>
                  <select
                    value={txForm.bankAccountId}
                    onChange={(e) => setTxForm({ ...txForm, bankAccountId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="">Cash Office / General</option>
                    {bankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bankName} ({b.accountNumber})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Voucher / Ref No.</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={txForm.referenceNo}
                    onChange={(e) => setTxForm({ ...txForm, referenceNo: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {txForm.type === 'income' ? 'Received From' : 'Paid To (Vendor / Staff)'}
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={txForm.partyName}
                  onChange={(e) => setTxForm({ ...txForm, partyName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  maxLength={300}
                  value={txForm.notes}
                  onChange={(e) => setTxForm({ ...txForm, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTxModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-[#dce4e0] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0d7c66] rounded-lg hover:bg-[#0a6351]"
                >
                  {saving ? 'Saving...' : 'Save Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add/Edit School Bank Account */}
      {bankModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-lg w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0f2422] font-heading">
                {editingBank ? 'Update School Bank Account' : 'Add Official School Bank Account'}
              </h3>
              <button type="button" onClick={() => setBankModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveBank} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Channel Type *</label>
                  <select
                    value={bankForm.channelType}
                    onChange={(e) =>
                      setBankForm({
                        ...bankForm,
                        channelType: e.target.value as SchoolBankAccount['channelType'],
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {BANK_CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Bank / Provider Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="e.g. CBE, Telebirr, Awash"
                    value={bankForm.bankName}
                    onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Account Holder Name *</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={bankForm.accountHolder}
                  onChange={(e) => setBankForm({ ...bankForm, accountHolder: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Account / Merchant No. *</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    placeholder="1000..."
                    value={bankForm.accountNumber}
                    onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Branch / Short Code</label>
                  <input
                    type="text"
                    maxLength={80}
                    placeholder="e.g. Burayu Branch"
                    value={bankForm.branchOrCode}
                    onChange={(e) => setBankForm({ ...bankForm, branchOrCode: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Instructions for Parents</label>
                <input
                  type="text"
                  maxLength={300}
                  placeholder="Optional payment instructions"
                  value={bankForm.notes}
                  onChange={(e) => setBankForm({ ...bankForm, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={bankForm.isActive}
                  onChange={(e) => setBankForm({ ...bankForm, isActive: e.target.checked })}
                  className="rounded border-slate-300 text-[#0d7c66]"
                />
                Show this account to Parents &amp; Students on Pay Fees from Home
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBankModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-[#dce4e0] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0d7c66] rounded-lg hover:bg-[#0a6351]"
                >
                  {saving ? 'Saving...' : 'Save Bank Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
