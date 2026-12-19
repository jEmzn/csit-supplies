import { useId } from "react";
import { Check, MapPin } from "lucide-react";
import type { DeliverySlot, FulfillmentMethod, HandoverPreference } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { DELIVERY_SLOT_LABEL, FULFILLMENT_METHOD_LABEL, HANDOVER_PREFERENCE_LABEL } from "@/constants/status-labels";
import { DatePickerField } from "@/components/patterns/DatePickerField";
import { TextAreaField } from "@/components/patterns/FormFields";
import { FieldError } from "@/components/ui/shadcn/field";
import type { RequisitionDraftHeader } from "@/lib/cart";
import { cn } from "@/lib/cn";
import { todayBangkok } from "@/lib/date";
import { canDeliver, type FulfillmentDraft, type FulfillmentErrors } from "@/lib/fulfillment";

const METHODS: { value: FulfillmentMethod; hint: string }[] = [
  { value: "PICKUP", hint: DELIVERIES_TEXT.pickupHint },
  { value: "DELIVERY", hint: DELIVERIES_TEXT.deliveryHint },
];
const SLOTS: DeliverySlot[] = ["MORNING", "AFTERNOON", "ANY"];
const HANDOVERS: { value: HandoverPreference; hint: string }[] = [
  { value: "HAND_ONLY", hint: DELIVERIES_TEXT.handOnlyHint },
  { value: "LEAVE_ALLOWED", hint: DELIVERIES_TEXT.leaveAllowedHint },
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
        "flex items-start gap-2 rounded-lg border p-3 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-500",
        disabled ? "cursor-not-allowed border-line bg-canvas opacity-70" : "cursor-pointer",
        checked ? "border-primary-500 bg-primary-50" : !disabled && "border-line bg-surface hover:border-primary-300",
      )}
      data-testid={testId}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} disabled={disabled} onChange={onSelect} />
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="font-semibold text-primary">{label}</span>
        {hint && <span className="text-[0.8125rem] leading-snug text-muted">{hint}</span>}
      </span>
      <Check aria-hidden className={cn("size-4 shrink-0 text-primary", !checked && "invisible")} />
    </label>
  );
}

/**
 * UC-03 delivery extension: "มารับเอง" (default) or "ให้จัดส่ง" with date, slot, handover and note.
 * The delivery place is locked to the usage place chosen in the requisition type (`usageLocation`).
 */
export function FulfillmentFields({ value, header, usageLocation, errors, onChange }: {
  value: FulfillmentDraft;
  header: RequisitionDraftHeader;
  /** display text of the usage place (room name / typed place), empty when not chosen yet */
  usageLocation: string | undefined;
  errors: FulfillmentErrors;
  onChange: (next: FulfillmentDraft) => void;
}) {
  const methodGroup = useId();
  const slotGroup = useId();
  const handoverGroup = useId();
  const isDelivery = value.method === "DELIVERY";
  const deliverable = canDeliver(header);
  const patch = (next: Partial<FulfillmentDraft>) => onChange({ ...value, ...next });

  return (
    <div className="grid min-w-0 gap-3" data-testid="fulfillment-fields">
      <fieldset className="grid gap-2">
        <legend className="sr-only">{DELIVERIES_TEXT.fulfillmentMethod}</legend>
        {METHODS.map((method) => {
          const disabled = method.value === "DELIVERY" && !deliverable;
          return (
            <ChoiceCard
              key={method.value}
              name={methodGroup}
              checked={value.method === method.value}
              label={FULFILLMENT_METHOD_LABEL[method.value]}
              hint={disabled ? DELIVERIES_TEXT.officialCannotDeliver : method.hint}
              disabled={disabled}
              onSelect={() => patch({ method: method.value })}
              testId={`fulfillment-${method.value}`}
            />
          );
        })}
        {errors.method && <FieldError data-testid="error-fulfillment-method">{errors.method}</FieldError>}
      </fieldset>

      {isDelivery && (
        <div className="grid gap-3 border-t border-line pt-3" data-testid="delivery-fields">
          <div className="grid gap-0.5 text-sm" data-testid="delivery-place">
            <span className="font-medium">{DELIVERIES_TEXT.deliveryPlace}</span>
            <span className={cn("flex items-start gap-1.5", usageLocation ? "font-semibold text-primary" : "text-warning-700")}>
              <MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />
              {usageLocation || DELIVERIES_TEXT.deliveryPlaceNotChosen}
            </span>
            <span className="text-[0.8125rem] text-muted">{DELIVERIES_TEXT.deliveryPlaceFollowsUsage}</span>
          </div>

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
                    "flex min-h-10 cursor-pointer items-center justify-center rounded-md border px-2 text-center text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-500",
                    value.slot === slot ? "border-primary-500 bg-primary-50 font-semibold text-primary" : "border-line bg-surface",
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
            <legend className="mb-1.5 text-sm font-medium">{DELIVERIES_TEXT.handoverPreference}</legend>
            {HANDOVERS.map((handover) => (
              <ChoiceCard
                key={handover.value}
                name={handoverGroup}
                checked={value.handoverPreference === handover.value}
                label={HANDOVER_PREFERENCE_LABEL[handover.value]}
                hint={handover.hint}
                onSelect={() => patch({ handoverPreference: handover.value })}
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
