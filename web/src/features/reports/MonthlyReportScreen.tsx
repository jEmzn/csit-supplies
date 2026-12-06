"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { currentBangkokYearMonth, shiftMonth, THAI_MONTHS_FULL, toBuddhistYear } from "@/lib/date";
import { Button } from "@/components/ui/Button";
import { CardSection, PageHeader } from "@/components/ui/Card";
import { SelectField } from "@/components/ui/Field";
import { ErrorState, Spinner } from "@/components/ui/Feedback";
import { MonthlyReportView } from "./MonthlyReportView";

/** S-09 รายงานรายเดือน: เลือกเดือน/ปี (แสดง พ.ศ. ส่ง ค.ศ.) */
export function MonthlyReportScreen() {
  const [{ year, month }, setYm] = useState(() => currentBangkokYearMonth());
  const nowYear = currentBangkokYearMonth().year;
  const startYear = Math.min(nowYear - 3, year);
  const endYear = Math.max(nowYear + 1, year);
  const years: number[] = [];
  for (let y = endYear; y >= startYear; y--) years.push(y);

  const q = useQuery({ queryKey: ["reports", "monthly", year, month], queryFn: () => api.monthlyReport(year, month), placeholderData: (p) => p });

  return (
    <div>
      <PageHeader title="รายงานรายเดือน" subtitle="ยอดคงเหลือรายเดือนและรายการเบิก" />
      <CardSection className="mb-5">
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end" data-testid="month-picker">
          <Button variant="secondary" className="order-2 sm:order-none" onClick={() => setYm((s) => shiftMonth(s.year, s.month, -1))} aria-label="เดือนก่อนหน้า" data-testid="month-prev">
            &#9664; เดือนก่อน
          </Button>
          <SelectField label="เดือน" value={month} onChange={(e) => setYm((s) => ({ ...s, month: Number(e.target.value) }))} data-testid="month-select" id="month-select" wrapperClassName="order-1 sm:order-none sm:min-w-40">
            {THAI_MONTHS_FULL.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </SelectField>
          <SelectField label="ปี (พ.ศ.)" value={year} onChange={(e) => setYm((s) => ({ ...s, year: Number(e.target.value) }))} data-testid="year-select" id="year-select" wrapperClassName="order-1 sm:order-none sm:min-w-32">
            {years.map((y) => (
              <option key={y} value={y}>
                {toBuddhistYear(y)}
              </option>
            ))}
          </SelectField>
          <Button variant="secondary" className="order-3 sm:order-none" onClick={() => setYm((s) => shiftMonth(s.year, s.month, 1))} aria-label="เดือนถัดไป" data-testid="month-next">
            เดือนถัดไป &#9654;
          </Button>
        </div>
      </CardSection>

      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.data && <MonthlyReportView report={q.data} />}
    </div>
  );
}
