import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Download,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { ETHIOPIAN_MONTHS, formatEthiopianDate, toEthiopianDate } from '../../lib/ethiopianCalendar';
import { downloadExcelWorkbook } from '../../lib/excelTemplates';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { LOGO_ASSET_PATH } from '../../types/school';

const PAYROLL_CATEGORY = 'Staff Salaries & Payroll';
const PAYROLL_PREFIX = '[PAY] ';

// Ethiopian monthly employment income tax progressive brackets (ETB)
function computeEthiopianIncomeTax(taxableGross: number): number {
  if (taxableGross <= 600) return 0;
  if (taxableGross <= 1650) return taxableGross * 0.1 - 60;
  if (taxableGross <= 3200) return taxableGross * 0.15 - 142.5;
  if (taxableGross <= 5250) return taxableGross * 0.2 - 302.5;
  if (taxableGross <= 7800) return taxableGross * 0.25 - 565;
  if (taxableGross <= 10900) return taxableGross * 0.3 - 955;
  return taxableGross * 0.35 - 1500;
}

interface PayrollMeta {
  staffName: string;
  roleTitle: string;
  monthLabel: string;
  basicSalary: number;
  allowance: number;
  tax: number;
  pensionEmp: number;
  deductions: number;
  netPay: number;
  txDate: string;
  referenceNo: string;
  bankName: string;
}

function parsePayrollNotes(raw?: string): Partial<PayrollMeta> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Partial<PayrollMeta>;
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    return {};
  }
  return {};
}

