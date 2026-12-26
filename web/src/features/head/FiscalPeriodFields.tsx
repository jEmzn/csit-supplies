"use client";

import { SelectField } from "@/components/patterns/FormFields";
import { DASHBOARD_TEXT } from "@/constants/dashboard";
import { THAI_MONTHS_FULL, toBuddhistYear } from "@/lib/date";
import { calendarYearOf, currentFiscalYear, FISCAL_MONTHS } from "@/lib/fiscal-year";

/** ปีงบที่เลือกได้: ปีงบปัจจุบันย้อนหลัง 3 ปี */
export function fiscalYearOptions(now: Date = new Date()): number[] {
  const current = currentFiscalYear(now);
  return [current, current - 1, current - 2, current - 3];
}

export function FiscalYearField({ value, onChange }: { value: number; onChange: (fiscalYear: number) => void }) {
  return (
    <SelectField label={DASHBOARD_TEXT.fiscalYear} value={value} onValueChange={(v) => onChange(Number(v))} data-testid="fiscal-year-select">
      {fiscalYearOptions().map((fy) => <option key={fy} value={fy}>{toBuddhistYear(fy)}</option>)}
    </SelectField>
  );
}

/** "" = ทั้งปีงบ, otherwise month 1–12 inside the fiscal year */
export function FiscalMonthField({ fiscalYear, value, onChange }: { fiscalYear: number; value: number | null; onChange: (month: number | null) => void }) {
  return (
    <SelectField label={DASHBOARD_TEXT.period} value={value ?? ""} onValueChange={(v) => onChange(v ? Number(v) : null)} data-testid="fiscal-month-select">
      <option value="">{DASHBOARD_TEXT.wholeYear}</option>
      {FISCAL_MONTHS.map((m) => (
        <option key={m} value={m}>{`${THAI_MONTHS_FULL[m - 1]} ${toBuddhistYear(calendarYearOf(fiscalYear, m))}`}</option>
      ))}
    </SelectField>
  );
}
