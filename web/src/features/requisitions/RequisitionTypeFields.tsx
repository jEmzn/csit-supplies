import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { Check } from "lucide-react";
import { api } from "@/api/endpoints";
import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { SelectField, TextField } from "@/components/patterns/FormFields";
import { Button } from "@/components/ui/shadcn/button";
import { FieldError } from "@/components/ui/shadcn/field";
import { OTHER_LOCATION, type HeaderErrors, type RequisitionDraftHeader } from "@/lib/cart";
import { cn } from "@/lib/cn";
import { REQUISITION_TYPE_LABEL } from "@/lib/labels";

const REQUISITION_TYPES = ["ROOM_ACTIVITY", "OFFICIAL"] as const;

interface Props {
  header: RequisitionDraftHeader;
  errors: HeaderErrors;
  onChange: (patch: Partial<RequisitionDraftHeader>) => void;
  /** Prefix for element ids / test ids, so two instances can be on screen at once. */
  idPrefix?: string;
  showType?: boolean;
  focusLocation?: boolean;
  asTabs?: boolean;
}

export function useRequisitionRooms(enabled: boolean) {
  return useQuery({
    queryKey: ["rooms"],
    queryFn: api.rooms,
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function RequisitionTypeFields({ header, errors, onChange, idPrefix = "", showType = true, focusLocation = false, asTabs = false }: Props) {
  const typeGroup = useId();
  const showLocation = header.type === "ROOM_ACTIVITY";
  const rooms = useRequisitionRooms(showLocation);
  const typeError = errors.type && (
    <FieldError id={`${typeGroup}-error`} data-testid={`${idPrefix}error-requisition-type`}>{errors.type}</FieldError>
  );

  const locationFields = showLocation && (
    <>
      <SelectField
        label={REQUISITIONS_TEXT.roomToUse}
        defaultOpen={focusLocation}
        required={header.type === "ROOM_ACTIVITY"}
        value={header.room ?? ""}
        onValueChange={(value) => onChange({
          room: value === "" ? null : value === OTHER_LOCATION ? OTHER_LOCATION : Number(value),
        })}
        error={errors.room}
        data-testid={`${idPrefix}room-select`}
        id={`${idPrefix}room-select`}
      >
        <option value="">{REQUISITIONS_TEXT.chooseRoom}</option>
        {(rooms.data ?? []).map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
        <option value={OTHER_LOCATION}>{REQUISITIONS_TEXT.otherActivityLocationOption}</option>
      </SelectField>
      {rooms.isLoading && <p role="status" className="text-sm text-muted">{REQUISITIONS_TEXT.loadingRooms}</p>}
      {rooms.isError && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-danger-700">
          {REQUISITIONS_TEXT.roomsLoadFailed}
          <Button type="button" size="sm" variant="outline" onClick={() => void rooms.refetch()}>{COMMON_TEXT.retry}</Button>
        </div>
      )}
      {header.room === OTHER_LOCATION && (
        <TextField
          label={REQUISITIONS_TEXT.activityLocation}
          required={header.type === "ROOM_ACTIVITY"}
          maxLength={200}
          placeholder={REQUISITIONS_TEXT.locationExample}
          value={header.otherLocation}
          onChange={(event) => onChange({ otherLocation: event.target.value })}
          error={errors.otherLocation}
          data-testid={`${idPrefix}other-location`}
          id={`${idPrefix}other-location`}
        />
      )}
    </>
  );

  return (
    <div className={cn("grid min-w-0", asTabs ? "gap-2" : "gap-3")}>
      {showType && <fieldset
        className="min-w-0"
        aria-describedby={errors.type ? `${typeGroup}-error` : undefined}
      >
        <legend className="sr-only">{COMMON_TEXT.requisitionType}</legend>
        <div className={asTabs ? "grid grid-cols-2 gap-1.5" : undefined}>
          {REQUISITION_TYPES.map((type) => {
            const selected = header.type === type;
            return (
              <label
                key={type}
                className={cn(
                  "flex min-w-0 cursor-pointer items-center text-sm",
                  asTabs
                    ? "min-h-11 gap-1.5 rounded-card border px-2.5 py-1.5 font-semibold leading-snug transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-500"
                    : "min-h-9 gap-2 rounded-md px-1 hover:bg-primary-50",
                  asTabs && (selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-line bg-surface text-primary hover:border-primary-300 hover:bg-primary-50"),
                )}
                data-testid={asTabs ? `review-type-card-${type}` : undefined}
              >
                <input
                  type="radio"
                  name={typeGroup}
                  className={asTabs ? "sr-only" : "size-4 shrink-0 accent-primary-800"}
                  value={type}
                  checked={selected}
                  onChange={() => onChange({ type })}
                  required
                />
                <span className="min-w-0 wrap-anywhere">{REQUISITION_TYPE_LABEL[type]}</span>
                {asTabs && <Check aria-hidden className={cn("ms-auto size-4 shrink-0", !selected && "invisible")} />}
              </label>
            );
          })}
        </div>
        {typeError}
      </fieldset>}
      {asTabs && showLocation ? <div className="grid gap-1.5">{locationFields}</div> : locationFields}
    </div>
  );
}
