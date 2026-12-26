"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REPORTS_TEXT } from "@/constants/reports";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronDown, Download, ChevronLeft, ChevronRight, ClipboardList, Maximize2, Minimize2, Table2 } from "lucide-react";
import { api } from "@/api/endpoints";
import { useAuth } from "@/providers/AuthProvider";
import { currentBangkokYearMonth, formatThaiMonthYear, shiftMonth, THAI_MONTHS_FULL, toBuddhistYear } from "@/lib/date";
import { Button } from "@/components/ui/shadcn/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/shadcn/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/shadcn/popover";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { SelectField } from "@/components/patterns/FormFields";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { TableViewport } from "@/components/patterns/TableViewport";
import { cn } from "@/lib/cn";
import { MonthlyReportOverview, MonthlyReportStats } from "./MonthlyReportOverview";
import { MonthlyReportView, monthlyReportCsv, type ReportMode } from "./MonthlyReportView";
import { downloadCsv } from "@/lib/csv";

const REPORT_MODES = [
  { value: "summary", label: REPORTS_TEXT.summary, icon: Table2 },
  { value: "requisitions", label: REPORTS_TEXT.requisitions, icon: ClipboardList },
] as const;

/** S-09 รายงานวัสดุรายเดือน: เลือกเดือน/ปี (แสดง พ.ศ. ส่ง ค.ศ.) */
export function MonthlyReportScreen() {
  const [{ year, month }, setYm] = useState(() => currentBangkokYearMonth());
  const [mode, setMode] = useState<ReportMode>("summary");
  const canOpenRequisition = useAuth().user?.role === "OFFICER";
  const [expanded, setExpanded] = useState<"chart" | "table" | null>(null);
  const nowYear = currentBangkokYearMonth().year;
  const startYear = Math.min(nowYear - 3, year);
  const endYear = Math.max(nowYear + 1, year);
  const years: number[] = [];
  for (let y = endYear; y >= startYear; y--) years.push(y);

  const q = useQuery({ queryKey: ["reports", "monthly", year, month], queryFn: () => api.monthlyReport(year, month) });
  const chartExpanded = expanded === "chart";
  const tableExpanded = expanded === "table";
  const fallback = q.isLoading ? <LoadingState /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null;

  const periodPicker = (
    <div className={cn("ml-auto flex shrink-0", expanded ? "items-center" : "self-stretch")} data-testid="month-picker">
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className={cn(
              "gap-2 px-2.5 sm:px-3",
              expanded ? "min-h-8 border-line" : "rounded-lg border-line bg-surface shadow-card @min-[45rem]/officer:min-w-36",
            )}
            data-testid="period-select"
            aria-label={`${REPORTS_TEXT.choosePeriod} ${formatThaiMonthYear(year, month)}`}
          >
            <CalendarDays aria-hidden />
            {formatThaiMonthYear(year, month)}
            <ChevronDown aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-96 p-2 sm:p-3" aria-label={REPORTS_TEXT.choosePeriod}>
          <div className="grid grid-cols-[auto_minmax(0,1fr)_5rem_auto] items-end gap-1 sm:grid-cols-[auto_minmax(0,1fr)_6rem_auto] sm:gap-2">
            <Button variant="ghost" size="icon" className="h-11 w-8 text-primary" onClick={() => setYm((s) => shiftMonth(s.year, s.month, -1))} aria-label={COMMON_TEXT.previousMonth} data-testid="month-prev">
              <ChevronLeft aria-hidden />
            </Button>
            <SelectField label={REPORTS_TEXT.month} value={month} onValueChange={(value) => setYm((s) => ({ ...s, month: Number(value) }))} data-testid="month-select">
              {THAI_MONTHS_FULL.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
            </SelectField>
            <SelectField label={REPORTS_TEXT.buddhistYear} value={year} onValueChange={(value) => setYm((s) => ({ ...s, year: Number(value) }))} data-testid="year-select">
              {years.map((y) => <option key={y} value={y}>{toBuddhistYear(y)}</option>)}
            </SelectField>
            <Button variant="ghost" size="icon" className="h-11 w-8 text-primary" onClick={() => setYm((s) => shiftMonth(s.year, s.month, 1))} aria-label={COMMON_TEXT.nextMonth} data-testid="month-next">
              <ChevronRight aria-hidden />
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 sm:gap-4">
      <PageHeader title={COMMON_TEXT.monthlyReport} />
      {!expanded && (
        <div className="flex shrink-0 flex-col gap-2 @min-[45rem]/officer:flex-row @min-[45rem]/officer:items-stretch @min-[45rem]/officer:gap-3">
          <MonthlyReportStats report={q.data} />
          {periodPicker}
        </div>
      )}

      {!tableExpanded && (q.data || chartExpanded) && (
        <MonthlyReportOverview
          report={q.data}
          expanded={chartExpanded}
          fallback={fallback}
          actions={
            <>
              {chartExpanded && periodPicker}
              <ReportSizeButton
                expanded={chartExpanded}
                label={chartExpanded ? REPORTS_TEXT.collapseChart : REPORTS_TEXT.expandChart}
                controls="monthly-report-chart"
                onClick={() => setExpanded(chartExpanded ? null : "chart")}
              />
            </>
          }
        />
      )}

      {!chartExpanded && (
        <CardSection className="flex min-h-0 min-w-0 flex-1 flex-col gap-0 overflow-hidden p-2.5 sm:p-3">
          <Tabs
            id="monthly-report-table"
            value={mode}
            onValueChange={(value) => {
              if (value === "summary" || value === "requisitions") setMode(value);
            }}
            className="flex min-h-0 min-w-0 flex-1 flex-col"
          >
            <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
              <TabsList aria-label={REPORTS_TEXT.reportView} className="mx-0 rounded-md border-0 bg-primary-50 p-1">
                {REPORT_MODES.map(({ value, label, icon: Icon }) => (
                  <TabsTrigger
                    key={value}
                    value={value}
                    className="inline-flex min-h-8 items-center justify-center gap-1.5 rounded-sm border-0 px-2 py-1 text-sm sm:px-3 data-[state=active]:bg-surface data-[state=active]:shadow-card"
                  >
                    <Icon className="size-4" aria-hidden />
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
              <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
                {tableExpanded && periodPicker}
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-primary"
                  disabled={!q.data}
                  title={REPORTS_TEXT.downloadHint}
                  data-testid="report-download"
                  onClick={() => q.data && downloadCsv(`monthly-report-${toBuddhistYear(year)}-${String(month).padStart(2, "0")}-${mode}.csv`, monthlyReportCsv(q.data, mode))}
                >
                  <Download aria-hidden />
                  {REPORTS_TEXT.download}
                </Button>
                <ReportSizeButton
                  expanded={tableExpanded}
                  label={tableExpanded ? REPORTS_TEXT.collapseReport : REPORTS_TEXT.expandReport}
                  controls="monthly-report-table"
                  onClick={() => setExpanded(tableExpanded ? null : "table")}
                />
              </div>
            </div>

            {REPORT_MODES.map(({ value, label }) => (
              <TabsContent key={value} value={value} className="min-h-0 min-w-0 flex-1 flex-col data-[state=active]:flex">
                {mode === value && (
                  <TableViewport label={label} key={`${year}-${month}`} className="flex min-h-0 flex-col md:[&_td]:py-2 md:[&_th]:py-2">
                    {fallback ?? (q.data && <MonthlyReportView report={q.data} mode={value} canOpenRequisition={canOpenRequisition} />)}
                  </TableViewport>
                )}
              </TabsContent>
            ))}
          </Tabs>
        </CardSection>
      )}
    </div>
  );
}

function ReportSizeButton({ expanded, label, controls, onClick }: {
  expanded: boolean;
  label: string;
  controls: string;
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-8 text-primary"
      aria-label={label}
      title={label}
      aria-expanded={expanded}
      aria-controls={controls}
      onClick={onClick}
    >
      {expanded ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
    </Button>
  );
}
