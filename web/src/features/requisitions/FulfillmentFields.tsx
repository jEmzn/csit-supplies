import { useId } from "react";
import { Check } from "lucide-react";
import type { FulfillmentMethod, HandoverMethod } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { FULFILLMENT_METHOD_LABEL, HANDOVER_METHOD_LABEL } from "@/constants/status-labels";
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
        "relative flex cursor-pointer items-start gap-2 rounded-card border px-2.5 py-1.5 text-sm leading-snug transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-500",
        checked
          ? "border-primary bg-primary text-primary-foreground"
          : "border-line bg-surface text-primary hover:border-primary-300 hover:bg-primary-50",
      )}
      data-testid={testId}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onSelect} />
      <span className="grid min-w-0 flex-1">
        <span className="font-semibold">{label}</span>
        {hint && <span className={cn("text-[0.8125rem] leading-snug", !checked && "text-muted")}>{hint}</span>}
      </span>
      <Check aria-hidden className={cn("size-4 shrink-0", !checked && "invisible")} />
    </label>
  );
}

/** UC-03 pickup or delivery with place, date, requested hours, handover and note. */
export function FulfillmentFields({ value, header, errors, onChange }: {
  value: FulfillmentDraft;
  header: RequisitionDraftHeader;
  errors: FulfillmentErrors;
  onChange: (next: FulfillmentDraft) => void;
}) {
  const methodGroup = useId();
  const handoverGroup = useId();
  const isDelivery = value.method === "DELIVERY";
  const rooms = useRequisitionRooms(isDelivery);
  const patch = (next: Partial<FulfillmentDraft>) => onChange({ ...value, ...next });

  return (
    <div className="grid min-w-0 gap-2" data-testid="fulfillment-fields">
      <fieldset className="grid gap-1.5">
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
        <div className="grid gap-2" data-testid="delivery-fields">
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

          <fieldset className="grid min-w-0 grid-cols-2 gap-2">
            <legend className="mb-1 text-sm font-medium">{DELIVERIES_TEXT.deliveryTime}</legend>
            <TextField
              type="time"
              label={DELIVERIES_TEXT.deliveryStartTime}
              required
              value={value.startTime}
              onChange={(event) => patch({ startTime: event.target.value })}
              error={errors.startTime}
              data-testid="delivery-start-time"
              id="delivery-start-time"
              className="min-w-0 px-2"
            />
            <TextField
              type="time"
              label={DELIVERIES_TEXT.deliveryEndTime}
              required
              value={value.endTime}
              onChange={(event) => patch({ endTime: event.target.value })}
              error={errors.endTime}
              data-testid="delivery-end-time"
              id="delivery-end-time"
              className="min-w-0 px-2"
            />
          </fieldset>

          <fieldset className="grid gap-1.5">
            <legend className="mb-1 text-sm font-medium">{DELIVERIES_TEXT.handoverMethod}</legend>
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
