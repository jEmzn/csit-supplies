"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { RequisitionSummary } from "@/api/types";
import { TableViewport } from "@/components/patterns/TableViewport";
import { formatThaiDate } from "@/lib/date";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { DELIVERIES_TEXT, PREPARED_OR_LATER } from "@/constants/deliveries";
import { officerDeliveryPath } from "@/lib/nav";

interface Props {
  items: RequisitionSummary[];
  basePath: string; // "/requisitions" | "/officer/requisitions"
  showRequester?: boolean;
  officerView?: "preparation" | "delivery";
}

/** List table shared by S-04 (mine) and S-07 (officer). */
export function RequisitionTable({ items, basePath, showRequester, officerView }: Props) {
  const router = useRouter();
  const deliveryView = officerView === "delivery";
  const locationLabel = deliveryView ? DELIVERIES_TEXT.deliveryPlace : COMMON_TEXT.location;
  const statusLabel = deliveryView ? DELIVERIES_TEXT.deliveryStatus : REQUISITIONS_TEXT.timelineLabel;
  return (
    <TableViewport label={REQUISITIONS_TEXT.requisitionList}>
      <table className="rtable" data-testid="requisition-table">
        <thead>
          <tr>
            <th>{COMMON_TEXT.requisitionNumber}</th>
            <th>{REQUISITIONS_TEXT.requestedOn}</th>
            {showRequester && <th>{COMMON_TEXT.requester}</th>}
            <th>{locationLabel}</th>
            <th className="num">{REQUISITIONS_TEXT.itemCount}</th>
            <th>{statusLabel}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => {
            const detailHref = deliveryView ? officerDeliveryPath(r.id) : `${basePath}/${r.id}`;
            const status = officerView === "preparation" && PREPARED_OR_LATER.includes(r.status) ? "PREPARED" : r.status;
            const deliveryStatus = r.status === "DELIVERED" ? REQUISITIONS_TEXT.deliveryTracking.delivered
              : r.status === "OUT_FOR_DELIVERY" ? REQUISITIONS_TEXT.deliveryTracking.delivering
                : REQUISITIONS_TEXT.deliveryTracking.awaitingDelivery;
            return (
              <tr
                key={r.id}
                data-testid="requisition-row"
                data-number={r.number}
                data-status={r.status}
                onClick={() => router.push(detailHref)}
                className="cursor-pointer hover:bg-primary-50"
              >
                <td data-label={COMMON_TEXT.requisitionNumber} data-history-column="reference">
                  <Link
                    href={detailHref}
                    onClick={(e) => e.stopPropagation()}
                    className="font-semibold text-primary-700 underline-offset-2 hover:underline"
                    data-testid="requisition-link"
                  >
                    {r.number}
                  </Link>
                </td>
                <td data-label={REQUISITIONS_TEXT.requestedOn} data-history-column="summary">{formatThaiDate(r.requestedAt)}</td>
                {showRequester && <td data-label={COMMON_TEXT.requester}>{r.requester.name}</td>}
                <td data-label={locationLabel}>{(deliveryView ? r.deliveryLocation : r.location) || COMMON_TEXT.unavailable}</td>
                <td className="num" data-label={REQUISITIONS_TEXT.itemCount}>
                  {r.itemCount}
                </td>
                <td data-label={statusLabel} data-history-column="status">
                  <StatusBadge status={status} fulfillmentMethod={officerView ? undefined : r.fulfillmentMethod} label={deliveryView ? deliveryStatus : undefined} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableViewport>
  );
}
