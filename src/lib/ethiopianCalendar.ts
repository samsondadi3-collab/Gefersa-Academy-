import type { AppLanguage } from '../types/school';

export interface EthiopianDateParts {
  year: number;
  month: number; // 1..13
  day: number; // 1..30 (or 1..6 for Pagume)
  monthNameOm: string;
  monthNameAm: string;
  dayNameOm: string;
  dayNameEn: string;
  yearMonthKey: string; // e.g. "2019-04"
}

export const ETHIOPIAN_MONTHS: ReadonlyArray<{
  month: number;
  om: string;
  am: string;
}> = [
  { month: 1, om: 'Fulbaana', am: 'Meskerem' },
  { month: 2, om: 'Onkololeessa', am: 'Tikimt' },
  { month: 3, om: 'Sadaasa', am: 'Hidar' },
  { month: 4, om: 'Muddee', am: 'Tahsas' },
  { month: 5, om: 'Amajjii', am: 'Tir' },
  { month: 6, om: 'Guraandhala', am: 'Yekatit' },
  { month: 7, om: 'Bitootessa', am: 'Megabit' },
  { month: 8, om: 'Ebla', am: 'Miyazya' },
  { month: 9, om: 'Caamsaa', am: 'Ginbot' },
  { month: 10, om: 'Waxabajjii', am: 'Sene' },
  { month: 11, om: 'Adoolessa', am: 'Hamle' },
  { month: 12, om: 'Hagayya', am: 'Nehase' },
  { month: 13, om: 'Qaammee', am: 'Pagume' },
];

const WEEKDAYS_OM = [
  'Dilbata',
  'Wiixata',
  'Kibxata',
  'Roobii',
  'Kamisa',
  'Jimaata',
  'Sanbata',
];

const WEEKDAYS_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const ETHIOPIAN_JD_OFFSET = 1723856;

function parseDateParts(input: Date | string): { year: number; month: number; day: number; weekday: number } | null {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return null;
    // Use Africa/Addis_Ababa date parts so calendar flips at Ethiopian midnight
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Addis_Ababa',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = fmt.format(input).split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
    const utcDate = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return { year: parts[0], month: parts[1], day: parts[2], weekday: utcDate.getUTCDay() };
  }
  const clean = String(input).trim().slice(0, 10);
  const match = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return { year, month, day, weekday: utcDate.getUTCDay() };
}

export function toEthiopianDate(input: Date | string = new Date()): EthiopianDateParts {
  const parts = parseDateParts(input) || {
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
    day: new Date().getDate(),
    weekday: new Date().getDay(),
  };

  const { year: gy, month: gm, day: gd, weekday } = parts;
  const a = Math.floor((14 - gm) / 12);
  const y1 = gy + 4800 - a;
  const m1 = gm + 12 * a - 3;
  const jdn =
    gd +
    Math.floor((153 * m1 + 2) / 5) +
    365 * y1 +
    Math.floor(y1 / 4) -
    Math.floor(y1 / 100) +
    Math.floor(y1 / 400) -
    32045;

  const r = (jdn - ETHIOPIAN_JD_OFFSET) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const ethYear =
    4 * Math.floor((jdn - ETHIOPIAN_JD_OFFSET) / 1461) +
    Math.floor(r / 365) -
    Math.floor(r / 1460);
  const ethMonth = Math.floor(n / 30) + 1;
  const ethDay = (n % 30) + 1;
  const meta = ETHIOPIAN_MONTHS[Math.min(12, Math.max(0, ethMonth - 1))];

  return {
    year: ethYear,
    month: ethMonth,
    day: ethDay,
    monthNameOm: meta.om,
    monthNameAm: meta.am,
    dayNameOm: WEEKDAYS_OM[weekday] || 'Wiixata',
    dayNameEn: WEEKDAYS_EN[weekday] || 'Monday',
    yearMonthKey: `${ethYear}-${String(ethMonth).padStart(2, '0')}`,
  };
}

export function formatEthiopianDate(
  input: Date | string = new Date(),
  language: AppLanguage = 'en',
  includeWeekday = false
): string {
  const eth = toEthiopianDate(input);
  const monthLabel = language === 'om' ? eth.monthNameOm : `${eth.monthNameOm} (${eth.monthNameAm})`;
  const suffix = language === 'om' ? 'ALH' : 'E.C.';
  const base = `${monthLabel} ${eth.day}, ${eth.year} ${suffix}`;
  if (!includeWeekday) return base;
  const weekday = language === 'om' ? eth.dayNameOm : eth.dayNameEn;
  return `${weekday}, ${base}`;
}

export interface EthiopianClockInfo {
  ethTimeLabel: string; // e.g. "6:15 Ganamaa"
  standardTimeLabel: string; // e.g. "12:15 PM EAT"
  ethDateLabel: string;
  gregorianDateLabel: string;
  ethParts: EthiopianDateParts;
}

export function getEthiopianClock(
  now: Date = new Date(),
  language: AppLanguage = 'en'
): EthiopianClockInfo {
  const timeFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Addis_Ababa',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const [hStr, mStr, sStr] = timeFmt.format(now).split(':');
  const eatHour24 = Number(hStr) || 0;
  const minute = mStr || '00';
  const second = sStr || '00';

  const ethHour = (eatHour24 + 6) % 12 || 12;
  let periodOm = 'Halkan';
  let periodEn = 'Night';
  if (eatHour24 >= 6 && eatHour24 < 12) {
    periodOm = 'Ganamaa';
    periodEn = 'Morning (ET)';
  } else if (eatHour24 >= 12 && eatHour24 < 18) {
    periodOm = 'Guyyaa';
    periodEn = 'Afternoon (ET)';
  } else if (eatHour24 >= 18 && eatHour24 <= 23) {
    periodOm = 'Galgala';
    periodEn = 'Evening (ET)';
  }

  const stdHour12 = eatHour24 % 12 || 12;
  const amPm = eatHour24 >= 12 ? 'PM' : 'AM';
  const ethParts = toEthiopianDate(now);
  const gregLabel = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Addis_Ababa',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(now);

  return {
    ethTimeLabel: `${ethHour}:${minute}:${second} ${language === 'om' ? periodOm : `${periodOm} · ${periodEn}`}`,
    standardTimeLabel: `${stdHour12}:${minute} ${amPm} EAT`,
    ethDateLabel: formatEthiopianDate(now, language, true),
    gregorianDateLabel: gregLabel,
    ethParts,
  };
}

export function getEthiopianMonthName(monthNum: number, language: AppLanguage = 'en'): string {
  const m = ETHIOPIAN_MONTHS.find((item) => item.month === monthNum);
  if (!m) return `Month ${monthNum}`;
  return language === 'om' ? m.om : `${m.om} (${m.am})`;
}
