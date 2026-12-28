import { useId } from "react";
import { Check } from "lucide-react";
import type { FulfillmentMethod, HandoverMethod } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { FULFILLMENT_METHOD_LABEL, HANDOVER_METHOD_LABEL } from "@/constants/status-labels";
import { DatePickerField } from "@/components/patterns/DatePickerField";
import { SelectField, TextAreaField, TextField } from "@/components/patterns/FormFields";
import { cn } from "@/lib/cn";
import { tomorrowBangkok } from "@/lib/date";
import type { FulfillmentDraft, FulfillmentErrors } from "@/lib/fulfillment";
import { useRequisitionRooms } from "./RequisitionTypeFields";

const METHODS: { value: FulfillmentMethod; hint: string }[] = [
  { value: "PICKUP", hint: DELIVERIES_TEXT.pickupHint },
  { value: "DELIVERY", hint: DELIVERIES_TEXT.deliveryHint },
];
const HANDOVERS: { value: HandoverMethod; hint: string }[] = [
  { value: "HAND_OVER", hint: DELIVERIES_TEXT.handOverHint },
  { value: "DROP_OFF", hint: DELIVERIES_TEXT.dropOffHint },
];

function ChoiceCard({ name, checked, label, hint, onSelect, testId, disabled }: {
  name: string;
  checked: boolean;
  label: string;
  hint?: string;
  onSelect: () => void;
  testId: string;
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        "relative flex cursor-pointer items-start gap-2 rounded-card border px-2.5 py-1.5 text-sm leading-snug transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-500",
        checked
          ? "border-primary bg-primary/10 text-primary"
          : "border-line bg-surface text-primary hover:bg-primary-50",
        disabled && "cursor-not-allowed opacity-65",
      )}
      data-testid={testId}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} disabled={disabled} onChange={onSelect} />
      <span className="grid min-w-0 flex-1">
        <span className="font-semibold">{label}</span>
        {hint && <span className={cn("text-[0.8125rem] leading-snug", !checked && "text-muted")}>{hint}</span>}
      </span>
      <Check aria-hidden className={cn("size-4 shrink-0", !checked && "invisible")} />
    </label>
  );
}

/** UC-03 pickup or delivery with place, date, requested hours, handover and note. */
export function FulfillmentFields({ value, room, normalEstimate, normalAvailable, errors, onChange }: {
  value: FulfillmentDraft;
  room: number | null;
  normalEstimate: string;
  normalAvailable: boolean;
  errors: FulfillmentErrors;
  onChange: (next: FulfillmentDraft) => void;
}) {
  const methodGroup = useId();
  const scheduleGroup = useId();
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
            hint={method.value === "DELIVERY" && !normalAvailable ? DELIVERIES_TEXT.noCouriersOnline : method.hint}
            onSelect={() => patch({
              method: method.value,
              ...(method.value === "DELIVERY" && !normalAvailable && { schedule: "ADVANCE" }),
            })}
            testId={`fulfillment-${method.value}`}
          />
        ))}
      </fieldset>

      {isDelivery && (
        <div className="grid gap-2" data-testid="delivery-fields">
          <SelectField
            label={DELIVERIES_TEXT.deliveryPlace}
            hint={value.room === null && room !== null ? DELIVERIES_TEXT.deliveryPlaceHint : undefined}
            required
            value={room ?? ""}
            onValueChange={(next) => patch({ room: next === "" ? null : Number(next) })}
            error={errors.room}
            data-testid="delivery-room-select"
            id="delivery-room-select"
          >
            <option value="">{DELIVERIES_TEXT.chooseDeliveryRoom}</option>
            {(rooms.data ?? []).map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
          </SelectField>
          {rooms.isError && <p className="text-sm text-danger-700">{REQUISITIONS_TEXT.roomsLoadFailed}</p>}
          <fieldset className="grid min-w-0 grid-cols-2 gap-1.5">
            <legend className="mb-1 text-sm font-medium">{DELIVERIES_TEXT.deliverySchedule}</legend>
            <ChoiceCard
              name={scheduleGroup}
              checked={value.schedule === "NORMAL"}
              label={DELIVERIES_TEXT.normalDelivery}
              hint={normalAvailable ? normalEstimate : DELIVERIES_TEXT.noCouriersOnline}
              disabled={!normalAvailable}
              onSelect={() => patch({ schedule: "NORMAL" })}
              testId="delivery-schedule-NORMAL"
            />
            <ChoiceCard
              name={scheduleGroup}
              checked={value.schedule === "ADVANCE"}
              label={DELIVERIES_TEXT.advanceDelivery}
              onSelect={() => patch({ schedule: "ADVANCE" })}
              testId="delivery-schedule-ADVANCE"
            />
          </fieldset>

          {value.schedule === "ADVANCE" ? (
            <>
              <DatePickerField
                label={DELIVERIES_TEXT.deliveryDate}
                required
                min={tomorrowBangkok()}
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
            </>
          ) : <p className="text-sm text-muted">{DELIVERIES_TEXT.normalDeliveryQueue}</p>}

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
            placeholder={DELIVERIES_TEXT.deliveryNotePlaceholder}
            maxLength={500}
            rows={2}
            className="field-sizing-content min-h-16 resize-none"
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
