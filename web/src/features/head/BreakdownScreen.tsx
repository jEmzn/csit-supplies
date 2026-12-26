"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { api } from "@/api/endpoints";
import type { ReportBreakdown } from "@/api/types";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { TableViewport } from "@/components/patterns/TableViewport";
import { Button } from "@/components/ui/shadcn/button";
import { DASHBOARD_TEXT } from "@/constants/dashboard";
import { downloadCsv } from "@/lib/csv";
import { THAI_MONTHS_FULL, toBuddhistYear } from "@/lib/date";
import { calendarYearOf, currentFiscalYear, fiscalYearLabel } from "@/lib/fiscal-year";
import { FiscalMonthField, FiscalYearField } from "./FiscalPeriodFields";
import { RequesterDetailDialog } from "./RequesterDetailDialog";
import { FUND_SOURCE_LABEL } from "@/constants/status-labels";

const qty = new Intl.NumberFormat("th-TH");
const money = new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Row = { key: string; name: string; requesterId?: number; stateBudgetValue: number; revenueValue: number; requisitionCount: number; issuedQuantity: number; issuedValue: number };

function periodLabel(fiscalYear: number, month: number | null) {
  return month ? `${THAI_MONTHS_FULL[month - 1]} ${toBuddhistYear(calendarYearOf(fiscalYear, month))}` : fiscalYearLabel(fiscalYear);
}

/** S-12 การเบิกแยกตามผู้เบิกและสถานที่ (หัวหน้าภาควิชา) */
export function BreakdownScreen() {
  const [fiscalYear, setFiscalYear] = useState(() => currentFiscalYear());
  const [month, setMonth] = useState<number | null>(null);
  const [selected, setSelected] = useState<{ id: number; name: string } | null>(null);
  const q = useQuery({
    queryKey: ["reports", "breakdown", fiscalYear, month],
    queryFn: () => api.reportBreakdown(fiscalYear, month),
  });
  const period = periodLabel(fiscalYear, month);
  const requesters: Row[] = q.data?.byRequester.map((r) => ({ key: String(r.requesterId), name: r.requesterName, ...r })) ?? [];
  const locations: Row[] = q.data?.byLocation.map((r) => ({ key: `${r.type}:${r.location}`, name: r.location, ...r })) ?? [];
  const categories: Row[] = q.data?.byCategory.map((r) => ({ key: String(r.categoryId), name: r.categoryName, ...r })) ?? [];
  const funds: Row[] = q.data?.byFund.map((r) => ({ key: r.fundSource ?? "NONE", name: r.fundSource ? FUND_SOURCE_LABEL[r.fundSource] : DASHBOARD_TEXT.noFundSource, ...r })) ?? [];

  function download(data: ReportBreakdown) {
    const header = [DASHBOARD_TEXT.requisitionCount, DASHBOARD_TEXT.issuedQuantity, DASHBOARD_TEXT.issuedValue, FUND_SOURCE_LABEL.STATE_BUDGET, FUND_SOURCE_LABEL.REVENUE];
    const values = (r: { requisitionCount: number; issuedQuantity: number; issuedValue: number; stateBudgetValue: number; revenueValue: number }) =>
      [r.requisitionCount, r.issuedQuantity, r.issuedValue.toFixed(2), r.stateBudgetValue.toFixed(2), r.revenueValue.toFixed(2)];
    downloadCsv(`breakdown-${toBuddhistYear(fiscalYear)}${month ? `-${String(month).padStart(2, "0")}` : ""}.csv`, [
      [DASHBOARD_TEXT.breakdownTitle, period],
      [],
      [DASHBOARD_TEXT.fundSource, DASHBOARD_TEXT.requisitionCount, DASHBOARD_TEXT.issuedQuantity, DASHBOARD_TEXT.issuedValue],
      ...data.byFund.map((r) => [r.fundSource ? FUND_SOURCE_LABEL[r.fundSource] : DASHBOARD_TEXT.noFundSource, ...values(r).slice(0, 3)]),
      [],
      [DASHBOARD_TEXT.requester, ...header],
      ...data.byRequester.map((r) => [r.requesterName, ...values(r)]),
      [],
      [DASHBOARD_TEXT.category, ...header],
      ...data.byCategory.map((r) => [r.categoryName, ...values(r)]),
      [],
      [DASHBOARD_TEXT.location, ...header],
      ...data.byLocation.map((r) => [r.location, ...values(r)]),
    ]);
  }

  return (
    <div className="grid gap-4">
      <PageHeader title={DASHBOARD_TEXT.breakdownTitle} />
      <CardSection>
        <div className="grid items-end gap-3 sm:grid-cols-[10rem_minmax(0,16rem)_auto]">
          <FiscalYearField value={fiscalYear} onChange={(fy) => { setFiscalYear(fy); setMonth(null); }} />
          <FiscalMonthField fiscalYear={fiscalYear} value={month} onChange={setMonth} />
          <Button variant="outline" className="sm:justify-self-end" disabled={!q.data} onClick={() => q.data && download(q.data)} title={DASHBOARD_TEXT.downloadHint} data-testid="breakdown-download">
            <Download aria-hidden />
            {DASHBOARD_TEXT.download}
          </Button>
        </div>
      </CardSection>
      {q.isLoading ? (
        <LoadingState />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <div className="grid min-w-0 gap-4">
          <FundComparison rows={funds} period={period} />
          <BreakdownTable title={`${DASHBOARD_TEXT.byRequester} · ${period}`} hint={DASHBOARD_TEXT.clickRowHint} nameLabel={DASHBOARD_TEXT.requester} rows={requesters} testId="breakdown-requesters" onOpen={(r) => r.requesterId !== undefined && setSelected({ id: r.requesterId, name: r.name })} />
          <BreakdownTable title={`${DASHBOARD_TEXT.byCategory} · ${period}`} nameLabel={DASHBOARD_TEXT.category} rows={categories} testId="breakdown-categories" />
          <BreakdownTable title={`${DASHBOARD_TEXT.byLocation} · ${period}`} nameLabel={DASHBOARD_TEXT.location} rows={locations} testId="breakdown-locations" />
        </div>
      )}
      {selected && <RequesterDetailDialog requester={selected} fiscalYear={fiscalYear} month={month} period={period} onClose={() => setSelected(null)} />}
    </div>
  );
}

