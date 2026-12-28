"use client";

import { COMMON_TEXT } from "@/constants/common";
import { PURCHASE_TEXT } from "@/constants/purchase";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PurchaseRequest } from "@/api/types";
import { TableViewport } from "@/components/patterns/TableViewport";
import { formatThaiDate } from "@/lib/date";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { purchaseMaterials } from "./purchase-materials";

interface Props {
  items: PurchaseRequest[];
  /** When set, rows and their detail link open the request. */
  detailBase?: string;
  showRequester?: boolean;
  showRequestNumber?: boolean;
  showLocation?: boolean;
}

/** Table shared by S-06 (mine) and S-08 (officer list). */
export function PurchaseTable({ items, detailBase, showRequester, showRequestNumber, showLocation }: Props) {
  const router = useRouter();
  return (
    <TableViewport label={PURCHASE_TEXT.requestList}>
      <table className="rtable" data-testid="purchase-table">
        <thead>
          <tr>
            {showRequester && <th>{PURCHASE_TEXT.requester}</th>}
            {showRequestNumber && <th>{PURCHASE_TEXT.requestNumber}</th>}
            <th>{PURCHASE_TEXT.materialName}</th>
            <th className="num">{COMMON_TEXT.quantity}</th>
            <th>{PURCHASE_TEXT.requestedOn}</th>
            <th>{PURCHASE_TEXT.neededDate}</th>
            {showLocation && <th>{PURCHASE_TEXT.location}</th>}
            <th>{PURCHASE_TEXT.timelineLabel}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((p) => {
            const materials = purchaseMaterials(p);
            const [first] = materials;
            const code = PURCHASE_TEXT.requestCode(p.id);
            const href = detailBase ? `${detailBase}/${p.id}` : undefined;
            const material = (
              <span>
                <span className="font-semibold">{first.materialName}</span>{" "}
                <span className="text-sm text-muted">{COMMON_TEXT.inParentheses(first.materialId ? PURCHASE_TEXT.inCatalogue : PURCHASE_TEXT.outsideCatalogue)}</span>
              </span>
            );
            return (
              <tr
                key={p.id}
                data-testid="purchase-row"
                data-status={p.status}
                onClick={href ? () => router.push(href) : undefined}
                className={href ? "cursor-pointer hover:bg-primary-50" : undefined}
              >
                {showRequester && <td data-label={PURCHASE_TEXT.requester}>{p.requester.name}</td>}
                {showRequestNumber && href && (
                  <td data-label={PURCHASE_TEXT.requestNumber} data-history-column="reference">
                    <Link href={href} onClick={(event) => event.stopPropagation()} className="font-semibold text-primary-700 hover:underline">{code}</Link>
                  </td>
                )}
                <td data-label={PURCHASE_TEXT.materialName} data-history-column="summary">
                  {href && !showRequestNumber ? <Link href={href} onClick={(event) => event.stopPropagation()} className="hover:underline">{material}</Link> : material}
                  {materials.length > 1
                    ? <span className="block text-sm text-muted">{PURCHASE_TEXT.moreMaterials(materials.length - 1)}</span>
                    : first.spec && <span className="block text-sm text-muted">{first.spec}</span>}
                </td>
                <td className="num" data-label={COMMON_TEXT.quantity}>
                  {materials.length > 1 ? PURCHASE_TEXT.materialCount(materials.length) : `${first.quantity} ${first.unit ?? ""}`.trim()}
                </td>
                <td data-label={PURCHASE_TEXT.requestedOn}>{formatThaiDate(p.createdAt)}</td>
                <td data-label={PURCHASE_TEXT.neededDate}>{formatThaiDate(p.neededDate)}</td>
                {showLocation && <td data-label={PURCHASE_TEXT.location}>{p.location || COMMON_TEXT.unavailable}</td>}
                <td data-label={PURCHASE_TEXT.timelineLabel} data-history-column="status">
                  <StatusBadge kind="purchase" status={p.status} />
                  {p.status === "DONE" && p.completedAt && (
                    <span className="mt-1 block text-sm text-muted">{PURCHASE_TEXT.completedSince(formatThaiDate(p.completedAt))}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableViewport>
  );
}
