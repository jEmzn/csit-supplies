"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { useId, useState, type FormEvent, type RefObject } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { BriefcaseBusiness, Check, DoorOpen } from "lucide-react";
import type { RequisitionType, Room } from "@/api/types";
import { Modal } from "@/components/patterns/AppDialog";
import { SelectField, TextField } from "@/components/patterns/FormFields";
import { Button } from "@/components/ui/shadcn/button";
import { OTHER_LOCATION, validateRequisitionHeader, type RequisitionDraftHeader } from "@/lib/cart";
import { REQUISITION_TYPE_LABEL } from "@/lib/labels";

const TYPES = [
  { value: "ROOM_ACTIVITY", icon: DoorOpen, testId: "type-room", description: REQUISITIONS_TEXT.roomTypeDescription },
  { value: "OFFICIAL", icon: BriefcaseBusiness, testId: "type-official", description: REQUISITIONS_TEXT.officialTypeDescription },
] as const;

interface Props {
  header: RequisitionDraftHeader;
  rooms: UseQueryResult<Room[]>;
  required: boolean;
  changeButton: RefObject<HTMLButtonElement | null>;
  onConfirm: (header: RequisitionDraftHeader) => void;
  onCancel: () => void;
}

export function RequisitionTypeDialog({ header, rooms, required, changeButton, onConfirm, onCancel }: Props) {
  const formId = useId();
  const [type, setType] = useState<RequisitionType | null>(required ? null : header.type);
  const [details, setDetails] = useState(header);
  const [submitted, setSubmitted] = useState(false);
  const selection = type ? { ...details, type } : null;
  const errors = submitted && selection ? validateRequisitionHeader(selection) : {};
  const typeError = submitted && type === null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (selection && Object.keys(validateRequisitionHeader(selection)).length === 0) onConfirm(selection);
  }

  return (
    <Modal
      open
      title={REQUISITIONS_TEXT.chooseType}
      onClose={onCancel}
      dismissible={!required}
      returnFocusRef={changeButton}
      size="lg"
      testId="requisition-type-dialog"
      footer={
        <>
          {!required && <Button variant="outline" onClick={onCancel}>{COMMON_TEXT.cancel}</Button>}
          <Button type="submit" form={formId} data-testid="confirm-requisition-type">
            {required ? REQUISITIONS_TEXT.continueToMaterials : REQUISITIONS_TEXT.saveChanges}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate>
        <fieldset aria-describedby={typeError ? `${formId}-type-error` : undefined}>
          <legend className="sr-only">{COMMON_TEXT.requisitionType}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {TYPES.map(({ value, icon: Icon, testId, description }) => (
              <label
                key={value}
                data-testid={testId}
                className="relative flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-surface p-3 pr-8 hover:border-primary-300 has-checked:border-primary-800 has-checked:bg-primary-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-500 sm:flex-col sm:p-4 sm:pr-8"
              >
                <input
                  type="radio"
                  name="requisition-type"
                  value={value}
                  checked={type === value}
                  onChange={() => {
                    setType(value);
                    setSubmitted(false);
                  }}
                  className="peer sr-only"
                />
                <Icon className="size-5 shrink-0 text-primary-700 sm:size-6" aria-hidden />
                <span className="min-w-0">
                  <span className="block font-semibold text-primary-800">{REQUISITION_TYPE_LABEL[value]}</span>
                  <span className="block text-sm text-muted">{description}</span>
                </span>
                <Check className="absolute right-3 top-3 hidden size-4 text-primary-800 peer-checked:block" aria-hidden />
              </label>
            ))}
          </div>
          {typeError && <p id={`${formId}-type-error`} role="alert" className="mt-2 text-sm text-danger-700">{REQUISITIONS_TEXT.typeRequired}</p>}
        </fieldset>

        {type === "ROOM_ACTIVITY" && (
          <div className="mt-4 grid gap-3">
            <SelectField
              label={REQUISITIONS_TEXT.roomToUse}
              required
              value={details.room ?? ""}
              onValueChange={(value) => setDetails((prev) => ({ ...prev, room: value === "" ? null : value === OTHER_LOCATION ? OTHER_LOCATION : Number(value) }))}
              error={errors.room}
              data-testid="room-select"
              id="room-select"
            >
              <option value="">{REQUISITIONS_TEXT.chooseRoom}</option>
              {(rooms.data ?? []).map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
              <option value={OTHER_LOCATION}>{REQUISITIONS_TEXT.otherActivityLocationOption}</option>
            </SelectField>
            {rooms.isLoading && <p role="status" className="text-sm text-muted">{REQUISITIONS_TEXT.loadingRooms}</p>}
            {rooms.isError && (
              <div className="flex flex-wrap items-center gap-2 text-sm text-danger-700">
                {REQUISITIONS_TEXT.roomsLoadFailed}
                <Button size="sm" variant="outline" onClick={() => void rooms.refetch()}>{COMMON_TEXT.retry}</Button>
              </div>
            )}
            {details.room === OTHER_LOCATION && (
              <TextField
                label={REQUISITIONS_TEXT.activityLocation}
                required
                maxLength={200}
                placeholder={REQUISITIONS_TEXT.locationExample}
                value={details.otherLocation}
                onChange={(event) => setDetails((prev) => ({ ...prev, otherLocation: event.target.value }))}
                error={errors.otherLocation}
                data-testid="other-location"
                id="other-location"
              />
            )}
          </div>
        )}

        {type === "OFFICIAL" && (
          <div className="mt-4">
            <TextField
              label={REQUISITIONS_TEXT.officialTask}
              required
              maxLength={200}
              placeholder={REQUISITIONS_TEXT.officialTaskExample}
              value={details.officialTask}
              onChange={(event) => setDetails((prev) => ({ ...prev, officialTask: event.target.value }))}
              error={errors.officialTask}
              data-testid="official-task"
              id="official-task"
            />
          </div>
        )}
      </form>
    </Modal>
  );
}
