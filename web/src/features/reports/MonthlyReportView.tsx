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

export function MonthlyReportView({ report, mode }: { report: MonthlyReport; mode: ReportMode }) {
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
            onClick={() => router.push(`/officer/requisitions/${r.requisitionId}`)}
            className="cursor-pointer hover:bg-primary-50 focus-within:bg-primary-50"
          >
            <td data-label={REPORTS_TEXT.issuedOn}>{formatThaiDate(r.issuedAt)}</td>
            <td data-label={COMMON_TEXT.requisitionNumber}>
              <Link href={`/officer/requisitions/${r.requisitionId}`} onClick={(event) => event.stopPropagation()} className="font-semibold text-primary-700 underline-offset-2 hover:underline" data-testid="report-requisition-link">
                {r.number}
              </Link>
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
