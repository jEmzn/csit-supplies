import { CircleCheckBig, CircleX, Clock3, PackageCheck, PackageOpen, Truck, UserCheck } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import type { PurchaseRequestStatus, RequisitionStatus } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { Card, CardHeader } from "@/components/ui/shadcn/card";
import { cn } from "@/lib/cn";
import { CardSection, DetailList, PageBackLink } from "./PageSections";
import { TableViewport } from "./TableViewport";

const STATUS_ICONS = {
  PENDING: Clock3,
  ACKNOWLEDGED: PackageOpen,
  IN_PROGRESS: PackageOpen,
  PREPARED: PackageCheck,
  DONE: PackageCheck,
  ASSIGNED: UserCheck,
  OUT_FOR_DELIVERY: Truck,
  DELIVERED: CircleCheckBig,
  CANCELLED: CircleX,
};

type DetailHeadingProps = {
  title: string;
  back: ComponentProps<typeof PageBackLink>;
  reference?: { label: string; number: string };
  actions?: ReactNode;
};

export function RequestDetailHeading({ title, back, reference, actions }: DetailHeadingProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div className="flex min-w-0 items-center gap-2 [&>a]:shrink-0">
        <PageBackLink {...back} />
        <div className="min-w-0">
          {reference ? (
            <>
              <span className="block text-base font-bold text-primary-800">{title}</span>
              <h1 aria-label={`${reference.label} ${reference.number}`} className="text-sm font-semibold text-primary" data-testid="page-title">
                {reference.number}
              </h1>
            </>
          ) : <h1 className="text-base font-bold text-primary-800" data-testid="page-title">{title}</h1>}
        </div>
      </div>
      {actions}
    </div>
  );
}

export function RequestDetailFallback({ title, back, children }: Pick<DetailHeadingProps, "title" | "back"> & { children: ReactNode }) {
  return (
    <Card className="gap-2 p-3 sm:p-4">
      <RequestDetailHeading title={title} back={back} />
      {children}
    </Card>
  );
}

export function RequestDetailLayout({ heading, status, info, tracking, trackingAction, itemsLabel, variant, children }: {
  heading: DetailHeadingProps;
  status: { code: RequisitionStatus | PurchaseRequestStatus; label: string };
  info: ComponentProps<typeof DetailList>["items"];
  tracking: ReactNode;
  trackingAction?: ReactNode;
  itemsLabel: string;
  variant?: "requester-requisition";
  children: ReactNode;
}) {
  const StatusIcon = STATUS_ICONS[status.code];
  const requesterRequisition = variant === "requester-requisition";

  const detailList = (
    <DetailList
      className={requesterRequisition
        ? "mt-2 min-h-0 grid-cols-1 content-start gap-0 rounded-md border border-line bg-surface sm:grid-cols-1 [&>div]:px-3 [&>div]:grid [&>div]:min-w-0 [&>div]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] [&>div]:items-baseline [&>div]:gap-x-3 [&>div]:border-b [&>div]:border-line [&>div]:py-2 [&>div:last-child]:border-b-0 [&_dd]:min-w-0 [&_dd]:text-sm [&_dd]:wrap-break-word [&_dt]:min-w-0 [&_dt]:text-[0.8125rem] [&_dt]:wrap-break-word"
        : "min-h-0 grid-cols-1 content-start gap-x-6 gap-y-3.5 p-4 sm:grid-cols-1 lg:overflow-y-auto @min-[23rem]/request-info:grid-cols-2 [&>div]:min-w-0 [&_dd]:mt-0.5 [&_dd]:text-sm [&_dd]:leading-relaxed [&_dd]:wrap-break-word [&_dt]:text-[0.8125rem] [&_dt]:leading-snug"}
      items={[
        {
          label: COMMON_TEXT.status,
          value: (
            <span className="inline-flex items-start gap-1.5 font-semibold text-primary" data-testid="status-badge" data-status={status.code}>
              <StatusIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {status.label}
            </span>
          ),
        },
        ...info,
      ]}
    />
  );

  const information = requesterRequisition ? (
    <section aria-label={heading.title} className="min-w-0 border-t border-line pt-2 lg:col-start-1 lg:row-start-1 lg:border-t-0 lg:border-r lg:pr-3 lg:pt-0">
      <div className="flex min-h-10 items-center gap-2 rounded-card bg-primary px-3 py-1 text-primary-foreground md:px-2">
        <div className="hidden shrink-0 md:flex [&_a]:text-primary-foreground [&_a:hover]:bg-primary-foreground/15 [&_a:hover]:text-primary-foreground">
          <PageBackLink {...heading.back} />
        </div>
        <h1 className="text-base font-bold" data-testid="page-title">{heading.title}</h1>
      </div>
      {detailList}
    </section>
  ) : (
    <section aria-label={heading.title} className="flex min-w-0 flex-col lg:min-h-0">
      <Card className="@container/request-info min-h-0 min-w-0 flex-1 gap-0 overflow-hidden py-0">
        <CardHeader className="shrink-0 bg-primary-50 px-4 py-3">
          <RequestDetailHeading {...heading} />
        </CardHeader>
        {detailList}
      </Card>
    </section>
  );

  const itemsTable = (
    <TableViewport label={itemsLabel} className={requesterRequisition ? "min-h-0 flex-none overflow-x-auto overscroll-auto" : "min-h-0 overscroll-auto max-lg:flex-none max-lg:overflow-visible"}>
      {children}
    </TableViewport>
  );

  const trackingAndItems = (
    <div className={cn("flex min-w-0 flex-col", requesterRequisition ? "gap-2 lg:col-start-2 lg:row-start-1" : "gap-3 sm:gap-4 lg:min-h-0")}>
      <CardSection
        title={requesterRequisition ? undefined : REQUISITIONS_TEXT.trackStatus}
        actions={trackingAction}
        className={cn("min-w-0 shrink-0", requesterRequisition
          ? "p-0 pb-2 sm:p-0 sm:pb-2 max-md:-mx-(--app-page-gutter) max-md:rounded-none max-md:border-x-0 max-md:border-t-0"
          : "p-3 sm:p-4")}
      >
        {tracking}
      </CardSection>
      {requesterRequisition ? (
        <div className="min-w-0 border-t border-line pt-2">{itemsTable}</div>
      ) : (
        <CardSection className="flex min-w-0 flex-1 flex-col gap-0 overflow-hidden p-2 sm:p-3 lg:min-h-0">
          {itemsTable}
        </CardSection>
      )}
    </div>
  );

  return (
    <div className={cn(
      "grid min-w-0 flex-1",
      requesterRequisition
        ? "gap-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
        : "gap-3 sm:gap-4 lg:min-h-0 lg:grid-cols-[clamp(16rem,27%,24rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]",
    )}>
      {requesterRequisition ? <>{trackingAndItems}{information}</> : <>{information}{trackingAndItems}</>}
    </div>
  );
}
