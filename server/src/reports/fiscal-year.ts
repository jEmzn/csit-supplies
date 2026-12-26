import { bangkokDate, bangkokParts } from '../common/time/bangkok';

/**
 * ปีงบประมาณของราชการไทย: 1 ต.ค. ถึง 30 ก.ย. (เวลาไทย)
 * ระบบเก็บเป็นปี ค.ศ. ที่ปีงบสิ้นสุด เช่น 2027 = ปีงบ พ.ศ. 2570 (1 ต.ค. 2569 – 30 ก.ย. 2570)
 */
export function fiscalYearOf(date: Date): number {
  const { year, month } = bangkokParts(date);
  return month >= 10 ? year + 1 : year;
}

/** [start, end) ของปีงบประมาณ */
export function fiscalYearRange(fiscalYear: number): { start: Date; end: Date } {
  return { start: bangkokDate(fiscalYear - 1, 10, 1), end: bangkokDate(fiscalYear, 10, 1) };
}

/** 12 เดือนของปีงบ เรียง ต.ค. → ก.ย. */
export function fiscalYearMonths(fiscalYear: number): { year: number; month: number }[] {
  return Array.from({ length: 12 }, (_, i) => {
    const month = ((9 + i) % 12) + 1;
    return { year: month >= 10 ? fiscalYear - 1 : fiscalYear, month };
  });
}

/** ปัดเป็นทศนิยม 2 ตำแหน่ง (บาท.สตางค์) */
export const roundBaht = (value: number) => Math.round(value * 100) / 100;
