"use client";

import Link from "next/link";
import type { MonthlyReport } from "@/api/types";
import { formatThaiDate, formatThaiMonthYear } from "@/lib/date";
import { CardSection } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/Feedback";

export const NO_REQUISITIONS_MESSAGE = "ไม่พบรายการเบิกในเดือนที่เลือก";

/** Presentational part of S-09: summary table + requisition list (or empty state). */
export function MonthlyReportView({ report }: { report: MonthlyReport }) {
  const title = formatThaiMonthYear(report.year, report.month);
  return (
    <div className="flex flex-col gap-5">
      <CardSection title={`สรุปยอดวัสดุ ${title}`}>
        <table className="rtable" data-testid="report-summary">
          <thead>
            <tr>
              <th>รหัส</th>
              <th>ชื่อวัสดุ</th>
              <th>หน่วย</th>
              <th className="num">ยอดยกมา</th>
              <th className="num">รับเข้า</th>
              <th className="num">จ่าย</th>
              <th className="num">คงเหลือปลายเดือน</th>
            </tr>
          </thead>
          <tbody>
            {report.summary.map((s) => (
              <tr key={s.materialId} data-testid="summary-row" data-code={s.materialCode}>
                <td data-label="รหัส">{s.materialCode}</td>
                <td data-label="ชื่อวัสดุ" className="font-semibold">
                  {s.materialName}
                </td>
                <td data-label="หน่วย">{s.unit}</td>
                <td className="num" data-label="ยอดยกมา" data-testid="carried-over">
                  {s.carriedOver}
                </td>
                <td className="num" data-label="รับเข้า" data-testid="received">
                  {s.received}
                </td>
                <td className="num" data-label="จ่าย" data-testid="issued">
                  {s.issued}
                </td>
                <td className="num font-bold" data-label="คงเหลือปลายเดือน" data-testid="closing">
                  {s.closing}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardSection>

      <CardSection title={`รายการเบิกของเดือน ${title}`}>
        {report.requisitions.length === 0 ? (
          <EmptyState title={NO_REQUISITIONS_MESSAGE} testId="report-empty" />
        ) : (
          <table className="rtable" data-testid="report-requisitions">
            <thead>
              <tr>
                <th>วันที่จ่าย</th>
                <th>เลขที่ใบเบิก</th>
                <th>ผู้เบิก</th>
                <th>สถานที่</th>
                <th>รายการวัสดุ (จำนวนที่จ่าย)</th>
              </tr>
            </thead>
            <tbody>
              {report.requisitions.map((r) => (
                <tr key={r.requisitionId} data-testid="report-requisition-row" data-number={r.number}>
                  <td data-label="วันที่จ่าย">{formatThaiDate(r.issuedAt)}</td>
                  <td data-label="เลขที่ใบเบิก">
                    <Link href={`/officer/requisitions/${r.requisitionId}`} className="font-semibold text-primary-700 underline-offset-2 hover:underline" data-testid="report-requisition-link">
                      {r.number}
                    </Link>
                  </td>
                  <td data-label="ผู้เบิก">{r.requester.name}</td>
                  <td data-label="สถานที่">{r.location}</td>
                  <td data-label="รายการวัสดุ">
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
        )}
      </CardSection>
    </div>
  );
}
