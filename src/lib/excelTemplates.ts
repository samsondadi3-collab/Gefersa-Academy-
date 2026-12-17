export type ExcelTemplateId =
  | 'tuition_collection'
  | 'income_expense_ledger'
  | 'monthly_school_gdp'
  | 'bulk_fee_invoice'
  | 'staff_expense_payroll';

export interface ExcelTemplateMeta {
  id: ExcelTemplateId;
  titleEn: string;
  titleOm: string;
  descriptionEn: string;
  descriptionOm: string;
  filename: string;
  sheetName: string;
  headers: string[];
  sampleRows: Array<Array<string | number>>;
}

export const FINANCE_EXCEL_TEMPLATES: ExcelTemplateMeta[] = [
  {
    id: 'tuition_collection',
    titleEn: 'Tuition Fee Collection Sheet',
    titleOm: 'Gabatee Sassaabbii Kaffaltii Barattootaa',
    descriptionEn:
      'Tracks student name, ID, grade, billing month, semester, parent name, bank account, receipt ref, and ETB amount.',
    descriptionOm:
      'Maqaa barataa, ID, kutaa, ji’a, simisteera, maqaa maatii, baankii, lakkoofsa nagahee fi qarshii hordofa.',
    filename: 'Gefersa_Tuition_Collection_Template.xls',
    sheetName: 'Tuition Collection',
    headers: [
      'Student ID / Roll No',
      'Student Full Name',
      'Grade / Class',
      'Parent / Guardian Name',
      'Billing Month (Eth)',
      'Semester',
      'Academic Year',
      'Bank / Channel',
      'Bank Account No',
      'Receipt / Ref No',
      'Amount (ETB)',
      'Status',
      'Paid Date',
    ],
    sampleRows: [
      [
        'GA-101',
        'Bontu Tadesse Gemechu',
        'Grade 1',
        'Tadesse Gemechu',
        'Muddee (Tahsas)',
        'Semester 1',
        '2019 E.C. (2026-27)',
        'CBE (Commercial Bank)',
        '1000234567891',
        'FT2635190812',
        1800,
        'paid',
        '2026-12-17',
      ],
      [
        'GA-204',
        'Chala Bekele Hunde',
        'Grade 4',
        'Bekele Hunde',
        'Muddee (Tahsas)',
        'Semester 1',
        '2019 E.C. (2026-27)',
        'Telebirr School Merchant',
        '0911223344',
        'TB-8841201',
        2100,
        'pending_verification',
        '2026-12-17',
      ],
    ],
  },
  {
    id: 'income_expense_ledger',
    titleEn: 'Daily Income & Expense Ledger',
    titleOm: 'Galmee Galii fi Baasii Guyyaa (Ledger)',
    descriptionEn:
      'Complete double-column cashbook for recording daily school inflows (tuition, grants) and outflows (salaries, supplies, maintenance).',
    descriptionOm:
      'Galmee baasii fi galii mana barumsaa guyyaa guyyaan qabachuuf kan qophaa’e (Mindaa, bittaa, suphaa, kaffaltii).',
    filename: 'Gefersa_Income_Expense_Ledger_Template.xls',
    sheetName: 'Income & Expense',
    headers: [
      'Date (G.C.)',
      'Ethiopian Month',
      'Type (Income / Expense)',
      'Category',
      'Description / Title',
      'Account Name',
      'Reference / Voucher No',
      'Paid By / Paid To',
      'Income (ETB)',
      'Expense (ETB)',
      'Notes',
    ],
    sampleRows: [
      [
        '2026-12-15',
        'Muddee 2019',
        'Income',
        'Tuition Fee',
        'Grade 1–4 Monthly Fee Batch',
        'CBE School Tuition Account',
        'RV-2019-041',
        'Parents (Batch)',
        45600,
        0,
        'Verified bank slips',
      ],
      [
        '2026-12-16',
        'Muddee 2019',
        'Expense',
        'Teaching Supplies',
        'Chalk, Whiteboard Markers & A4 Paper',
        'Cashier Petty Cash',
        'PV-2019-018',
        'Burayu Stationery PLC',
        0,
        6400,
        'Receipt #4412 attached',
      ],
    ],
  },
  {
    id: 'monthly_school_gdp',
    titleEn: 'Monthly School GDP & Financial Statement',
    titleOm: 'Gabaasa GDP Ji’aa fi Bu’aa Mana Barumsaa',
    descriptionEn:
      'Monthly gross turnover (Tuition + Other Income), operating expense, net surplus, and profit margin across Ethiopian calendar months.',
    descriptionOm:
      'Galii waliigalaa (GDP Mana Barumsaa), baasii, bu’aa qulqulluu fi guddina ji’a ji’aan kan ittiin shallagamu.',
    filename: 'Gefersa_Monthly_School_GDP_Template.xls',
    sheetName: 'Monthly School GDP',
    headers: [
      'Ethiopian Month',
      'Ethiopian Year',
      'Tuition Revenue (ETB)',
      'Other Income (ETB)',
      'Gross School GDP / Revenue (ETB)',
      'Total Expenses (ETB)',
      'Net Surplus / Deficit (ETB)',
      'Margin (%)',
      'Remarks',
    ],
    sampleRows: [
      ['Fulbaana', 2019, 145000, 18000, 163000, 98000, 65000, '39.9%', 'Opening semester enrollment'],
      ['Onkololeessa', 2019, 152000, 12000, 164000, 101000, 63000, '38.4%', 'Regular monthly cycle'],
      ['Sadaasa', 2019, 160500, 15500, 176000, 104000, 72000, '40.9%', 'Growth +7.3% MoM'],
    ],
  },
  {
    id: 'bulk_fee_invoice',
    titleEn: 'Bulk Student Fee Billing & Reminder Sheet',
    titleOm: 'Template Kaffaltii Barattootaa (Bulk Invoice)',
    descriptionEn:
      'Use at the start of each month or semester to plan expected class fees by student and track remaining balances.',
    descriptionOm:
      'Jalqaba ji’aa ykn simisteeraatti kaffaltii barattoota hunda kutaa isaaniitiin qopheessuuf.',
    filename: 'Gefersa_Bulk_Fee_Billing_Template.xls',
    sheetName: 'Bulk Billing',
    headers: [
      'Roll No',
      'Student Name',
      'Grade',
      'Parent Name',
      'Parent Phone',
      'Billing Month',
      'Semester',
      'Academic Year',
      'Expected Fee (ETB)',
      'Paid Amount (ETB)',
      'Balance Due (ETB)',
      'Preferred Bank',
    ],
    sampleRows: [
      [
        'KG1-001',
        'Sifan Abera Tesfaye',
        'KG-1',
        'Abera Tesfaye',
        '0911456789',
        'Amajjii (Tir)',
        'Semester 1',
        '2019 E.C.',
        1600,
        1600,
        0,
        'Telebirr',
      ],
      [
        'G5-012',
        'Dawit Kenea Olana',
        'Grade 5',
        'Kenea Olana',
        '0922334455',
        'Amajjii (Tir)',
        'Semester 1',
        '2019 E.C.',
        2200,
        1000,
        1200,
        'CBE',
      ],
    ],
  },
  {
    id: 'staff_expense_payroll',
    titleEn: 'Staff Payroll & Operational Expense Sheet',
    titleOm: 'Template Mindaa Hojjettootaa fi Baasii Dhaabbataa',
    descriptionEn:
      'Monthly teacher and staff salary disbursement, allowances, deductions, net pay, and bank transfer reference.',
    descriptionOm:
      'Kaffaltii mindaa barsiisotaa fi hojjettootaa, baasii dabalataa fi lakkoofsa baankii itti galmaa’u.',
    filename: 'Gefersa_Staff_Payroll_Template.xls',
    sheetName: 'Payroll & Expenses',
    headers: [
      'Staff Name',
      'Role / Department',
      'Ethiopian Month',
      'Base Salary (ETB)',
      'Allowance (ETB)',
      'Deduction / Tax (ETB)',
      'Net Paid (ETB)',
      'Bank / Account',
      'Transfer Ref',
      'Payment Date',
    ],
    sampleRows: [
      [
        'Tolosa Merga',
        'Grade 6 Mathematics Teacher',
        'Muddee 2019',
        11500,
        1000,
        1420,
        11080,
        'CBE 100055443322',
        'SAL-2019-04-01',
        '2026-12-17',
      ],
    ],
  },
];

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function downloadExcelWorkbook(params: {
  filename: string;
  sheetName: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}) {
  const { filename, sheetName, title, subtitle, headers, rows } = params;
  const headerCells = headers
    .map(
      (h) =>
        `<th style="background-color:#0b3936;color:#ffffff;font-weight:bold;padding:8px 10px;border:1px solid #cbd5e1;text-align:left;">${escapeHtml(h)}</th>`
    )
    .join('');

  const bodyRows = rows
    .map((row, idx) => {
      const bg = idx % 2 === 1 ? '#f8fbf9' : '#ffffff';
      const cells = row
        .map((cell) => {
          const isNum = typeof cell === 'number';
          return `<td style="background-color:${bg};padding:6px 10px;border:1px solid #e2e8f0;text-align:${isNum ? 'right' : 'left'};">${escapeHtml(cell)}</td>`;
        })
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="UTF-8" />
  <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>${escapeHtml(
    sheetName.slice(0, 31)
  )}</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
</head>
<body>
  <table style="border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:11pt;">
    <tr>
      <td colspan="${headers.length}" style="font-size:14pt;font-weight:bold;color:#0b3936;padding:8px 10px;">
        ${escapeHtml(title)}
      </td>
    </tr>
    ${
      subtitle
        ? `<tr><td colspan="${headers.length}" style="font-size:10pt;color:#475569;padding:0 10px 8px 10px;">${escapeHtml(subtitle)}</td></tr>`
        : ''
    }
    <tr>${headerCells}</tr>
    ${bodyRows}
  </table>
</body>
</html>`;

  const blob = new Blob([`\uFEFF${html}`], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.xls') ? filename : `${filename}.xls`;
  link.click();
  URL.revokeObjectURL(url);
}
