import type { ReactNode } from "react";
import type { Requisition } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { DELIVERY_SLOT_LABEL, HANDOVER_PREFERENCE_LABEL, HANDOVER_RESULT_LABEL } from "@/constants/status-labels";
import { CardSection, DetailList } from "@/components/patterns/PageSections";
import { formatThaiDate, formatThaiDateTime } from "@/lib/date";

type Delivery = NonNullable<Requisition["delivery"]>;

/** "25 ธ.ค. 2569 · ช่วงเช้า" */
export const deliveryWhen = (d: Pick<Delivery, "date" | "slot">) => `${formatThaiDate(d.date)} · ${DELIVERY_SLOT_LABEL[d.slot]}`;

/** What the requester asked for (UC-03) + what the courier recorded (UC-10). */
export function deliveryInfoItems(d: Delivery): { label: string; value: ReactNode; testId: string; className?: string }[] {
  return [
    { label: DELIVERIES_TEXT.deliveryPlace, value: d.location, testId: "delivery-location" },
    { label: DELIVERIES_TEXT.deliveryDate, value: deliveryWhen(d), testId: "delivery-when" },
    { label: DELIVERIES_TEXT.handoverPreference, value: HANDOVER_PREFERENCE_LABEL[d.handoverPreference], testId: "delivery-handover-preference" },
    ...(d.note ? [{ label: DELIVERIES_TEXT.deliveryNote, value: d.note, testId: "delivery-note-view", className: "col-span-full" }] : []),
    ...(d.courier ? [{ label: DELIVERIES_TEXT.courier, value: d.courier.name, testId: "delivery-courier" }] : []),
    ...(d.deliveredAt ? [{ label: DELIVERIES_TEXT.deliveredAt, value: formatThaiDateTime(d.deliveredAt), testId: "delivery-delivered-at" }] : []),
    ...(d.handoverResult ? [{ label: DELIVERIES_TEXT.handoverResult, value: HANDOVER_RESULT_LABEL[d.handoverResult], testId: "delivery-handover-result" }] : []),
    ...(d.dropSpot ? [{ label: DELIVERIES_TEXT.dropSpot, value: d.dropSpot, testId: "delivery-drop-spot" }] : []),
    ...(d.resultNote ? [{ label: DELIVERIES_TEXT.resultNote, value: d.resultNote, testId: "delivery-result-note", className: "col-span-full" }] : []),
  ];
}

/** Card with the delivery details; `children` is for the evidence photos. */
export function DeliveryDetailsCard({ delivery, children }: { delivery: Delivery; children?: ReactNode }) {
  return (
    <CardSection title={DELIVERIES_TEXT.deliverySummary} className="shrink-0 p-3 sm:p-4" >
      <div data-testid="delivery-details" className="grid gap-3">
        <DetailList className="grid-cols-2 gap-x-4 gap-y-2 text-sm xl:grid-cols-4 [&_dd]:wrap-break-word" items={deliveryInfoItems(delivery)} />
        {children}
      </div>
    </CardSection>
  );
}
