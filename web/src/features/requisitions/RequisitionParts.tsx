import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import Link from "next/link";
import { LayoutList, PackageOpen, Truck } from "lucide-react";
import type { ReactNode } from "react";
import { PURCHASE_TEXT } from "@/constants/purchase";
import type { Requisition } from "@/api/types";
import { formatThaiDateTime } from "@/lib/date";
import { requisitionStatusLabel, requisitionStatusText, requisitionTypeLabel } from "@/lib/labels";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { FULFILLMENT_METHOD_LABEL, FUND_SOURCE_LABEL } from "@/constants/status-labels";
import { HorizontalStatusTimeline, type StatusTimelineStep } from "@/components/patterns/HorizontalStatusTimeline";
import { CardSection, DetailList } from "@/components/patterns/PageSections";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/shadcn/tabs";

interface StatusCardProps {
  requisition: Requisition;
  officerActions?: { acknowledge?: ReactNode; prepare?: ReactNode };
  officerView?: "preparation" | "delivery";
  locationEditor?: ReactNode;
}

export function requisitionInfoItems(r: Requisition, { officer, locationEditor }: {
  officer?: boolean;
  locationEditor?: ReactNode;
} = {}) {
  const location = r.type === "ROOM_ACTIVITY"
    ? [{ label: COMMON_TEXT.location, value: locationEditor ?? r.location, testId: "req-location" }]
    : [];
  const type = { label: COMMON_TEXT.requisitionType, value: requisitionTypeLabel(r.type), testId: "req-type" };
  const mixedFunds = r.items.some((item) => (item.stateBudgetIssuedQty ?? 0) > 0)
    && r.items.some((item) => item.stateBudgetIssuedQty !== undefined && (item.issuedQty ?? 0) > item.stateBudgetIssuedQty);

  return [
    { label: COMMON_TEXT.requisitionNumber, value: r.number, testId: "req-number" },
    { label: COMMON_TEXT.requester, value: r.requester.name, testId: "req-requester" },
    { label: REQUISITIONS_TEXT.requestedOn, value: formatThaiDateTime(r.requestedAt), testId: "req-requested-at" },
    type,
    ...location,
    {
      label: DELIVERIES_TEXT.fulfillmentMethod,
      value: FULFILLMENT_METHOD_LABEL[r.fulfillmentMethod ?? "PICKUP"],
      testId: "req-fulfillment",
    },
    ...(r.fundSource || mixedFunds ? [{
      label: REQUISITIONS_TEXT.fundSource,
      value: r.fundSource ? FUND_SOURCE_LABEL[r.fundSource] : REQUISITIONS_TEXT.mixedFunds,
      testId: "req-fund-source",
    }] : []),
    ...(r.purchaseRequestId ? [{
      label: REQUISITIONS_TEXT.fromPurchaseRequest,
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

export function RequisitionStatusCard({ requisition: r, officerView, officerActions, locationEditor, heading }: StatusCardProps & { heading: ReactNode }) {
  return (
    <CardSection className="grid shrink-0 gap-2 p-2.5 sm:p-3">
      <section aria-label={REQUISITIONS_TEXT.requisitionInfo} className="grid min-w-0 gap-2">
        {heading}
        <DetailList
          className="grid-cols-2 gap-x-4 gap-y-2 text-sm xl:grid-cols-4 [&_dd]:wrap-break-word"
          items={requisitionInfoItems(r, { officer: Boolean(officerView), locationEditor })}
        />
      </section>
      <section className="min-w-0 border-t border-line pt-2">
        <h2 className="mb-2 text-sm font-semibold text-primary">{REQUISITIONS_TEXT.trackStatus}</h2>
        <RequisitionTimeline requisition={r} officerView={officerView} officerActions={officerActions} />
      </section>
    </CardSection>
  );
}

interface Step extends Omit<StatusTimelineStep, "detail"> {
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
  CANCELLED: -1,
};

export function RequisitionTimeline({
  requisition: r, officerActions, officerView, requesterView, cancelAction, mobileBackLink,
}: Pick<StatusCardProps, "requisition" | "officerActions" | "officerView"> & {
  requesterView?: boolean;
  cancelAction?: ReactNode;
  mobileBackLink?: ReactNode;
}) {
  const pendingAction = r.status === "PENDING" ? cancelAction : undefined;
  if (requesterView && r.delivery) return <DeliveryTracking requisition={r} delivery={r.delivery} pendingAction={pendingAction} mobileBackLink={mobileBackLink} />;

  const rank = STATUS_RANK[r.status];
  const reached = (status: Requisition["status"]) => rank >= STATUS_RANK[status];
  if (officerView === "delivery" && r.delivery && reached("PREPARED")) {
    return <TimelineEvents
      label={DELIVERIES_TEXT.deliveryStatus}
      steps={[
        { key: "prepared", title: requisitionStatusLabel("PREPARED"), at: r.preparedAt, by: r.preparedBy?.name, tone: "done" },
        ...deliverySteps(r, r.delivery),
      ]}
      hideUpcoming
    />;
  }

  const steps: Step[] = [
    {
      key: "submitted",
      title: officerView && r.status !== "CANCELLED" ? requisitionStatusLabel("PENDING") : REQUISITIONS_TEXT.submitEvent,
      at: r.requestedAt,
      by: r.requester.name,
      tone: "done",
      current: r.status === "PENDING",
      titleAction: pendingAction,
    },
  ];
  if (r.status === "CANCELLED") {
    steps.push({ key: "cancelled", title: REQUISITIONS_TEXT.cancelRequisition, at: r.cancelledAt, by: r.requester.name, tone: "cancel", current: true });
  } else {
    steps.push(
      {
        key: "ack",
        title: officerView ? requisitionStatusLabel("ACKNOWLEDGED") : REQUISITIONS_TEXT.acknowledgmentEvent,
        at: r.acknowledgedAt,
        by: r.acknowledgedBy?.name,
        tone: reached("ACKNOWLEDGED") ? "done" : "todo",
        current: r.status === "ACKNOWLEDGED",
        action: officerActions?.acknowledge,
      },
      {
        key: "prepared",
        title: officerView ? requisitionStatusLabel("PREPARED") : requisitionStatusText("PREPARED", r.fulfillmentMethod),
        at: r.preparedAt,
        by: r.preparedBy?.name,
        tone: reached("PREPARED") ? "done" : "todo",
        current: officerView ? reached("PREPARED") : r.status === "PREPARED",
        action: officerActions?.prepare,
      },
    );
    const d = r.delivery;
    if (d && !officerView) {
      const courier = d.courier?.name;
      steps.push(
        { key: "assigned", title: requisitionStatusLabel("ASSIGNED"), at: d.assignedAt, by: courier, tone: reached("ASSIGNED") ? "done" : "todo", current: r.status === "ASSIGNED" },
        { key: "out", title: requisitionStatusLabel("OUT_FOR_DELIVERY"), at: d.outForDeliveryAt, by: courier, tone: reached("OUT_FOR_DELIVERY") ? "done" : "todo", current: r.status === "OUT_FOR_DELIVERY" },
        { key: "delivered", title: requisitionStatusLabel("DELIVERED"), at: d.deliveredAt, by: courier, tone: reached("DELIVERED") ? "done" : "todo", current: r.status === "DELIVERED" },
      );
    }
  }
  return <TimelineEvents steps={steps} hideUpcoming={Boolean(officerView)} timestampsOnly={requesterView} />;
}

function deliverySteps(r: Requisition, d: NonNullable<Requisition["delivery"]>): Step[] {
  const text = REQUISITIONS_TEXT.deliveryTracking;
  const rank = STATUS_RANK[r.status];
  const delivered = r.status === "DELIVERED";
  return [
    { key: "waiting-delivery", title: text.awaitingDelivery, at: d.assignedAt ?? r.preparedAt, tone: rank >= STATUS_RANK.PREPARED ? "done" : "todo", current: r.status === "PREPARED" || r.status === "ASSIGNED" },
    { key: "out", title: text.delivering, at: d.outForDeliveryAt, by: d.courier?.name, tone: rank >= STATUS_RANK.OUT_FOR_DELIVERY ? "done" : "todo", current: r.status === "OUT_FOR_DELIVERY" },
    { key: "delivered", title: text.delivered, at: d.deliveredAt, by: d.courier?.name, tone: delivered ? "done" : "todo", current: delivered },
  ];
}

function TimelineEvents({ steps, hideUpcoming, timestampsOnly, label = REQUISITIONS_TEXT.timelineLabel }: {
  steps: Step[];
  hideUpcoming?: boolean;
  timestampsOnly?: boolean;
  label?: string;
}) {
  return <HorizontalStatusTimeline label={label} steps={steps.map(({ at, by, ...step }) => ({
    ...step,
    detail: at
      ? <><time dateTime={at}>{formatThaiDateTime(at)}</time>{!timestampsOnly && COMMON_TEXT.detailSuffix(by)}</>
      : (hideUpcoming || timestampsOnly) ? null : REQUISITIONS_TEXT.upcomingEvent,
  }))} />;
}

function DeliveryTracking({ requisition: r, delivery: d, pendingAction, mobileBackLink }: {
  requisition: Requisition;
  delivery: NonNullable<Requisition["delivery"]>;
  pendingAction?: ReactNode;
  mobileBackLink?: ReactNode;
}) {
  const text = REQUISITIONS_TEXT.deliveryTracking;
  const rank = STATUS_RANK[r.status];
  const prepared = rank >= STATUS_RANK.PREPARED;
  const delivered = r.status === "DELIVERED";
  const steps = {
    overview: [
      {
        key: "preparation",
        title: text.preparingOverview,
        at: r.preparedAt ?? r.acknowledgedAt ?? r.requestedAt,
        tone: "done",
        current: r.status === "PENDING" || r.status === "ACKNOWLEDGED",
        titleAction: pendingAction,
      },
      {
        key: "delivery",
        title: text.delivery,
        at: d.outForDeliveryAt ?? d.assignedAt ?? r.preparedAt,
        tone: prepared ? "done" : "todo",
        current: prepared && !delivered,
      },
      { key: "complete", title: text.complete, at: d.deliveredAt, tone: delivered ? "done" : "todo", current: delivered },
    ],
    preparation: [
      { key: "submitted", title: text.awaitingPreparation, at: r.requestedAt, tone: "done", current: r.status === "PENDING", titleAction: pendingAction },
      { key: "ack", title: text.preparing, at: r.acknowledgedAt, tone: rank >= STATUS_RANK.ACKNOWLEDGED ? "done" : "todo", current: r.status === "ACKNOWLEDGED" },
      { key: "prepared", title: text.prepared, at: r.preparedAt, tone: prepared ? "done" : "todo", current: prepared },
    ],
    delivery: deliverySteps(r, d),
  } satisfies Record<string, Step[]>;

  const tabs = [
    { value: "overview", icon: LayoutList },
    { value: "preparation", icon: PackageOpen },
    { value: "delivery", icon: Truck },
  ] as const;

  return (
    <Tabs key={r.id} defaultValue="overview" className="grid min-w-0 gap-2">
      <TabsList aria-label={REQUISITIONS_TEXT.trackStatus} className="mx-0 grid min-w-0 grid-cols-3 gap-0 overflow-hidden border-b border-line p-0 md:rounded-t-card">
        {tabs.map(({ value, icon: Icon }) => (
          <TabsTrigger key={value} value={value} className="flex min-h-10 min-w-0 items-center justify-center gap-1 border-0 border-r border-line px-1 py-1.5 text-sm leading-snug whitespace-normal last:border-r-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:gap-1.5 max-md:border-b-2 max-md:border-b-transparent data-[state=active]:border-line data-[state=active]:text-muted-foreground max-md:data-[state=active]:border-b-primary md:data-[state=active]:bg-primary md:data-[state=active]:text-primary-foreground">
            <Icon aria-hidden className="size-4 shrink-0" />
            {text[value]}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="min-w-0">
        {mobileBackLink}
        {r.status === "CANCELLED" && (
          <p className="mb-2 text-center text-sm text-danger-700" data-testid="timeline-cancelled">
            {REQUISITIONS_TEXT.cancelRequisition}
            {r.cancelledAt && <> · <time dateTime={r.cancelledAt}>{formatThaiDateTime(r.cancelledAt)}</time></>}
          </p>
        )}
        {/* All panels share one grid cell so wrapping in any tab sets the timeline height. */}
        <div className="grid min-w-0">
          {tabs.map(({ value }) => (
            <TabsContent key={value} value={value} forceMount className="col-start-1 row-start-1 min-w-0 px-3 outline-offset-[-2px] data-[state=inactive]:invisible sm:px-4">
              <TimelineEvents steps={steps[value]} label={text[value]} timestampsOnly />
            </TabsContent>
          ))}
        </div>
      </div>
    </Tabs>
  );
}
