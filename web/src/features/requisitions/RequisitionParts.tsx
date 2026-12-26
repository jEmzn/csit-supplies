import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import Link from "next/link";
import type { ReactNode } from "react";
import { PURCHASE_TEXT } from "@/constants/purchase";
import type { Requisition } from "@/api/types";
import { formatThaiDateTime } from "@/lib/date";
import { requisitionStatusLabel, requisitionTypeLabel } from "@/lib/labels";
import { FUND_SOURCE_LABEL } from "@/constants/status-labels";
import { HorizontalStatusTimeline, type StatusTimelineStep } from "@/components/patterns/HorizontalStatusTimeline";
import { CardSection, DetailList } from "@/components/patterns/PageSections";

interface StatusCardProps {
  requisition: Requisition;
  officerActions?: { acknowledge?: ReactNode; prepare?: ReactNode };
  locationEditor?: ReactNode;
}

export function RequisitionStatusCard({ requisition: r, officerActions, locationEditor }: StatusCardProps) {
  const locationLabel = COMMON_TEXT.location;
  return (
    <CardSection className="grid shrink-0 gap-3 p-3 sm:p-4">
      <section aria-label={REQUISITIONS_TEXT.requisitionInfo} className="min-w-0">
        <DetailList
          className="grid-cols-2 gap-x-4 gap-y-2 text-sm xl:grid-cols-4 [&_dd]:wrap-break-word"
          items={[
            { label: COMMON_TEXT.requester, value: r.requester.name, testId: "req-requester" },
            { label: REQUISITIONS_TEXT.requestedOn, value: formatThaiDateTime(r.requestedAt), testId: "req-requested-at" },
            { label: COMMON_TEXT.requisitionType, value: requisitionTypeLabel(r.type), testId: "req-type" },
            ...(r.type === "ROOM_ACTIVITY" ? [{ label: locationLabel, value: locationEditor ?? r.location, testId: "req-location" }] : []),
            ...(r.fundSource ? [{ label: REQUISITIONS_TEXT.fundSource, value: FUND_SOURCE_LABEL[r.fundSource], testId: "req-fund-source" }] : []),
            ...(r.purchaseRequestId ? [{
              label: REQUISITIONS_TEXT.fromPurchaseRequest,
              value: (
                <Link
                  href={officerActions ? `/officer/purchase-requests/${r.purchaseRequestId}` : `/purchase-requests/${r.purchaseRequestId}`}
                  className="text-primary-800 underline underline-offset-2"
                  data-testid="req-source-purchase"
                >
                  {PURCHASE_TEXT.requestCode(r.purchaseRequestId)}
                </Link>
              ),
            }] : []),
          ]}
        />
      </section>
      <section className="min-w-0 border-t border-line pt-3">
        <h2 className="mb-3 text-sm font-semibold text-primary">{REQUISITIONS_TEXT.trackStatus}</h2>
        <RequisitionTimeline requisition={r} officerActions={officerActions} />
      </section>
    </CardSection>
  );
}

interface Step extends Omit<StatusTimelineStep, "detail"> {
  at: string | null | undefined;
  by?: string | null;
}

function RequisitionTimeline({ requisition: r, officerActions }: StatusCardProps) {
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
        tone: r.status === "PENDING" ? "todo" : "done",
        current: r.status === "ACKNOWLEDGED",
        action: officerActions?.acknowledge,
      },
      {
        key: "prepared",
        title: requisitionStatusLabel("PREPARED"),
        at: r.preparedAt,
        by: r.preparedBy?.name,
        tone: r.status === "PREPARED" ? "done" : "todo",
        current: r.status === "PREPARED",
        action: officerActions?.prepare,
      },
    );
  }
  const timelineSteps = steps.map(({ at, by, ...step }) => ({
    ...step,
    detail: at
      ? <><time dateTime={at}>{formatThaiDateTime(at)}</time>{COMMON_TEXT.detailSuffix(by)}</>
      : officerActions ? null : REQUISITIONS_TEXT.upcomingEvent,
  }));

  return <HorizontalStatusTimeline label={REQUISITIONS_TEXT.timelineLabel} steps={timelineSteps} />;
}
