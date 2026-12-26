"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REPORTS_TEXT } from "@/constants/reports";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MonthlyReport } from "@/api/types";
import { formatThaiDate, formatThaiMonthYear } from "@/lib/date";
import { EmptyState } from "@/components/patterns/AsyncState";

export const NO_REQUISITIONS_MESSAGE = REPORTS_TEXT.noMonthlyRequisitions;

export type ReportMode = "summary" | "requisitions";

/** Rows for the CSV download of the current report view (same columns as the table). */
export function monthlyReportCsv(report: MonthlyReport, mode: ReportMode): (string | number)[][] {
  const period = formatThaiMonthYear(report.year, report.month);
  if (mode === "summary") {
    return [
      [REPORTS_TEXT.monthlySummary(period)],
      [COMMON_TEXT.code, COMMON_TEXT.materialName, COMMON_TEXT.unit, REPORTS_TEXT.openingBalance, REPORTS_TEXT.received, REPORTS_TEXT.issued, REPORTS_TEXT.closingBalance],
      ...report.summary.map((r) => [r.materialCode, r.materialName, r.unit, r.carriedOver, r.received, r.issued, r.closing]),
    ];
  }
  return [
    [REPORTS_TEXT.monthlyRequisitions(period)],
    [REPORTS_TEXT.issuedOn, COMMON_TEXT.requisitionNumber, COMMON_TEXT.requester, COMMON_TEXT.location, REPORTS_TEXT.issuedItems],
    ...report.requisitions.map((r) => [
      formatThaiDate(r.issuedAt),
      r.number,
      r.requester.name,
      r.location,
      r.items.map((it) => `${it.materialName} ${it.issuedQty} ${it.unit}`).join("; "),
    ]),
  ];
}

/** `canOpenRequisition` = false for the department head: the report is read-only, with no link to the officer's requisition page. */
export function MonthlyReportView({ report, mode, canOpenRequisition = true }: { report: MonthlyReport; mode: ReportMode; canOpenRequisition?: boolean }) {
  const router = useRouter();
  const period = formatThaiMonthYear(report.year, report.month);

  if (mode === "summary") {
    const materials = [...report.summary].sort((a, b) => b.requested - a.requested);
    return (
      <table className="rtable" data-testid="report-summary">
        <caption className="sr-only">{REPORTS_TEXT.monthlySummary(period)}</caption>
        <thead>
          <tr>
            <th>{COMMON_TEXT.code}</th>
            <th>{COMMON_TEXT.materialName}</th>
            <th>{COMMON_TEXT.unit}</th>
            <th className="num">{REPORTS_TEXT.openingBalance}</th>
            <th className="num">{REPORTS_TEXT.received}</th>
            <th className="num">{REPORTS_TEXT.issued}</th>
            <th className="num">{REPORTS_TEXT.closingBalance}</th>
          </tr>
        </thead>
        <tbody>
          {materials.map((s) => (
            <tr key={s.materialId} data-testid="summary-row" data-code={s.materialCode} className="transition-colors hover:bg-primary-50">
              <td data-label={COMMON_TEXT.code}>{s.materialCode}</td>
              <td data-label={COMMON_TEXT.materialName} className="font-semibold">
                {s.materialName}
              </td>
              <td data-label={COMMON_TEXT.unit}>{s.unit}</td>
              <td className="num" data-label={REPORTS_TEXT.openingBalance} data-testid="carried-over">
                {s.carriedOver}
              </td>
              <td className="num" data-label={COMMON_TEXT.receive} data-testid="received">
                {s.received}
              </td>
              <td className="num" data-label={REPORTS_TEXT.issued} data-testid="issued">
                {s.issued}
              </td>
              <td className="num font-bold" data-label={COMMON_TEXT.balance} data-testid="closing">
                {s.closing}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (report.requisitions.length === 0) {
    return <EmptyState title={NO_REQUISITIONS_MESSAGE} testId="report-empty" />;
  }

  return (
    <table className="rtable" data-testid="report-requisitions">
      <caption className="sr-only">{REPORTS_TEXT.monthlyRequisitions(period)}</caption>
      <thead>
        <tr>
          <th>{REPORTS_TEXT.issuedOn}</th>
          <th>{COMMON_TEXT.requisitionNumber}</th>
          <th>{COMMON_TEXT.requester}</th>
          <th>{COMMON_TEXT.location}</th>
          <th>{REPORTS_TEXT.issuedItems}</th>
        </tr>
      </thead>
      <tbody>
        {report.requisitions.map((r) => (
          <tr
            key={r.requisitionId}
            data-testid="report-requisition-row"
            data-number={r.number}
            onClick={canOpenRequisition ? () => router.push(`/officer/requisitions/${r.requisitionId}`) : undefined}
            className={canOpenRequisition ? "cursor-pointer hover:bg-primary-50 focus-within:bg-primary-50" : undefined}
          >
            <td data-label={REPORTS_TEXT.issuedOn}>{formatThaiDate(r.issuedAt)}</td>
            <td data-label={COMMON_TEXT.requisitionNumber}>
              {canOpenRequisition ? (
                <Link href={`/officer/requisitions/${r.requisitionId}`} onClick={(event) => event.stopPropagation()} className="font-semibold text-primary-700 underline-offset-2 hover:underline" data-testid="report-requisition-link">
                  {r.number}
                </Link>
              ) : <span className="font-semibold">{r.number}</span>}
            </td>
            <td data-label={COMMON_TEXT.requester}>{r.requester.name}</td>
            <td data-label={COMMON_TEXT.location}>{r.location || COMMON_TEXT.unavailable}</td>
            <td data-label={COMMON_TEXT.materialList}>
              <ul className="text-left">
                {r.items.map((it, i) => (
                  <li key={i}>
                    {it.materialName} <span className="font-semibold">{it.issuedQty}</span> {it.unit}
                  </li>
                ))}
              </ul>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
