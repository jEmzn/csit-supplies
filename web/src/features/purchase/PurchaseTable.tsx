"use client";

import { useRouter } from "next/navigation";
import type { PurchaseRequest } from "@/api/types";
import { formatThaiDate } from "@/lib/date";
import { Pill, StatusBadge } from "@/components/ui/StatusBadge";

interface Props {
  items: PurchaseRequest[];
  /** When set, rows are clickable and open `${detailBase}/${id}` (officer). */
  detailBase?: string;
  showRequester?: boolean;
}

/** Table shared by S-06 (mine) and S-08 (officer list). */
export function PurchaseTable({ items, detailBase, showRequester }: Props) {
  const router = useRouter();
  return (
    <table className="rtable" data-testid="purchase-table">
      <thead>
        <tr>
          {showRequester && <th>ผู้แจ้ง</th>}
          <th>วัสดุ</th>
          <th className="num">จำนวน</th>
          <th>วันที่แจ้ง</th>
          <th>วันที่ต้องการรับ</th>
          <th>สถานะ</th>
        </tr>
      </thead>
      <tbody>
        {items.map((p) => (
          <tr
            key={p.id}
            data-testid="purchase-row"
            data-status={p.status}
            onClick={detailBase ? () => router.push(`${detailBase}/${p.id}`) : undefined}
            className={detailBase ? "cursor-pointer hover:bg-primary-50" : undefined}
          >
            {showRequester && <td data-label="ผู้แจ้ง">{p.requester.name}</td>}
            <td data-label="วัสดุ">
              <span className="font-semibold">{p.materialName}</span>
              {p.spec && <span className="block text-sm text-muted">{p.spec}</span>}
              <span className="mt-0.5 block">
                <Pill tone={p.materialId ? "info" : "neutral"}>{p.materialId ? "มีในระบบ" : "ไม่มีในระบบ"}</Pill>
              </span>
            </td>
            <td className="num" data-label="จำนวน">
              {p.quantity} {p.unit ?? ""}
            </td>
            <td data-label="วันที่แจ้ง">{formatThaiDate(p.createdAt)}</td>
            <td data-label="วันที่ต้องการรับ">{formatThaiDate(p.neededDate)}</td>
            <td data-label="สถานะ">
              <StatusBadge kind="purchase" status={p.status} />
              {p.status === "DONE" && p.completedAt && (
                <span className="mt-1 block text-sm text-muted">เสร็จเมื่อ {formatThaiDate(p.completedAt)}</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
