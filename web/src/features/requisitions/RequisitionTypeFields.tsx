import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { api } from "@/api/endpoints";
import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { SelectField, TextAreaField, TextField } from "@/components/patterns/FormFields";
import { Button } from "@/components/ui/shadcn/button";
import { FieldError } from "@/components/ui/shadcn/field";
import { OTHER_LOCATION, type HeaderErrors, type RequisitionDraftHeader } from "@/lib/cart";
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
}

export function RequisitionTypeFields({ header, errors, onChange, idPrefix = "", showType = true, focusLocation = false }: Props) {
  const typeGroup = useId();
  const rooms = useQuery({
    queryKey: ["rooms"],
    queryFn: api.rooms,
    enabled: header.type === "ROOM_ACTIVITY",
    staleTime: 5 * 60_000,
  });

  return (
    <div className="grid min-w-0 grid-cols-1 gap-3">
      {showType && <fieldset
        className="min-w-0"
        aria-describedby={errors.type ? `${typeGroup}-error` : undefined}
      >
        <legend className="sr-only">{COMMON_TEXT.requisitionType}</legend>
        {REQUISITION_TYPES.map((type) => (
          <label key={type} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-1 text-sm hover:bg-primary-50">
            <input
              type="radio"
              name={typeGroup}
              className="size-4 shrink-0 accent-primary-800"
              value={type}
              checked={header.type === type}
              onChange={() => onChange({ type })}
              required
            />
            {REQUISITION_TYPE_LABEL[type]}
          </label>
        ))}
        {errors.type && <FieldError id={`${typeGroup}-error`} data-testid={`${idPrefix}error-requisition-type`}>{errors.type}</FieldError>}
      </fieldset>}

      {header.type === "ROOM_ACTIVITY" && (
        <>
          <SelectField
            label={REQUISITIONS_TEXT.roomToUse}
            defaultOpen={focusLocation}
            required
            value={header.room ?? ""}
            onValueChange={(value) => onChange({ room: value === "" ? null : value === OTHER_LOCATION ? OTHER_LOCATION : Number(value) })}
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
              required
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
      )}

      {header.type === "OFFICIAL" && (
        <TextAreaField
          label={REQUISITIONS_TEXT.officialTask}
          autoFocus={focusLocation}
          required
          maxLength={200}
          rows={4}
          className="resize-none"
          placeholder={REQUISITIONS_TEXT.officialTaskExample}
          value={header.officialTask}
          onChange={(event) => onChange({ officialTask: event.target.value })}
          error={errors.officialTask}
          data-testid={`${idPrefix}official-task`}
          id={`${idPrefix}official-task`}
        />
      )}
    </div>
  );
}
