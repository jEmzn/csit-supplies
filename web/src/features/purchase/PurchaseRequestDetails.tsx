import Link from "next/link";
import type { PurchaseRequest } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { formatThaiDate, formatThaiDateTime } from "@/lib/date";
import { HorizontalStatusTimeline, type StatusTimelineStep } from "@/components/patterns/HorizontalStatusTimeline";
import { CardSection, DetailList } from "@/components/patterns/PageSections";
import { Pill, StatusBadge } from "@/components/patterns/StatusBadge";
import { TableViewport } from "@/components/patterns/TableViewport";
import { purchaseMaterials } from "./purchase-materials";
import { cn } from "@/lib/cn";

export function PurchaseRequestDetails({ request, officer = false }: { request: PurchaseRequest; officer?: boolean }) {
  const items = purchaseMaterials(request);
  const steps = [
    { key: "submitted", title: PURCHASE_TEXT.submittedEvent, at: request.createdAt },
    { key: "completed", title: COMMON_TEXT.purchaseDone, at: request.completedAt, by: request.completedBy?.name },
  ];
  const timelineSteps: StatusTimelineStep[] = steps.map(({ key, title, at, by }) => ({
    key,
    title,
    tone: at ? "done" : "todo",
    detail: at ? <><time dateTime={at}>{formatThaiDateTime(at)}</time>{COMMON_TEXT.detailSuffix(by)}</> : REQUISITIONS_TEXT.upcomingEvent,
  }));

  return (
    <div className={officer ? "grid gap-4" : "flex min-w-0 flex-1 flex-col gap-3 sm:gap-4"}>
      <CardSection className={officer ? undefined : "grid gap-3 p-3 sm:p-4"}>
        <DetailList
          className={officer ? undefined : "grid-cols-2 gap-x-4 gap-y-2 text-sm xl:grid-cols-4 [&_dd]:wrap-break-word"}
          items={[
            ...(officer ? [
              { label: PURCHASE_TEXT.requestNumber, value: PURCHASE_TEXT.requestCode(request.id) },
              { label: COMMON_TEXT.status, value: <StatusBadge kind="purchase" status={request.status} /> },
            ] : []),
            { label: PURCHASE_TEXT.requester, value: request.requester.name, testId: "pr-requester" },
            { label: PURCHASE_TEXT.requestedOn, value: formatThaiDateTime(request.createdAt) },
            { label: PURCHASE_TEXT.neededDate, value: formatThaiDate(request.neededDate) },
            { label: PURCHASE_TEXT.reason, value: request.reason },
            ...(officer && request.status === "DONE"
              ? [{ label: PURCHASE_TEXT.completedOn, value: `${formatThaiDateTime(request.completedAt)}${COMMON_TEXT.detailSuffix(request.completedBy?.name)}` }]
              : []),
          ]}
        />
        {!officer && (
          <section className="min-w-0 border-t border-line pt-3">
            <h2 className="mb-3 text-sm font-semibold text-primary">{REQUISITIONS_TEXT.trackStatus}</h2>
            <HorizontalStatusTimeline label={PURCHASE_TEXT.timelineLabel} steps={timelineSteps} />
          </section>
        )}
      </CardSection>
      <CardSection title={officer ? COMMON_TEXT.materialList : undefined} className={officer ? undefined : "min-w-0 shrink-0 grow overflow-hidden p-2 md:p-0"}>
        <TableViewport label={COMMON_TEXT.materialList} className="min-h-0 overscroll-auto">
          <table className={cn("rtable", !officer && "md:text-sm md:[&_td]:py-2 md:[&_th]:py-2")}>
            <thead><tr>
              <th>{COMMON_TEXT.material}</th>
              <th>{PURCHASE_TEXT.materialType}</th>
              <th>{PURCHASE_TEXT.details}</th>
              <th className="num">{COMMON_TEXT.quantity}</th>
              {officer && items.length > 1 && <th>{COMMON_TEXT.recordReceipt}</th>}
            </tr></thead>
            <tbody>
              {items.map((item, index) => (
                <tr key={index}>
                  <td data-label={COMMON_TEXT.material}><span className="font-semibold" data-testid="pr-material">{item.materialName}</span></td>
                  <td data-label={PURCHASE_TEXT.materialType}>
                    <Pill tone={item.materialId ? "info" : "neutral"}>{item.materialId ? PURCHASE_TEXT.inCatalogue : PURCHASE_TEXT.outsideCatalogue}</Pill>
                  </td>
                  <td data-label={PURCHASE_TEXT.details}>{item.spec || COMMON_TEXT.unavailable}</td>
                  <td className="num" data-label={COMMON_TEXT.quantity}><span data-testid="pr-quantity-value">{item.quantity} {item.unit}</span></td>
                  {officer && items.length > 1 && (
                    <td data-label={COMMON_TEXT.recordReceipt}>
                      {item.materialId ? <Link href={`/officer/stock?receiveMaterialId=${item.materialId}`} className="font-semibold text-primary underline-offset-2 hover:underline">{COMMON_TEXT.recordReceipt}</Link> : COMMON_TEXT.unavailable}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </TableViewport>
      </CardSection>
      {officer && (
        <CardSection title={PURCHASE_TEXT.timelineLabel}>
          <ol className="ml-2 border-l-2 border-line">
            {steps.map((step) => (
              <li key={step.key} className="relative pl-5 pb-4 last:pb-0">
                <span aria-hidden className={cn("absolute top-1 -left-2 size-3.5 rounded-full border-2 border-surface ring-1", step.at ? "bg-primary-700 ring-primary-700" : "bg-surface ring-line")} />
                <p className="font-semibold">{step.title}</p>
                <p className="text-sm text-muted">{step.at ? <time dateTime={step.at}>{formatThaiDateTime(step.at)}</time> : REQUISITIONS_TEXT.upcomingEvent}</p>
              </li>
            ))}
          </ol>
        </CardSection>
      )}
    </div>
  );
}
