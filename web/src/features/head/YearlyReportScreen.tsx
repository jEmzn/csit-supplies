"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { api } from "@/api/endpoints";
import type { YearlyReport } from "@/api/types";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { TableViewport } from "@/components/patterns/TableViewport";
import { Button } from "@/components/ui/shadcn/button";
import { COMMON_TEXT } from "@/constants/common";
import { DASHBOARD_TEXT } from "@/constants/dashboard";
import { downloadCsv } from "@/lib/csv";
import { THAI_MONTHS_FULL, toBuddhistYear } from "@/lib/date";
import { currentFiscalYear, fiscalYearLabel, formatBaht } from "@/lib/fiscal-year";
import { cn } from "@/lib/cn";
import { FiscalYearField } from "./FiscalPeriodFields";
import { FUND_SOURCE_LABEL } from "@/constants/status-labels";

const qty = new Intl.NumberFormat("th-TH");
const money = new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const monthName = (m: { year: number; month: number }) => `${THAI_MONTHS_FULL[m.month - 1]} ${toBuddhistYear(m.year)}`;

export function yearlyReportCsv(report: YearlyReport): (string | number | null)[][] {
  const label = fiscalYearLabel(report.fiscalYear);
  return [
    [DASHBOARD_TEXT.yearlyTitle, label],
    [DASHBOARD_TEXT.budgetAmount, report.budget?.toFixed(2) ?? "", DASHBOARD_TEXT.spent, report.totalIssuedValue.toFixed(2), DASHBOARD_TEXT.remaining, report.remainingBudget?.toFixed(2) ?? ""],
    [],
    [DASHBOARD_TEXT.fundSource, DASHBOARD_TEXT.budgetAmount, DASHBOARD_TEXT.spent, DASHBOARD_TEXT.remaining],
    ...report.funds.map((f) => [FUND_SOURCE_LABEL[f.fundSource], f.budget?.toFixed(2) ?? "", f.spent.toFixed(2), f.remaining?.toFixed(2) ?? ""]),
    ...(report.unspecifiedFundValue > 0 ? [[DASHBOARD_TEXT.noFundSource, "", report.unspecifiedFundValue.toFixed(2), ""]] : []),
    [],
    [DASHBOARD_TEXT.monthTotals],
    [DASHBOARD_TEXT.month, DASHBOARD_TEXT.requisitionCount, DASHBOARD_TEXT.issuedQuantity, DASHBOARD_TEXT.issuedValue],
    ...report.months.map((m) => [monthName(m), m.requisitionCount, m.issuedQuantity, m.issuedValue.toFixed(2)]),
    [],
    [DASHBOARD_TEXT.materialTotals],
    [COMMON_TEXT.code, COMMON_TEXT.materialName, COMMON_TEXT.unit, DASHBOARD_TEXT.carriedOver, DASHBOARD_TEXT.received, DASHBOARD_TEXT.issued, DASHBOARD_TEXT.closing, DASHBOARD_TEXT.unitPrice, DASHBOARD_TEXT.issuedValue],
    ...report.summary.map((r) => [r.materialCode, r.materialName, r.unit, r.carriedOver, r.received, r.issued, r.closing, r.unitPrice.toFixed(2), r.issuedValue.toFixed(2)]),
  ];
}

