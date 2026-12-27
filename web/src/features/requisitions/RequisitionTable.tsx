"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { RequisitionSummary } from "@/api/types";
import { TableViewport } from "@/components/patterns/TableViewport";
import { formatThaiDate } from "@/lib/date";
import { receiptWaitingText } from "@/lib/receipt";
import { StatusBadge } from "@/components/patterns/StatusBadge";

interface Props {
  items: RequisitionSummary[];
  basePath: string; // "/requisitions" | "/officer/requisitions"
  showRequester?: boolean;
}

/** List table shared by S-04 (mine) and S-07 (officer). */
export function RequisitionTable({ items, basePath, showRequester }: Props) {
  const router = useRouter();
  return (
    <TableViewport label={REQUISITIONS_TEXT.requisitionList}>
      <table className="rtable" data-testid="requisition-table">
        <thead>
          <tr>
            <th>{COMMON_TEXT.requisitionNumber}</th>
            <th>{REQUISITIONS_TEXT.requestedOn}</th>
            {showRequester && <th>{COMMON_TEXT.requester}</th>}
            <th>{COMMON_TEXT.location}</th>
            <th className="num">{REQUISITIONS_TEXT.itemCount}</th>
            <th>{REQUISITIONS_TEXT.timelineLabel}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => {
            const waiting = receiptWaitingText(r.status, r.officerConfirmedReceipt, r.requesterConfirmedReceipt);
            return (
            <tr
              key={r.id}
              data-testid="requisition-row"
              data-number={r.number}
              data-status={r.status}
              onClick={() => router.push(`${basePath}/${r.id}`)}
              className="cursor-pointer hover:bg-primary-50"
            >
              <td data-label={COMMON_TEXT.requisitionNumber}>
                <Link
                  href={`${basePath}/${r.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="font-semibold text-primary-700 underline-offset-2 hover:underline"
                  data-testid="requisition-link"
                >
                  {r.number}
                </Link>
              </td>
              <td data-label={REQUISITIONS_TEXT.requestedOn}>{formatThaiDate(r.requestedAt)}</td>
              {showRequester && <td data-label={COMMON_TEXT.requester}>{r.requester.name}</td>}
              <td data-label={COMMON_TEXT.location}>{r.location || COMMON_TEXT.unavailable}</td>
              <td className="num" data-label={REQUISITIONS_TEXT.itemCount}>
                {r.itemCount}
              </td>
              <td data-label={REQUISITIONS_TEXT.timelineLabel}>
                <StatusBadge status={r.status} fulfillmentMethod={r.fulfillmentMethod} />
                {waiting && <span className="mt-1 block text-xs text-muted" data-testid="receipt-waiting">{waiting}</span>}
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </TableViewport>
  );
}