function BreakdownTable({ title, hint, nameLabel, rows, testId, onOpen }: { title: string; hint?: string; nameLabel: string; rows: Row[]; testId: string; onOpen?: (row: Row) => void }) {
  const total = rows.reduce((sum, r) => sum + r.issuedValue, 0);
  return (
    <CardSection title={title} className="min-w-0">
      {hint && rows.length > 0 && <p className="-mt-2 mb-3 text-sm text-muted">{hint}</p>}
      {rows.length === 0 ? (
        <EmptyState title={DASHBOARD_TEXT.noBreakdown} />
      ) : (
        <TableViewport label={title} className="min-h-0 flex-none overscroll-auto">
          <table className="rtable" data-testid={testId}>
            <thead>
              <tr>
                <th>{nameLabel}</th>
                <th className="num">{DASHBOARD_TEXT.requisitionCount}</th>
                <th className="num">{DASHBOARD_TEXT.issuedQuantity}</th>
                <th className="num">{DASHBOARD_TEXT.issuedValue}</th>
                <th className="num">{FUND_SOURCE_LABEL.STATE_BUDGET}</th>
                <th className="num">{FUND_SOURCE_LABEL.REVENUE}</th>
                <th>{DASHBOARD_TEXT.share}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const share = total > 0 ? Math.round((r.issuedValue / total) * 100) : 0;
                return (
                  <tr key={r.key} data-testid={`${testId}-row`}>
                    <td data-label={nameLabel} className="min-w-36 font-semibold">
                      {onOpen ? (
                        <button type="button" className="text-right text-primary-700 md:text-left underline-offset-4 hover:underline focus-visible:underline" onClick={() => onOpen(r)} aria-label={DASHBOARD_TEXT.openRequesterDetail(r.name)} data-testid={`${testId}-open`}>
                          {r.name}
                        </button>
                      ) : (
                        r.name
                      )}
                    </td>
                    <td className="num" data-label={DASHBOARD_TEXT.requisitionCount}>{qty.format(r.requisitionCount)}</td>
                    <td className="num" data-label={DASHBOARD_TEXT.issuedQuantity}>{qty.format(r.issuedQuantity)}</td>
                    <td className="num" data-label={DASHBOARD_TEXT.issuedValue}>{money.format(r.issuedValue)}</td>
                    <td className="num" data-label={FUND_SOURCE_LABEL.STATE_BUDGET}>{money.format(r.stateBudgetValue)}</td>
                    <td className="num" data-label={FUND_SOURCE_LABEL.REVENUE}>{money.format(r.revenueValue)}</td>
                    <td data-label={DASHBOARD_TEXT.share}>
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-20 overflow-hidden rounded-full bg-primary-50" aria-hidden>
                          <span className="block h-full rounded-full bg-primary-600" style={{ width: `${share}%` }} />
                        </span>
                        <span className="tabular-nums">{share}%</span>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableViewport>
      )}
    </CardSection>
  );
}

/** เทียบการใช้เงิน 2 แหล่งในช่วงที่เลือก และบอกว่าต่างกันเท่าไร */
function FundComparison({ rows, period }: { rows: Row[]; period: string }) {
  const state = rows.find((r) => r.key === "STATE_BUDGET")?.issuedValue ?? 0;
  const revenue = rows.find((r) => r.key === "REVENUE")?.issuedValue ?? 0;
  const unspecified = rows.find((r) => r.key === "NONE")?.issuedValue ?? 0;
  const total = state + revenue + unspecified;
  const diff = state - revenue;
  const bars = [
    { key: "STATE_BUDGET", label: FUND_SOURCE_LABEL.STATE_BUDGET, value: state, color: "bg-primary-600" },
    { key: "REVENUE", label: FUND_SOURCE_LABEL.REVENUE, value: revenue, color: "bg-accent-500" },
    ...(unspecified > 0 ? [{ key: "NONE", label: DASHBOARD_TEXT.noFundSource, value: unspecified, color: "bg-line" }] : []),
  ];
  return (
    <CardSection title={`${DASHBOARD_TEXT.byFund} · ${period}`} className="min-w-0">
      {total === 0 ? (
        <EmptyState title={DASHBOARD_TEXT.noBreakdown} />
      ) : (
        <div className="grid gap-3" data-testid="breakdown-funds">
          <div className="flex h-4 overflow-hidden rounded-full bg-primary-50" aria-hidden>
            {bars.map((b) => <span key={b.key} className={b.color} style={{ width: `${(b.value / total) * 100}%` }} />)}
          </div>
          <dl className="grid gap-3 sm:grid-cols-3">
            {bars.map((b) => (
              <div key={b.key} data-testid={`breakdown-fund-${b.key}`}>
                <dt className="flex items-center gap-2 text-sm text-muted"><span className={`size-3 rounded-sm ${b.color}`} aria-hidden />{b.label}</dt>
                <dd className="font-semibold tabular-nums">{money.format(b.value)} {DASHBOARD_TEXT.baht} <span className="text-sm font-normal text-muted">({Math.round((b.value / total) * 100)}%)</span></dd>
              </div>
            ))}
          </dl>
          <p className="rounded-md bg-primary-50 px-3 py-2 text-sm" data-testid="breakdown-fund-difference">
            {diff === 0 ? DASHBOARD_TEXT.fundsEqual : DASHBOARD_TEXT.fundDifference(FUND_SOURCE_LABEL[diff > 0 ? "STATE_BUDGET" : "REVENUE"], `${money.format(Math.abs(diff))} ${DASHBOARD_TEXT.baht}`)}
          </p>
        </div>
      )}
    </CardSection>
  );
}
