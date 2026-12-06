"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { RequisitionSummary } from "@/api/types";
import { formatThaiDate } from "@/lib/date";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface Props {
  items: RequisitionSummary[];
  basePath: string; // "/requisitions" | "/officer/requisitions"
  showRequester?: boolean;
}

/** List table shared by S-04 (mine) and S-07 (officer). */
export function RequisitionTable({ items, basePath, showRequester }: Props) {
  const router = useRouter();
  return (
    <table className="rtable" data-testid="requisition-table">
      <thead>
        <tr>
          <th>เลขที่ใบเบิก</th>
          <th>วันที่ขอเบิก</th>
          {showRequester && <th>ผู้เบิก</th>}
          <th>สถานที่</th>
          <th className="num">จำนวนรายการ</th>
          <th>สถานะ</th>
        </tr>
      </thead>
      <tbody>
        {items.map((r) => (
          <tr
            key={r.id}
            data-testid="requisition-row"
            data-number={r.number}
            data-status={r.status}
            onClick={() => router.push(`${basePath}/${r.id}`)}
            className="cursor-pointer hover:bg-primary-50"
          >
            <td data-label="เลขที่ใบเบิก">
              <Link
                href={`${basePath}/${r.id}`}
                onClick={(e) => e.stopPropagation()}
                className="font-semibold text-primary-700 underline-offset-2 hover:underline"
                data-testid="requisition-link"
              >
                {r.number}
              </Link>
            </td>
            <td data-label="วันที่ขอเบิก">{formatThaiDate(r.requestedAt)}</td>
            {showRequester && <td data-label="ผู้เบิก">{r.requester.name}</td>}
            <td data-label="สถานที่">{r.location}</td>
            <td className="num" data-label="จำนวนรายการ">
              {r.itemCount}
            </td>
            <td data-label="สถานะ">
              <StatusBadge status={r.status} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
