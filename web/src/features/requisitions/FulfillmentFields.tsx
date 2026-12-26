import { useId } from "react";
import { Check } from "lucide-react";
import type { DeliverySlot, FulfillmentMethod, HandoverMethod } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { DELIVERY_SLOT_LABEL, FULFILLMENT_METHOD_LABEL, HANDOVER_METHOD_LABEL } from "@/constants/status-labels";
import { DatePickerField } from "@/components/patterns/DatePickerField";
import { SelectField, TextAreaField, TextField } from "@/components/patterns/FormFields";
import { OTHER_LOCATION, type RequisitionDraftHeader } from "@/lib/cart";
import { cn } from "@/lib/cn";
import { todayBangkok } from "@/lib/date";
import { withDeliveryDefaults, type FulfillmentDraft, type FulfillmentErrors } from "@/lib/fulfillment";
import { useRequisitionRooms } from "./RequisitionTypeFields";

const METHODS: { value: FulfillmentMethod; hint: string }[] = [
  { value: "PICKUP", hint: DELIVERIES_TEXT.pickupHint },
  { value: "DELIVERY", hint: DELIVERIES_TEXT.deliveryHint },
];
const SLOTS: DeliverySlot[] = ["MORNING", "AFTERNOON", "ANY"];
const HANDOVERS: { value: HandoverMethod; hint: string }[] = [
  { value: "HAND_OVER", hint: DELIVERIES_TEXT.handOverHint },
  { value: "DROP_OFF", hint: DELIVERIES_TEXT.dropOffHint },
];

function ChoiceCard({ name, checked, label, hint, onSelect, testId }: {
  name: string;
  checked: boolean;
  label: string;
  hint?: string;
  onSelect: () => void;
  testId: string;
}) {
  return (
    <label
      className={cn(
        "relative flex cursor-pointer items-start gap-2 rounded-md border p-2 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-500",
        checked ? "border-primary-500 bg-primary-50" : "border-line bg-surface hover:border-primary-300",
      )}
      data-testid={testId}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onSelect} />
      <span className="grid min-w-0 flex-1 gap-0.5 px-1">
        <span className="font-semibold text-primary">{label}</span>
        {hint && <span className="text-[0.8125rem] leading-snug text-muted">{hint}</span>}
      </span>
      <Check aria-hidden className={cn("size-4 shrink-0 text-primary", !checked && "invisible")} />
    </label>
  );
}

/** UC-03 delivery extension: "มารับเอง" (default) or "ให้จัดส่ง" with place, date, slot, handover and note. */
export function FulfillmentFields({ value, header, errors, onChange }: {
  value: FulfillmentDraft;
  header: RequisitionDraftHeader;
  errors: FulfillmentErrors;
  onChange: (next: FulfillmentDraft) => void;
}) {
  const methodGroup = useId();
  const slotGroup = useId();
  const handoverGroup = useId();
  const isDelivery = value.method === "DELIVERY";
  const rooms = useRequisitionRooms(isDelivery);
  const patch = (next: Partial<FulfillmentDraft>) => onChange({ ...value, ...next });

  return (
    <div className="grid min-w-0 gap-3" data-testid="fulfillment-fields">
      <fieldset className="grid gap-2">
        <legend className="sr-only">{DELIVERIES_TEXT.fulfillmentMethod}</legend>
        {METHODS.map((method) => (
          <ChoiceCard
            key={method.value}
            name={methodGroup}
            checked={value.method === method.value}
            label={FULFILLMENT_METHOD_LABEL[method.value]}
            hint={method.hint}
            onSelect={() => onChange(method.value === "DELIVERY" ? withDeliveryDefaults(value, header) : { ...value, method: "PICKUP" })}
            testId={`fulfillment-${method.value}`}
          />
        ))}
      </fieldset>

      {isDelivery && (
        <div className="grid gap-3 border-t border-line pt-3" data-testid="delivery-fields">
          <SelectField
            label={DELIVERIES_TEXT.deliveryPlace}
            hint={DELIVERIES_TEXT.deliveryPlaceHint}
            required
            value={value.room ?? ""}
            onValueChange={(next) => patch({ room: next === "" ? null : next === OTHER_LOCATION ? OTHER_LOCATION : Number(next) })}
            error={errors.room}
            data-testid="delivery-room-select"
            id="delivery-room-select"
          >
            <option value="">{DELIVERIES_TEXT.chooseDeliveryRoom}</option>
            {(rooms.data ?? []).map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
            <option value={OTHER_LOCATION}>{DELIVERIES_TEXT.otherDeliveryPlaceOption}</option>
          </SelectField>
          {rooms.isError && <p className="text-sm text-danger-700">{REQUISITIONS_TEXT.roomsLoadFailed}</p>}
          {value.room === OTHER_LOCATION && (
            <TextField
              label={DELIVERIES_TEXT.otherDeliveryPlace}
              required
              maxLength={200}
              placeholder={DELIVERIES_TEXT.otherDeliveryPlaceExample}
              value={value.otherLocation}
              onChange={(event) => patch({ otherLocation: event.target.value })}
              error={errors.otherLocation}
              data-testid="delivery-other-location"
              id="delivery-other-location"
            />
          )}

          <DatePickerField
            label={DELIVERIES_TEXT.deliveryDate}
            required
            min={todayBangkok()}
            value={value.date}
            onValueChange={(date) => patch({ date })}
            error={errors.date}
            data-testid="delivery-date"
            id="delivery-date"
          />

          <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">{DELIVERIES_TEXT.deliverySlot}</legend>
            <div className="grid grid-cols-3 gap-2">
              {SLOTS.map((slot) => (
                <label
                  key={slot}
                  className={cn(
                    "relative flex min-h-11 cursor-pointer items-center justify-center rounded-md border px-2 text-center text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-500",
                    value.slot === slot ? "border-primary-500 bg-primary-50 font-semibold text-primary" : "border-line bg-surface hover:border-primary-300",
                  )}
                  data-testid={`delivery-slot-${slot}`}
                >
                  <input type="radio" name={slotGroup} className="sr-only" checked={value.slot === slot} onChange={() => patch({ slot })} />
                  {DELIVERY_SLOT_LABEL[slot]}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-sm font-medium">{DELIVERIES_TEXT.handoverMethod}</legend>
            {HANDOVERS.map((handover) => (
              <ChoiceCard
                key={handover.value}
                name={handoverGroup}
                checked={value.handoverMethod === handover.value}
                label={HANDOVER_METHOD_LABEL[handover.value]}
                hint={handover.hint}
                onSelect={() => patch({ handoverMethod: handover.value })}
                testId={`delivery-handover-${handover.value}`}
              />
            ))}
          </fieldset>

          <TextAreaField
            label={DELIVERIES_TEXT.deliveryNote}
            hint={DELIVERIES_TEXT.deliveryNoteHint}
            maxLength={500}
            rows={2}
            value={value.note}
            onChange={(event) => patch({ note: event.target.value })}
            data-testid="delivery-note"
            id="delivery-note"
          />
        </div>
      )}
    </div>
  );
}
