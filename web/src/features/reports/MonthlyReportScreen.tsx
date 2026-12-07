"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REPORTS_TEXT } from "@/constants/reports";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "@/api/endpoints";
import { currentBangkokYearMonth, shiftMonth, THAI_MONTHS_FULL, toBuddhistYear } from "@/lib/date";
import { Button } from "@/components/ui/shadcn/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/shadcn/tabs";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { SelectField } from "@/components/patterns/FormFields";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { TableViewport } from "@/components/patterns/TableViewport";
import { MonthlyReportView, type ReportMode } from "./MonthlyReportView";

const REPORT_MODES = [
  { value: "summary", label: REPORTS_TEXT.summary },
  { value: "requisitions", label: REPORTS_TEXT.requisitions },
] as const;

/** S-09 รายงานรายเดือน: เลือกเดือน/ปี (แสดง พ.ศ. ส่ง ค.ศ.) */
export function MonthlyReportScreen() {
  const [{ year, month }, setYm] = useState(() => currentBangkokYearMonth());
  const [mode, setMode] = useState<ReportMode>("summary");
  const nowYear = currentBangkokYearMonth().year;
  const startYear = Math.min(nowYear - 3, year);
  const endYear = Math.max(nowYear + 1, year);
  const years: number[] = [];
  for (let y = endYear; y >= startYear; y--) years.push(y);

  const q = useQuery({ queryKey: ["reports", "monthly", year, month], queryFn: () => api.monthlyReport(year, month), placeholderData: (p) => p });

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PageHeader title={COMMON_TEXT.monthlyReport} />
      <CardSection className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Tabs
          value={mode}
          onValueChange={(value) => {
            if (value === "summary" || value === "requisitions") setMode(value);
          }}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          <div className="mb-4 flex shrink-0 flex-wrap items-center gap-2.5" data-testid="month-picker">
            <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
              <div className="flex shrink-0 items-center gap-1">
                <Button variant="outline" size="icon" className="size-9 sm:size-11" onClick={() => setYm((s) => shiftMonth(s.year, s.month, -1))} aria-label={COMMON_TEXT.previousMonth} data-testid="month-prev">
                  <ChevronLeft aria-hidden />
                </Button>
                <Button variant="outline" size="icon" className="size-9 sm:size-11" onClick={() => setYm((s) => shiftMonth(s.year, s.month, 1))} aria-label={COMMON_TEXT.nextMonth} data-testid="month-next">
                  <ChevronRight aria-hidden />
                </Button>
              </div>
              <SelectField label={REPORTS_TEXT.month} hideLabel value={month} onValueChange={(value) => setYm((s) => ({ ...s, month: Number(value) }))} data-testid="month-select" wrapperClassName="min-w-0 flex-1 sm:min-w-32">
                {THAI_MONTHS_FULL.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
              </SelectField>
              <SelectField label={REPORTS_TEXT.buddhistYear} hideLabel value={year} onValueChange={(value) => setYm((s) => ({ ...s, year: Number(value) }))} data-testid="year-select" wrapperClassName="w-22 shrink-0 sm:w-24">
                {years.map((y) => <option key={y} value={y}>{toBuddhistYear(y)}</option>)}
              </SelectField>
            </div>
            <TabsList aria-label={REPORTS_TEXT.reportView} className="mx-0 rounded-md border-0 bg-primary-50 p-1 sm:ml-auto">
              {REPORT_MODES.map(({ value, label }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="min-h-9 rounded-sm border-0 px-3 py-1.5 text-sm data-[state=active]:bg-surface data-[state=active]:shadow-card"
                >
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {REPORT_MODES.map(({ value, label }) => (
            <TabsContent key={value} value={value} className="min-h-0 min-w-0 flex-1 flex-col data-[state=active]:flex">
              {mode === value && (
                <TableViewport label={label} key={`${year}-${month}`}>
                  {q.isLoading ? <LoadingState /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.data && <MonthlyReportView report={q.data} mode={value} />}
                </TableViewport>
              )}
            </TabsContent>
          ))}
        </Tabs>
      </CardSection>
    </div>
  );
}
