"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import type { PurchaseRequest, PurchaseRequestStatus } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { formatThaiDate, formatThaiDateTime } from "@/lib/date";
import { purchaseStatusLabel, requisitionStatusLabel, requisitionTypeLabel } from "@/lib/labels";
import { HorizontalStatusTimeline, type StatusTimelineStep } from "@/components/patterns/HorizontalStatusTimeline";
import { CardSection, DetailList } from "@/components/patterns/PageSections";
import { MaterialThumbnail } from "@/components/patterns/MaterialThumbnail";
import { RequestDetailHeading, RequestDetailLayout } from "@/components/patterns/RequestDetailLayout";
import { Pill, StatusBadge } from "@/components/patterns/StatusBadge";
import { TableViewport } from "@/components/patterns/TableViewport";
import { Button } from "@/components/ui/shadcn/button";
import { SupplyRating, useSupplyRatings } from "@/features/supply-reviews/SupplyRating";
import { purchaseMaterials } from "./purchase-materials";

type TimelineAction = { status: PurchaseRequestStatus; content: ReactNode };

export function PurchaseRequestDetails({ request, backHref, officer = false, timelineAction, trackingAction, trackingNotice }: {
  request: PurchaseRequest;
  backHref: string;
  officer?: boolean;
  timelineAction?: TimelineAction;
  trackingAction?: ReactNode;
  trackingNotice?: ReactNode;
}) {
  const heading = {
    title: PURCHASE_TEXT.requestInfo,
    back: { href: backHref, label: PURCHASE_TEXT.backToList },
    reference: { label: PURCHASE_TEXT.requestNumber, number: PURCHASE_TEXT.requestCode(request.id) },
  };
  const items = purchaseMaterials(request);
  // DONE needs the stock to be there first: the officer records receipts (any quantity) via this shortcut
  const hasCatalogueItems = items.some((item) => item.materialId !== null);
  const showReceipt = officer && hasCatalogueItems;
  const materials = useQuery({
    queryKey: ["materials", "all"],
    queryFn: api.allMaterials,
    enabled: hasCatalogueItems,
  });
  const ratings = useSupplyRatings(showReceipt);
  const imageById = new Map(materials.data?.map((material) => [material.id, material.imageUrl]));
  const steps: { status: PurchaseRequestStatus; at: string | null | undefined; by?: string }[] = request.status === "CANCELLED"
    ? [
      { status: "PENDING", at: request.createdAt },
      { status: "CANCELLED", at: request.cancelledAt, by: request.requester.name },
    ]
    : [
      { status: "PENDING", at: request.createdAt },
      { status: "IN_PROGRESS", at: request.startedAt, by: request.startedBy?.name },
      { status: "DONE", at: request.completedAt, by: request.completedBy?.name },
    ];
  const currentPosition = steps.findIndex((step) => step.status === request.status);
  const timelineSteps: StatusTimelineStep[] = steps.map((step, index) => {
    const reached = index <= currentPosition;
    const detail = step.at
      ? <><time dateTime={step.at}>{formatThaiDateTime(step.at)}</time>{COMMON_TEXT.detailSuffix(step.by)}</>
      : reached ? COMMON_TEXT.unavailable : null;
    return {
      key: step.status,
      title: purchaseStatusLabel(step.status),
      tone: step.status === "CANCELLED" ? "cancel" : reached ? "done" : "todo",
      detail,
      current: step.status === request.status,
      action: timelineAction?.status === step.status ? timelineAction.content : undefined,
    };
  });

  const fullWidth = officer ? undefined : "col-span-full";
  const info = [
    { label: PURCHASE_TEXT.requester, value: request.requester.name, testId: "pr-requester" },
    { label: PURCHASE_TEXT.requestedOn, value: formatThaiDateTime(request.createdAt) },
    { label: PURCHASE_TEXT.neededDate, value: formatThaiDate(request.neededDate) },
    { label: PURCHASE_TEXT.reason, value: request.reason, className: fullWidth },
    {
      label: PURCHASE_TEXT.usageSection,
      value: request.requisitionType
        ? [requisitionTypeLabel(request.requisitionType), request.location].filter(Boolean).join(COMMON_TEXT.middleDot)
        : null,
      testId: "pr-usage",
      className: fullWidth,
    },
    { label: PURCHASE_TEXT.autoRequisition, value: autoRequisition(request, officer), testId: "pr-auto-requisition", className: fullWidth },
  ];
  const timeline = <HorizontalStatusTimeline label={PURCHASE_TEXT.timelineLabel} steps={timelineSteps} />;
  const table = (
    <table className="rtable md:text-sm md:[&_td]:py-2 md:[&_th]:py-2">
      <thead>
        <tr>
          <th>{PURCHASE_TEXT.materialName}</th>
          <th>{PURCHASE_TEXT.materialType}</th>
          <th>{PURCHASE_TEXT.details}</th>
          <th className="num">{COMMON_TEXT.quantity}</th>
          {showReceipt && <th>{COMMON_TEXT.recordReceipt}</th>}
        </tr>
      </thead>
      <tbody>
        {items.map((item, index) => (
          <tr key={index}>
            <td data-label="">
              <div className="flex items-center gap-2 text-left md:gap-3">
                <MaterialThumbnail src={item.materialId === null ? undefined : imageById.get(item.materialId)} />
                <div className="min-w-0 wrap-break-word">
                  <span className="font-semibold" data-testid="pr-material">{item.materialName}</span>
                  {item.materialId !== null && <SupplyRating materialId={item.materialId} materialName={item.materialName} summary={ratings.get(item.materialId)} />}
                </div>
              </div>
            </td>
            <td data-label={PURCHASE_TEXT.materialType}>
              <Pill tone={item.materialId ? "info" : "neutral"}>{item.materialId ? PURCHASE_TEXT.inCatalogue : PURCHASE_TEXT.outsideCatalogue}</Pill>
            </td>
            <td data-label={PURCHASE_TEXT.details}>{item.spec || COMMON_TEXT.unavailable}</td>
            <td className="num" data-label={COMMON_TEXT.quantity}><span data-testid="pr-quantity-value">{item.quantity} {item.unit}</span></td>
            {showReceipt && (
              <td data-label={COMMON_TEXT.recordReceipt}>
                {item.materialId ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/officer/stock?receiveMaterialId=${item.materialId}`} data-testid="go-receive">{COMMON_TEXT.recordReceipt}</Link>
                  </Button>
                ) : COMMON_TEXT.unavailable}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );

  if (!officer) {
    const quantity = items.reduce((total, item) => total + item.quantity, 0);
    return (
      <RequestDetailLayout
        heading={heading}
        status={{ code: request.status, label: purchaseStatusLabel(request.status) }}
        info={[
          ...info,
          { label: REQUISITIONS_TEXT.itemCount, value: items.length, testId: "pr-item-count" },
          { label: REQUISITIONS_TEXT.totalQuantity, value: REQUISITIONS_TEXT.totalUnits(quantity), testId: "pr-total-quantity" },
        ]}
        tracking={<>{timeline}{trackingNotice}</>}
        trackingAction={trackingAction}
        itemsLabel={COMMON_TEXT.materialList}
      >
        {table}
      </RequestDetailLayout>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <CardSection className="grid gap-2 p-2.5 sm:p-3">
        <RequestDetailHeading {...heading} actions={<StatusBadge kind="purchase" status={request.status} />} />
        <DetailList className="grid-cols-2 gap-x-4 gap-y-2 text-sm xl:grid-cols-4 [&_dd]:wrap-break-word" items={info} />
        <section className="min-w-0 border-t border-line pt-2">
          <h2 className="mb-2 text-sm font-semibold text-primary">{REQUISITIONS_TEXT.trackStatus}</h2>
          {timeline}
        </section>
      </CardSection>
      <CardSection className="min-w-0 shrink-0 grow overflow-hidden p-2 sm:p-3">
        <TableViewport label={COMMON_TEXT.materialList} className="min-h-0 overscroll-auto">
          {table}
        </TableViewport>
      </CardSection>
    </div>
  );
}

/** Link to the requisition created on DONE, or why there is none (yet). */
function autoRequisition(request: PurchaseRequest, officer: boolean): ReactNode {
  if (request.requisition) {
    const href = officer ? `/officer/requisitions/${request.requisition.id}` : `/requisitions/${request.requisition.id}`;
    return (
      <Link href={href} className="text-primary-800 underline underline-offset-2" data-testid="pr-requisition-link">
        {request.requisition.number} ({requisitionStatusLabel(request.requisition.status)})
      </Link>
    );
  }
  if (request.status !== "DONE" && request.status !== "CANCELLED" && request.requisitionType) return PURCHASE_TEXT.autoRequisitionWaiting;
  return PURCHASE_TEXT.autoRequisitionNone;
}
