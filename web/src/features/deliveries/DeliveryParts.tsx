import type { ReactNode } from "react";
import type { Requisition } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { DELIVERY_SLOT_LABEL, HANDOVER_METHOD_LABEL } from "@/constants/status-labels";
import { CardSection, DetailList } from "@/components/patterns/PageSections";
import { formatThaiDate, formatThaiDateTime } from "@/lib/date";

type Delivery = NonNullable<Requisition["delivery"]>;

export function deliveryWhen(d: Pick<Delivery, "date" | "slot" | "startTime" | "endTime">): string {
  const time = d.startTime && d.endTime
    ? DELIVERIES_TEXT.timeRange(d.startTime, d.endTime)
    : DELIVERY_SLOT_LABEL[d.slot];
  return `${formatThaiDate(d.date)} · ${time}`;
}

/** What the requester asked for (UC-03) + what the courier recorded (UC-10). */
export function deliveryInfoItems(d: Delivery): { label: string; value: ReactNode; testId: string; className?: string }[] {
  return [
    { label: DELIVERIES_TEXT.deliveryPlace, value: d.location, testId: "delivery-location" },
    { label: DELIVERIES_TEXT.deliveryDate, value: deliveryWhen(d), testId: "delivery-when" },
    { label: DELIVERIES_TEXT.handoverMethod, value: HANDOVER_METHOD_LABEL[d.handoverMethod], testId: "delivery-handover-method" },
    ...(d.note ? [{ label: DELIVERIES_TEXT.deliveryNote, value: d.note, testId: "delivery-note-view", className: "col-span-full" }] : []),
    ...(d.courier ? [{ label: DELIVERIES_TEXT.courier, value: d.courier.name, testId: "delivery-courier" }] : []),
    ...(d.deliveredAt ? [{ label: DELIVERIES_TEXT.deliveredAt, value: formatThaiDateTime(d.deliveredAt), testId: "delivery-delivered-at" }] : []),
    ...(d.resultNote ? [{ label: DELIVERIES_TEXT.resultNote, value: d.resultNote, testId: "delivery-result-note", className: "col-span-full" }] : []),
  ];
}

/** Card with the delivery details; `children` is for the evidence photos. */
export function DeliveryDetailsCard({ delivery, children }: { delivery: Delivery; children?: ReactNode }) {
  return (
    <CardSection title={DELIVERIES_TEXT.deliverySummary} className="shrink-0 p-2.5 sm:p-3 [&_[data-slot=card-header]]:mb-2">
      <div data-testid="delivery-details" className="grid gap-2">
        <DetailList className="grid-cols-2 gap-x-4 gap-y-2 text-sm xl:grid-cols-4 [&_dd]:wrap-break-word" items={deliveryInfoItems(delivery)} />
        {children}
      </div>
    </CardSection>
  );
}
