import { currentBangkokYearMonth, toBuddhistYear } from "./date";

/**
 * ปีงบประมาณ 1 ต.ค. – 30 ก.ย. API ใช้ปี ค.ศ. ที่ปีงบสิ้นสุด (2027 = ปีงบ พ.ศ. 2570)
 */
export function currentFiscalYear(now: Date = new Date()): number {
  const { year, month } = currentBangkokYearMonth(now);
  return month >= 10 ? year + 1 : year;
}

export const fiscalYearLabel = (fiscalYear: number) => `ปีงบประมาณ ${toBuddhistYear(fiscalYear)}`;

/** Calendar year of `month` (1–12) inside the fiscal year. */
export const calendarYearOf = (fiscalYear: number, month: number) => (month >= 10 ? fiscalYear - 1 : fiscalYear);

/** Months of a fiscal year in order ต.ค. → ก.ย. */
export const FISCAL_MONTHS = [10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

const baht = new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatBaht = (value: number) => `${baht.format(value)} บาท`;
export const formatBahtShort = (value: number) =>
  new Intl.NumberFormat("th-TH", { maximumFractionDigits: 0 }).format(Math.round(value));