/** S-13 รายงานรายปีงบประมาณ (หัวหน้าภาควิชา) พร้อมดาวน์โหลด CSV */
export function YearlyReportScreen() {
  const [fiscalYear, setFiscalYear] = useState(() => currentFiscalYear());
  const q = useQuery({ queryKey: ["reports", "yearly", fiscalYear], queryFn: () => api.yearlyReport(fiscalYear) });
  const label = fiscalYearLabel(fiscalYear);

  return (
    <div className="grid gap-4">
      <PageHeader title={DASHBOARD_TEXT.yearlyTitle} />
      <CardSection>
        <div className="grid items-end gap-3 lg:grid-cols-[10rem_minmax(0,1fr)_auto]">
          <FiscalYearField value={fiscalYear} onChange={setFiscalYear} />
          {q.data ? (
            <dl className="grid gap-2 text-sm sm:grid-cols-3" data-testid="yearly-totals">
              <div><dt className="text-muted">{DASHBOARD_TEXT.budgetAmount}</dt><dd className="font-semibold tabular-nums">{q.data.budget === null ? "-" : formatBaht(q.data.budget)}</dd></div>
              <div><dt className="text-muted">{DASHBOARD_TEXT.spent}</dt><dd className="font-semibold tabular-nums">{formatBaht(q.data.totalIssuedValue)}</dd></div>
              <div>
                <dt className="text-muted">{q.data.remainingBudget !== null && q.data.remainingBudget < 0 ? DASHBOARD_TEXT.overBudget : DASHBOARD_TEXT.remaining}</dt>
                <dd className={cn("font-semibold tabular-nums", q.data.remainingBudget !== null && q.data.remainingBudget < 0 && "text-danger-700")}>
                  {q.data.remainingBudget === null ? "-" : formatBaht(Math.abs(q.data.remainingBudget))}
                </dd>
              </div>
            </dl>
          ) : <span />}
          <Button variant="outline" disabled={!q.data} title={DASHBOARD_TEXT.downloadHint} data-testid="yearly-download"
            onClick={() => q.data && downloadCsv(`yearly-report-${toBuddhistYear(fiscalYear)}.csv`, yearlyReportCsv(q.data))}>
            <Download aria-hidden />
            {DASHBOARD_TEXT.download}
          </Button>
        </div>
        {q.data && (
          <ul className="mt-3 grid gap-x-8 gap-y-2 border-t border-line pt-3 text-sm lg:grid-cols-2" data-testid="yearly-funds">
            {q.data.funds.map((f) => (
              <li key={f.fundSource} className="flex flex-wrap justify-between gap-x-3" data-testid={`yearly-fund-${f.fundSource}`}>
                <span className="font-semibold">{FUND_SOURCE_LABEL[f.fundSource]}</span>
                <span className="tabular-nums">
                  {DASHBOARD_TEXT.spent} {formatBaht(f.spent)} / {DASHBOARD_TEXT.budgetAmount} {f.budget === null ? DASHBOARD_TEXT.unknownBudget : formatBaht(f.budget)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardSection>
      {q.isLoading ? (
        <LoadingState />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.data ? (
        <>
          <CardSection title={`${DASHBOARD_TEXT.monthTotals} · ${label}`} className="min-w-0">
            <TableViewport label={DASHBOARD_TEXT.monthTotals} className="min-h-0 flex-none overscroll-auto">
              <table className="rtable" data-testid="yearly-months">
                <thead>
                  <tr>
                    <th>{DASHBOARD_TEXT.month}</th>
                    <th className="num">{DASHBOARD_TEXT.requisitionCount}</th>
                    <th className="num">{DASHBOARD_TEXT.issuedQuantity}</th>
                    <th className="num">{DASHBOARD_TEXT.issuedValue}</th>
                  </tr>
                </thead>
                <tbody>
                  {q.data.months.map((m) => (
                    <tr key={`${m.year}-${m.month}`} data-testid="yearly-month-row">
                      <td data-label={DASHBOARD_TEXT.month}>{monthName(m)}</td>
                      <td className="num" data-label={DASHBOARD_TEXT.requisitionCount}>{qty.format(m.requisitionCount)}</td>
                      <td className="num" data-label={DASHBOARD_TEXT.issuedQuantity}>{qty.format(m.issuedQuantity)}</td>
                      <td className="num" data-label={DASHBOARD_TEXT.issuedValue}>{money.format(m.issuedValue)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td data-label={DASHBOARD_TEXT.month}>{DASHBOARD_TEXT.total}</td>
                    <td className="num" data-label={DASHBOARD_TEXT.requisitionCount}>{qty.format(q.data.months.reduce((s, m) => s + m.requisitionCount, 0))}</td>
                    <td className="num" data-label={DASHBOARD_TEXT.issuedQuantity}>{qty.format(q.data.months.reduce((s, m) => s + m.issuedQuantity, 0))}</td>
                    <td className="num" data-label={DASHBOARD_TEXT.issuedValue} data-testid="yearly-total-value">{money.format(q.data.totalIssuedValue)}</td>
                  </tr>
                </tbody>
              </table>
            </TableViewport>
          </CardSection>
          <CardSection title={`${DASHBOARD_TEXT.materialTotals} · ${label}`} className="min-w-0">
            {q.data.summary.length === 0 ? <EmptyState title={DASHBOARD_TEXT.noBreakdown} /> : (
              <TableViewport label={DASHBOARD_TEXT.materialTotals} className="min-h-0 flex-none overscroll-auto">
                <table className="rtable" data-testid="yearly-materials">
                  <thead>
                    <tr>
                      <th>{COMMON_TEXT.code}</th>
                      <th>{COMMON_TEXT.materialName}</th>
                      <th>{COMMON_TEXT.unit}</th>
                      <th className="num">{DASHBOARD_TEXT.carriedOver}</th>
                      <th className="num">{DASHBOARD_TEXT.received}</th>
                      <th className="num">{DASHBOARD_TEXT.issued}</th>
                      <th className="num">{DASHBOARD_TEXT.closing}</th>
                      <th className="num">{DASHBOARD_TEXT.unitPrice}</th>
                      <th className="num">{DASHBOARD_TEXT.issuedValue}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {q.data.summary.map((r) => (
                      <tr key={r.materialId} data-testid="yearly-material-row" data-code={r.materialCode}>
                        <td data-label={COMMON_TEXT.code}>{r.materialCode}</td>
                        <td data-label={COMMON_TEXT.materialName} className="font-semibold">{r.materialName}</td>
                        <td data-label={COMMON_TEXT.unit}>{r.unit}</td>
                        <td className="num" data-label={DASHBOARD_TEXT.carriedOver}>{qty.format(r.carriedOver)}</td>
                        <td className="num" data-label={DASHBOARD_TEXT.received}>{qty.format(r.received)}</td>
                        <td className="num" data-label={DASHBOARD_TEXT.issued}>{qty.format(r.issued)}</td>
                        <td className="num" data-label={DASHBOARD_TEXT.closing}>{qty.format(r.closing)}</td>
                        <td className="num" data-label={DASHBOARD_TEXT.unitPrice}>{money.format(r.unitPrice)}</td>
                        <td className="num" data-label={DASHBOARD_TEXT.issuedValue}>{money.format(r.issuedValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableViewport>
            )}
          </CardSection>
        </>
      ) : null}
    </div>
  );
}