export function StaffPayrollModule() {
  const { user, userProfile, effectiveRole, language, settings } = useAuth();
  const { teachers, financeTransactions, bankAccounts } = useSchoolData();
  const canManage = effectiveRole === 'admin' || effectiveRole === 'finance';
  const schoolName = settings?.schoolName || 'Gefersa Academy';

  const currentEth = useMemo(() => toEthiopianDate(new Date()), []);
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [payslipTx, setPayslipTx] = useState<(PayrollMeta & { id: string }) | null>(null);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const [form, setForm] = useState({
    staffPreset: '',
    staffName: '',
    roleTitle: 'Teacher',
    ethiopianMonth: currentEth.monthNameOm,
    ethiopianYear: String(currentEth.year),
    basicSalary: '10000',
    allowance: '0',
    autoTax: true,
    customTax: '0',
    customPension: '0',
    deductions: '0',
    txDate: new Date().toISOString().slice(0, 10),
    bankAccountId: '',
    referenceNo: '',
  });

  const payrollRecords = useMemo(() => {
    return financeTransactions
      .filter(
        (tx) =>
          tx.type === 'expense' &&
          (tx.category === PAYROLL_CATEGORY || tx.title.startsWith(PAYROLL_PREFIX))
      )
      .map((tx) => {
        const meta = parsePayrollNotes(tx.notes);
        const basic = Number(meta.basicSalary) || Number(tx.amount) || 0;
        const allowance = Number(meta.allowance) || 0;
        const tax = Number(meta.tax) || 0;
        const pensionEmp = Number(meta.pensionEmp) || 0;
        const deductions = Number(meta.deductions) || 0;
        const netPay = Number(meta.netPay) || Number(tx.amount) || 0;
        return {
          id: tx.id,
          staffName: tx.partyName || meta.staffName || tx.title.replace(PAYROLL_PREFIX, ''),
          roleTitle: meta.roleTitle || 'Staff',
          monthLabel:
            meta.monthLabel ||
            `${tx.ethiopianMonth || ''} ${tx.ethiopianYear || ''}`.trim() ||
            tx.txDate.slice(0, 7),
          ethiopianMonth: tx.ethiopianMonth || '',
          basicSalary: basic,
          allowance,
          tax,
          pensionEmp,
          deductions,
          netPay,
          txDate: tx.txDate,
          referenceNo: tx.referenceNo || '',
          bankName: tx.bankAccountName || tx.paymentMethod || 'Cash',
        };
      })
      .filter((r) => monthFilter === 'all' || r.ethiopianMonth === monthFilter);
  }, [financeTransactions, monthFilter]);

  const calcPreview = useMemo(() => {
    const basic = Math.max(0, Number(form.basicSalary) || 0);
    const allowance = Math.max(0, Number(form.allowance) || 0);
    const deductions = Math.max(0, Number(form.deductions) || 0);
    const gross = basic + allowance;
    const tax = form.autoTax ? Math.round(computeEthiopianIncomeTax(basic)) : Math.max(0, Number(form.customTax) || 0);
    const pensionEmp = form.autoTax ? Math.round(basic * 0.07) : Math.max(0, Number(form.customPension) || 0);
    const pensionEmployer = Math.round(basic * 0.11);
    const netPay = Math.max(0, gross - tax - pensionEmp - deductions);
    return { basic, allowance, gross, tax, pensionEmp, pensionEmployer, deductions, netPay };
  }, [form]);

  const totals = useMemo(() => {
    return payrollRecords.reduce(
      (acc, r) => ({
        net: acc.net + r.netPay,
        tax: acc.tax + r.tax,
        pension: acc.pension + r.pensionEmp,
      }),
      { net: 0, tax: 0, pension: 0 }
    );
  }, [payrollRecords]);

  const handleSavePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canManage || !form.staffName.trim()) return;
    setSaving(true);
    try {
      const bank = bankAccounts.find((b) => b.id === form.bankAccountId);
      const monthLabel = `${form.ethiopianMonth} ${form.ethiopianYear}`;
      const compactMeta = {
        r: form.roleTitle.slice(0, 30),
        b: calcPreview.basic,
        a: calcPreview.allowance,
        t: calcPreview.tax,
        p: calcPreview.pensionEmp,
        d: calcPreview.deductions,
        n: calcPreview.netPay,
        m: monthLabel,
      };
      // Store full clean JSON respecting Firestore 300-char notes limit
      const notesJson = JSON.stringify({
        roleTitle: compactMeta.r,
        basicSalary: compactMeta.b,
        allowance: compactMeta.a,
        tax: compactMeta.t,
        pensionEmp: compactMeta.p,
        deductions: compactMeta.d,
        netPay: compactMeta.n,
        monthLabel: compactMeta.m,
      }).slice(0, 300);

      await setDoc(doc(db, 'finance_transactions', generateDocId('pay')), {
        type: 'expense',
        category: PAYROLL_CATEGORY,
        title: `${PAYROLL_PREFIX}${form.staffName.trim()} — ${monthLabel}`.slice(0, 140),
        amount: calcPreview.netPay,
        currency: 'ETB',
        txDate: form.txDate,
        ethiopianMonth: form.ethiopianMonth,
        ethiopianYear: Number(form.ethiopianYear) || currentEth.year,
        bankAccountId: bank?.id || '',
        bankAccountName: bank ? `${bank.bankName} (${bank.channelType})` : 'Cash Office',
        paymentMethod: bank ? bank.channelType : 'Cash',
        referenceNo: form.referenceNo.trim().slice(0, 80),
        partyName: form.staffName.trim().slice(0, 140),
        notes: notesJson,
        recordedBy: user.uid,
        recordedByName: (userProfile?.displayName || 'Finance').slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setModalOpen(false);
      setBanner(
        language === 'om'
          ? `Mindaan ${form.staffName.trim()} (${calcPreview.netPay.toLocaleString()} ETB) galmaa’ee baasii faayinaansiitti hidhameera.`
          : `Payroll for ${form.staffName.trim()} (${calcPreview.netPay.toLocaleString()} ETB) saved and synced to Finance Expenses.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'finance_transactions');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'finance_transactions', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `finance_transactions/${id}`);
    }
  };

  const handleExportExcel = () => {
    downloadExcelWorkbook({
      filename: `Gefersa_Payroll_${new Date().toISOString().slice(0, 10)}.xls`,
      sheetName: 'Staff Payroll',
      title: `${schoolName} — Staff Payroll Sheet`,
      headers: ['Staff Name', 'Role', 'Month', 'Basic Salary', 'Allowance', 'Income Tax', 'Pension (7%)', 'Deductions', 'Net Pay (ETB)', 'Date', 'Ref No'],
      rows: payrollRecords.map((r) => [
        r.staffName,
        r.roleTitle,
        r.monthLabel,
        r.basicSalary,
        r.allowance,
        r.tax,
        r.pensionEmp,
        r.deductions,
        r.netPay,
        r.txDate,
        r.referenceNo,
      ]),
    });
  };

  if (!canManage) {
    return (
      <div className="bg-white border border-[#e2e8e5] rounded-xl p-8 text-center text-sm text-slate-500">
        {language === 'om'
          ? 'Mindaan hojjettootaa Admin fi Hogganaa Faayinaansii qofaaf banaadha.'
          : 'Staff Payroll is restricted to Admin and Finance accounts.'}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-[#e2e8e5] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            {language === 'om' ? 'Mindaa Waliigalaa (Net Paid)' : 'Total Net Payroll'}
          </div>
          <div className="text-2xl font-bold text-[#0b3936] tabular-nums mt-1">
            {totals.net.toLocaleString()} ETB
          </div>
          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {payrollRecords.length} {language === 'om' ? 'galmee kaffaltii' : 'payslips'}
          </div>
        </div>
        <div className="bg-white border border-[#e2e8e5] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            {language === 'om' ? 'Gibira Galii (Income Tax)' : 'Income Tax Withheld'}
          </div>
          <div className="text-2xl font-bold text-amber-800 tabular-nums mt-1">
            {totals.tax.toLocaleString()} ETB
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {language === 'om' ? 'Gabaasa galii mootummaaf' : 'Ethiopian progressive brackets'}
          </div>
        </div>
        <div className="bg-white border border-[#e2e8e5] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            {language === 'om' ? 'Penishinii Hojjetaa (7%)' : 'Employee Pension (7%)'}
          </div>
          <div className="text-2xl font-bold text-[#0d7c66] tabular-nums mt-1">
            {totals.pension.toLocaleString()} ETB
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {language === 'om' ? 'Baasii Faayinaansii waliin wal-qabsiifama' : 'Auto-synced with Finance Expenses'}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white border border-[#e2e8e5] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <Banknote className="w-4 h-4 text-[#0d7c66]" />
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
          >
            <option value="all">{language === 'om' ? 'Ji’a Hunda' : 'All Months'}</option>
            {ETHIOPIAN_MONTHS.map((m) => (
              <option key={m.om} value={m.om}>
                {m.om} ({m.am})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#dce4e0] text-[#0b3936] rounded-lg hover:bg-[#f6f8f7]"
          >
            <Download className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => {
              setBanner(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0d7c66] text-white rounded-lg hover:bg-[#0a6351]"
          >
            <Plus className="w-3.5 h-3.5" />
            {language === 'om' ? 'Mindaa Galmeessi' : 'Record Salary'}
          </button>
        </div>
      </div>

      {banner && (
        <div className="p-3 rounded-lg bg-[#e8f5f1] border border-[#b9ddd2] text-xs text-[#0b5546] flex items-center justify-between">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-bold">
            ×
          </button>
        </div>
      )}

      {/* Payroll Table */}
      <div className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-[#e2e8e5] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">{language === 'om' ? 'Hojjetaa & Gahee' : 'Staff & Role'}</th>
                <th className="py-3 px-4">{language === 'om' ? 'Ji’a' : 'Month'}</th>
                <th className="py-3 px-4 text-right">{language === 'om' ? 'Bu’uuraa' : 'Basic'}</th>
                <th className="py-3 px-4 text-right">{language === 'om' ? 'Durgoo' : 'Allow.'}</th>
                <th className="py-3 px-4 text-right">{language === 'om' ? 'Gibira/Pen.' : 'Tax + Pen.'}</th>
                <th className="py-3 px-4 text-right">{language === 'om' ? 'Net Pay' : 'Net Pay'}</th>
                <th className="py-3 px-4 text-right no-print">{language === 'om' ? 'Gocha' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payrollRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 text-xs">
                    {language === 'om'
                      ? 'Mindaan kanaan dura galmaa’e hin jiru.'
                      : 'No staff payroll records logged yet.'}
                  </td>
                </tr>
              ) : (
                payrollRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-[#f6f8f7]">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0f2422]">{r.staffName}</div>
                      <div className="text-xs text-slate-500">{r.roleTitle} · {r.bankName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{r.monthLabel}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{r.basicSalary.toLocaleString()}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-emerald-700">
                      +{r.allowance.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-rose-600 text-xs">
                      -{(r.tax + r.pensionEmp + r.deductions).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-bold text-[#0b3936]">
                      {r.netPay.toLocaleString()} ETB
                    </td>
                    <td className="py-3 px-4 text-right no-print whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPayslipTx(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-[#0b3936] text-white rounded-md hover:bg-[#0d7c66]"
                        >
                          <Printer className="w-3 h-3" />
                          Payslip
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(r.id)}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* Record Payroll Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto no-print">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-lg w-full p-6 shadow-xl my-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#0b3936] font-heading">
                {language === 'om' ? 'Mindaa Hojjetaa Galmeessi' : 'Record Staff Salary Payment'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSavePayroll} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {language === 'om' ? 'Barsiisaa irraa filadhu (ykn barreessi)' : 'Pick Teacher (optional)'}
                </label>
                <select
                  value={form.staffPreset}
                  onChange={(e) => {
                    const t = teachers.find((x) => x.id === e.target.value);
                    setForm((prev) => ({
                      ...prev,
                      staffPreset: e.target.value,
                      staffName: t ? t.fullName : prev.staffName,
                      roleTitle: t?.position || 'Teacher',
                    }));
                  }}
                  className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg bg-white"
                >
                  <option value="">{language === 'om' ? '— Harka kee tiin barreessi —' : '— Enter manually —'}</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} ({t.position || 'Teacher'})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Maqaa Hojjetaa *' : 'Staff Full Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={form.staffName}
                    onChange={(e) => setForm({ ...form, staffName: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Gahee / Position' : 'Role Title'}
                  </label>
                  <input
                    type="text"
                    value={form.roleTitle}
                    onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Ji’a Itoophiyaa' : 'Ethiopian Month'}
                  </label>
                  <select
                    value={form.ethiopianMonth}
                    onChange={(e) => setForm({ ...form, ethiopianMonth: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {ETHIOPIAN_MONTHS.map((m) => (
                      <option key={m.om} value={m.om}>
                        {m.om} ({m.am})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Guyyaa Kaffaltii' : 'Pay Date'}
                  </label>
                  <input
                    type="date"
                    value={form.txDate}
                    onChange={(e) => setForm({ ...form, txDate: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Bu’uuraa (ETB)' : 'Basic (ETB)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.basicSalary}
                    onChange={(e) => setForm({ ...form, basicSalary: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Durgoo (ETB)' : 'Allowance'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.allowance}
                    onChange={(e) => setForm({ ...form, allowance: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Hir’ina Biroo' : 'Deductions'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.deductions}
                    onChange={(e) => setForm({ ...form, deductions: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.autoTax}
                  onChange={(e) => setForm({ ...form, autoTax: e.target.checked })}
                  className="accent-[#0d7c66]"
                />
                {language === 'om'
                  ? 'Gibira galii fi Penishinii (7%) Itoophiyaa ofumaan shallagi'
                  : 'Auto-calculate Ethiopian Income Tax & 7% Pension'}
              </label>

              {!form.autoTax && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tax (ETB)</label>
                    <input
                      type="number"
                      min={0}
                      value={form.customTax}
                      onChange={(e) => setForm({ ...form, customTax: e.target.value })}
                      className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Pension (ETB)</label>
                    <input
                      type="number"
                      min={0}
                      value={form.customPension}
                      onChange={(e) => setForm({ ...form, customPension: e.target.value })}
                      className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg tabular-nums"
                    />
                  </div>
                </div>
              )}

              {/* Live Net Pay Summary */}
              <div className="p-3 rounded-lg bg-[#e8f5f1] border border-[#b9ddd2] text-xs space-y-1">
                <div className="flex justify-between tabular-nums">
                  <span>{language === 'om' ? 'Gross Pay:' : 'Gross Pay:'}</span>
                  <span className="font-semibold">{calcPreview.gross.toLocaleString()} ETB</span>
                </div>
                <div className="flex justify-between tabular-nums text-rose-700">
                  <span>{language === 'om' ? 'Gibira / Tax:' : 'Income Tax:'}</span>
                  <span>-{calcPreview.tax.toLocaleString()} ETB</span>
                </div>
                <div className="flex justify-between tabular-nums text-rose-700">
                  <span>{language === 'om' ? 'Penishinii (7%):' : 'Employee Pension (7%):'}</span>
                  <span>-{calcPreview.pensionEmp.toLocaleString()} ETB</span>
                </div>
                <div className="flex justify-between tabular-nums font-bold text-[#0b3936] text-sm border-t border-[#b9ddd2] pt-1">
                  <span>{language === 'om' ? 'Mindaa Harka Gahu (Net Pay):' : 'Net Pay:'}</span>
                  <span>{calcPreview.netPay.toLocaleString()} ETB</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {language === 'om' ? 'Baankii / Herrega' : 'Bank Account'}
                  </label>
                  <select
                    value={form.bankAccountId}
                    onChange={(e) => setForm({ ...form, bankAccountId: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="">Cash Office</option>
                    {bankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bankName} ({b.channelType})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ref No.</label>
                  <input
                    type="text"
                    value={form.referenceNo}
                    onChange={(e) => setForm({ ...form, referenceNo: e.target.value })}
                    className="w-full px-3 py-2 border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  {language === 'om' ? 'Haqi' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold bg-[#0d7c66] text-white rounded-lg"
                >
                  {saving ? '...' : language === 'om' ? 'Galmeessi' : 'Save & Sync Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Official Payslip */}
      {payslipTx && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border-2 border-[#0b3936] rounded-2xl max-w-lg w-full p-6 shadow-xl print-reset">
            <div className="flex items-start justify-between border-b-2 border-[#0d7c66] pb-3 mb-4">
              <div className="flex items-center gap-3">
                <img src={LOGO_ASSET_PATH} alt={schoolName} className="h-11 w-auto object-contain" />
                <div>
                  <div className="text-[11px] font-bold uppercase text-[#0d7c66]">{schoolName}</div>
                  <h4 className="text-base font-extrabold text-[#0b3936]">
                    {language === 'om' ? 'WARAQAA MINDAA (PAYSLIP)' : 'OFFICIAL SALARY PAYSLIP'}
                  </h4>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {payslipTx.monthLabel} · {formatEthiopianDate(payslipTx.txDate, language)}
                  </div>
                </div>
              </div>
              <button type="button" onClick={() => setPayslipTx(null)} className="p-1 text-slate-400 no-print">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">{language === 'om' ? 'Maqaa' : 'Employee'}</span>
                <span className="font-bold text-[#0f2422]">{payslipTx.staffName}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">{language === 'om' ? 'Gahee' : 'Position'}</span>
                <span>{payslipTx.roleTitle}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 tabular-nums">
                <span className="text-slate-500">{language === 'om' ? 'Mindaa Bu’uuraa' : 'Basic Salary'}</span>
                <span>{payslipTx.basicSalary.toLocaleString()} ETB</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 tabular-nums text-emerald-700">
                <span>{language === 'om' ? 'Durgoo' : 'Allowance'}</span>
                <span>+{payslipTx.allowance.toLocaleString()} ETB</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 tabular-nums text-rose-600">
                <span>{language === 'om' ? 'Gibira Galii' : 'Income Tax'}</span>
                <span>-{payslipTx.tax.toLocaleString()} ETB</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 tabular-nums text-rose-600">
                <span>{language === 'om' ? 'Penishinii (7%)' : 'Employee Pension (7%)'}</span>
                <span>-{payslipTx.pensionEmp.toLocaleString()} ETB</span>
              </div>
              {payslipTx.deductions > 0 && (
                <div className="flex justify-between py-1 border-b border-slate-100 tabular-nums text-rose-600">
                  <span>{language === 'om' ? 'Hir’ina Biroo' : 'Other Deductions'}</span>
                  <span>-{payslipTx.deductions.toLocaleString()} ETB</span>
                </div>
              )}
              <div className="flex justify-between p-3 rounded-lg bg-[#e8f5f1] border border-[#b9ddd2] font-extrabold text-[#0b3936] text-base tabular-nums">
                <span>{language === 'om' ? 'Net Pay' : 'Net Pay'}</span>
                <span>{payslipTx.netPay.toLocaleString()} ETB</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-6 mt-5 border-t border-[#dce4e0] text-xs text-center">
              <div>
                <div className="border-b border-slate-400 h-9 mb-1" />
                <div className="font-semibold text-[#0b3936]">
                  {language === 'om' ? 'Mallattoo Hojjetaa' : 'Employee Signature'}
                </div>
              </div>
              <div>
                <div className="border-b border-slate-400 h-9 mb-1" />
                <div className="font-semibold text-[#0b3936]">
                  {language === 'om' ? 'Hogganaa Faayinaansii' : 'Finance Signature'}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-5 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Payslip
              </button>
              <button
                type="button"
                onClick={() => setPayslipTx(null)}
                className="px-4 py-2 text-xs font-medium border border-[#dce4e0] rounded-lg"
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
