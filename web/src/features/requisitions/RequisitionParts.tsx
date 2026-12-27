import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import Link from "next/link";
import type { ReactNode } from "react";
import { PURCHASE_TEXT } from "@/constants/purchase";
import type { Requisition } from "@/api/types";
import { formatThaiDateTime } from "@/lib/date";
import { requisitionStatusLabel, requisitionStatusText, requisitionTypeLabel } from "@/lib/labels";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { FULFILLMENT_METHOD_LABEL, FUND_SOURCE_LABEL } from "@/constants/status-labels";
import { receiptWaitingText } from "@/lib/receipt";
import { HorizontalStatusTimeline, type StatusTimelineStep } from "@/components/patterns/HorizontalStatusTimeline";
import { CardSection, DetailList } from "@/components/patterns/PageSections";

interface StatusCardProps {
  requisition: Requisition;
  officerActions?: { acknowledge?: ReactNode; prepare?: ReactNode; receive?: ReactNode };
  locationEditor?: ReactNode;
}

export function requisitionInfoItems(r: Requisition, { officer, locationEditor, compact }: {
  officer?: boolean;
  locationEditor?: ReactNode;
  compact?: boolean;
} = {}) {
  const fullWidth = compact ? "col-span-full" : undefined;
  const location = r.type === "ROOM_ACTIVITY"
    ? [{ label: COMMON_TEXT.location, value: locationEditor ?? r.location, testId: "req-location" }]
    : [];
  const type = { label: COMMON_TEXT.requisitionType, value: requisitionTypeLabel(r.type), testId: "req-type", className: fullWidth };

  return [
    { label: COMMON_TEXT.requisitionNumber, value: r.number, testId: "req-number" },
    { label: COMMON_TEXT.requester, value: r.requester.name, testId: "req-requester" },
    { label: REQUISITIONS_TEXT.requestedOn, value: formatThaiDateTime(r.requestedAt), testId: "req-requested-at", className: location.length ? undefined : fullWidth },
    ...(compact ? [...location, type] : [type, ...location]),
    {
      label: DELIVERIES_TEXT.fulfillmentMethod,
      value: FULFILLMENT_METHOD_LABEL[r.fulfillmentMethod ?? "PICKUP"],
      testId: "req-fulfillment",
    },
    ...(r.fundSource ? [{ label: REQUISITIONS_TEXT.fundSource, value: FUND_SOURCE_LABEL[r.fundSource], testId: "req-fund-source", className: fullWidth }] : []),
    ...(r.purchaseRequestId ? [{
      label: REQUISITIONS_TEXT.fromPurchaseRequest,
      className: fullWidth,
      value: (
        <Link
          href={officer ? `/officer/purchase-requests/${r.purchaseRequestId}` : `/purchase-requests/${r.purchaseRequestId}`}
          className="text-primary-800 underline underline-offset-2"
          data-testid="req-source-purchase"
        >
          {PURCHASE_TEXT.requestCode(r.purchaseRequestId)}
        </Link>
      ),
    }] : []),
  ];
}

export function RequisitionStatusCard({ requisition: r, officerActions, locationEditor, heading }: StatusCardProps & { heading: ReactNode }) {
  return (
    <CardSection className="grid shrink-0 gap-2 p-2.5 sm:p-3">
      <section aria-label={REQUISITIONS_TEXT.requisitionInfo} className="grid min-w-0 gap-2">
        {heading}
        <DetailList
          className="grid-cols-2 gap-x-4 gap-y-2 text-sm xl:grid-cols-4 [&_dd]:wrap-break-word"
          items={requisitionInfoItems(r, { officer: Boolean(officerActions), locationEditor })}
        />
      </section>
      <section className="min-w-0 border-t border-line pt-2">
        <h2 className="mb-2 text-sm font-semibold text-primary">{REQUISITIONS_TEXT.trackStatus}</h2>
        <RequisitionTimeline requisition={r} officerActions={officerActions} />
      </section>
    </CardSection>
  );
}

