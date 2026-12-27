import { CircleCheckBig, CircleX, Clock3, PackageCheck, PackageOpen, Truck, UserCheck } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import type { PurchaseRequestStatus, RequisitionStatus } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { Card, CardHeader } from "@/components/ui/shadcn/card";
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
  RECEIVED: CircleCheckBig,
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

export function RequestDetailLayout({ heading, status, info, tracking, trackingAction, itemsLabel, children }: {
  heading: DetailHeadingProps;
  status: { code: RequisitionStatus | PurchaseRequestStatus; label: string };
  info: ComponentProps<typeof DetailList>["items"];
  tracking: ReactNode;
  trackingAction?: ReactNode;
  itemsLabel: string;
  children: ReactNode;
}) {
  const StatusIcon = STATUS_ICONS[status.code];

  return (
    <div className="grid min-w-0 flex-1 gap-3 sm:gap-4 lg:min-h-0 lg:grid-cols-[clamp(16rem,27%,24rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      <section aria-label={heading.title} className="flex min-w-0 flex-col lg:min-h-0">
        <Card className="@container/request-info min-h-0 min-w-0 flex-1 gap-0 overflow-hidden py-0">
          <CardHeader className="shrink-0 bg-primary-50 px-4 py-3">
            <RequestDetailHeading {...heading} />
          </CardHeader>
          <DetailList
            className="min-h-0 grid-cols-1 content-start gap-x-6 gap-y-3.5 p-4 sm:grid-cols-1 lg:overflow-y-auto @min-[23rem]/request-info:grid-cols-2 [&>div]:min-w-0 [&_dd]:mt-0.5 [&_dd]:text-sm [&_dd]:leading-relaxed [&_dd]:wrap-break-word [&_dt]:text-[0.8125rem] [&_dt]:leading-snug"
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
        </Card>
      </section>
      <div className="flex min-w-0 flex-col gap-3 sm:gap-4 lg:min-h-0">
        <CardSection title={REQUISITIONS_TEXT.trackStatus} actions={trackingAction} className="min-w-0 shrink-0 p-3 sm:p-4">
          {tracking}
        </CardSection>
        <CardSection className="flex min-w-0 flex-1 flex-col gap-0 overflow-hidden p-2 sm:p-3 lg:min-h-0">
          <TableViewport label={itemsLabel} className="min-h-0 overscroll-auto max-lg:flex-none max-lg:overflow-visible">
            {children}
          </TableViewport>
        </CardSection>
      </div>
    </div>
  );
}