interface Step extends Omit<StatusTimelineStep, "detail"> {
  /** Shown instead of the default text while the step has no time yet. */
  waiting?: string;
  at: string | null | undefined;
  by?: string | null;
}

/** Progress order of the statuses (CANCELLED handled separately). */
const STATUS_RANK: Record<Requisition["status"], number> = {
  PENDING: 0,
  ACKNOWLEDGED: 1,
  PREPARED: 2,
  ASSIGNED: 3,
  OUT_FOR_DELIVERY: 4,
  DELIVERED: 5,
  RECEIVED: 3, // pickup only: directly after PREPARED
  CANCELLED: -1,
};

export function RequisitionTimeline({ requisition: r, officerActions }: Pick<StatusCardProps, "requisition" | "officerActions">) {
  const rank = STATUS_RANK[r.status];
  const reached = (status: Requisition["status"]) => rank >= STATUS_RANK[status];
  const steps: Step[] = [
    {
      key: "submitted",
      title: officerActions && r.status !== "CANCELLED" ? requisitionStatusLabel("PENDING") : REQUISITIONS_TEXT.submitEvent,
      at: r.requestedAt,
      by: r.requester.name,
      tone: "done",
      current: r.status === "PENDING",
    },
  ];
  if (r.status === "CANCELLED") {
    steps.push({ key: "cancelled", title: REQUISITIONS_TEXT.cancelRequisition, at: r.cancelledAt, by: r.requester.name, tone: "cancel", current: true });
  } else {
    steps.push(
      {
        key: "ack",
        title: officerActions ? requisitionStatusLabel("ACKNOWLEDGED") : REQUISITIONS_TEXT.acknowledgmentEvent,
        at: r.acknowledgedAt,
        by: r.acknowledgedBy?.name,
        tone: reached("ACKNOWLEDGED") ? "done" : "todo",
        current: r.status === "ACKNOWLEDGED",
        action: officerActions?.acknowledge,
      },
      {
        key: "prepared",
        title: requisitionStatusText("PREPARED", r.fulfillmentMethod),
        at: r.preparedAt,
        by: r.preparedBy?.name,
        tone: reached("PREPARED") ? "done" : "todo",
        current: r.status === "PREPARED",
        action: officerActions?.prepare,
      },
    );
    const d = r.delivery;
    if (d) {
      const courier = d.courier?.name;
      steps.push(
        { key: "assigned", title: requisitionStatusLabel("ASSIGNED"), at: d.assignedAt, by: courier, tone: reached("ASSIGNED") ? "done" : "todo", current: r.status === "ASSIGNED" },
        { key: "out", title: requisitionStatusLabel("OUT_FOR_DELIVERY"), at: d.outForDeliveryAt, by: courier, tone: reached("OUT_FOR_DELIVERY") ? "done" : "todo", current: r.status === "OUT_FOR_DELIVERY" },
        { key: "delivered", title: requisitionStatusLabel("DELIVERED"), at: d.deliveredAt, by: courier, tone: reached("DELIVERED") ? "done" : "todo", current: r.status === "DELIVERED" },
      );
    } else {
      steps.push({
        key: "received",
        title: requisitionStatusLabel("RECEIVED"),
        at: r.receipt?.receivedAt,
        tone: reached("RECEIVED") ? "done" : "todo",
        current: r.status === "RECEIVED",
        waiting: receiptWaitingText(r.status, Boolean(r.receipt?.officerConfirmedAt), Boolean(r.receipt?.requesterConfirmedAt)),
        action: officerActions?.receive,
      });
    }
  }
  const timelineSteps = steps.map(({ at, by, waiting, ...step }) => ({
    ...step,
    detail: at
      ? <><time dateTime={at}>{formatThaiDateTime(at)}</time>{COMMON_TEXT.detailSuffix(by)}</>
      : waiting ?? (officerActions ? null : REQUISITIONS_TEXT.upcomingEvent),
  }));

  return <HorizontalStatusTimeline label={REQUISITIONS_TEXT.timelineLabel} steps={timelineSteps} />;
}
