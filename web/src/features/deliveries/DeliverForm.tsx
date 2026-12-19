"use client";

import { Camera, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { HandoverPreference, HandoverResult } from "@/api/types";
import type { DeliverRequest } from "@/api/endpoints";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { HANDOVER_RESULT_LABEL } from "@/constants/status-labels";
import { TextAreaField, TextField } from "@/components/patterns/FormFields";
import { Button } from "@/components/ui/shadcn/button";
import { FieldError } from "@/components/ui/shadcn/field";
import { cn } from "@/lib/cn";
import { useBlobImage } from "./DeliveryPhotos";
import { MAX_PHOTOS, validateDeliverForm, type DeliverFormErrors, type DeliverFormValues } from "./deliver-form";

const RESULTS: { value: HandoverResult; hint: string }[] = [
  { value: "HANDED", hint: DELIVERIES_TEXT.handedHint },
  { value: "LEFT_AT_SPOT", hint: DELIVERIES_TEXT.leftAtSpotHint },
];

function PhotoPreview({ file, index, onRemove, disabled }: { file: File; index: number; onRemove: () => void; disabled?: boolean }) {
  const { img } = useBlobImage(file);
  return (
    <li className="relative">
      {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
      <img ref={img} alt={DELIVERIES_TEXT.photoAlt(index)} className="aspect-square w-full rounded-md border border-line object-cover" data-testid="photo-preview" />
      <Button type="button" size="icon" variant="outline" className="absolute end-1 top-1 size-7 bg-surface" onClick={onRemove} disabled={disabled} aria-label={DELIVERIES_TEXT.removePhoto(index)}>
        <X aria-hidden />
      </Button>
    </li>
  );
}

/** UC-10: ส่งมอบวัสดุ → เลือก "ส่งถึงมือ" หรือ "วางไว้ ณ จุดที่ระบุ" (+ รูป 1–3 รูป) → ยืนยันการจัดส่ง */
export function DeliverForm({ preference, submitting, onSubmit }: {
  preference: HandoverPreference;
  submitting: boolean;
  onSubmit: (body: DeliverRequest) => void;
}) {
  const group = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<DeliverFormValues>({ handoverResult: null, dropSpot: "", note: "", photos: [] });
  const [errors, setErrors] = useState<DeliverFormErrors>({});
  const [attempted, setAttempted] = useState(false);
  const leaveAllowed = preference === "LEAVE_ALLOWED";

  const update = (patch: Partial<DeliverFormValues>) => {
    const next = { ...values, ...patch };
    setValues(next);
    if (attempted) setErrors(validateDeliverForm(next, preference));
  };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setAttempted(true);
    const found = validateDeliverForm(values, preference);
    setErrors(found);
    if (Object.keys(found).length > 0 || !values.handoverResult) return;
    onSubmit({
      handoverResult: values.handoverResult,
      dropSpot: values.handoverResult === "LEFT_AT_SPOT" ? values.dropSpot.trim() : undefined,
      note: values.note.trim() || undefined,
      photos: values.photos,
    });
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-3" data-testid="deliver-form">
      <fieldset className="grid gap-2" disabled={submitting} aria-describedby={errors.handoverResult ? `${group}-error` : undefined}>
        <legend className="mb-1.5 text-sm font-medium">{DELIVERIES_TEXT.handoverResult}</legend>
        {RESULTS.map((result) => {
          const disabled = result.value === "LEFT_AT_SPOT" && !leaveAllowed;
          const checked = values.handoverResult === result.value;
          return (
            <label
              key={result.value}
              className={cn(
                "flex items-start gap-2 rounded-lg border p-3 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-500",
                disabled ? "cursor-not-allowed border-line bg-canvas opacity-70" : "cursor-pointer",
                checked ? "border-primary-500 bg-primary-50" : !disabled && "border-line bg-surface hover:border-primary-300",
              )}
              data-testid={`handover-result-${result.value}`}
            >
              <input type="radio" name={group} className="mt-1 size-4 shrink-0 accent-primary-800" checked={checked} disabled={disabled} onChange={() => update({ handoverResult: result.value })} />
              <span className="grid gap-0.5">
                <span className="font-semibold text-primary">{HANDOVER_RESULT_LABEL[result.value]}</span>
                <span className="text-[0.8125rem] leading-snug text-muted">{disabled ? DELIVERIES_TEXT.leftNotAllowed : result.hint}</span>
              </span>
            </label>
          );
        })}
        {errors.handoverResult && <FieldError id={`${group}-error`} data-testid="error-handover-result">{errors.handoverResult}</FieldError>}
      </fieldset>

      {values.handoverResult === "LEFT_AT_SPOT" && (
        <TextField
          label={DELIVERIES_TEXT.dropSpot}
          required
          maxLength={200}
          placeholder={DELIVERIES_TEXT.dropSpotPlaceholder}
          value={values.dropSpot}
          onChange={(event) => update({ dropSpot: event.target.value })}
          error={errors.dropSpot}
          disabled={submitting}
          data-testid="drop-spot"
          id="drop-spot"
        />
      )}

      {values.handoverResult && (
        <div className="grid gap-2">
          <p className="text-sm font-medium">
            {DELIVERIES_TEXT.photos}
            {values.handoverResult === "LEFT_AT_SPOT" && <span className="text-danger-700"> *</span>}
          </p>
          <p className="text-[0.8125rem] text-muted">{DELIVERIES_TEXT.photosHint}</p>
          {values.photos.length > 0 && (
            <ul className="grid max-w-md grid-cols-3 gap-2">
              {values.photos.map((photo, index) => (
                <PhotoPreview key={`${photo.name}-${index}`} file={photo} index={index + 1} disabled={submitting} onRemove={() => update({ photos: values.photos.filter((_, i) => i !== index) })} />
              ))}
            </ul>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            multiple
            className="sr-only"
            tabIndex={-1}
            data-testid="photo-input"
            onChange={(event) => {
              const picked = Array.from(event.target.files ?? []);
              event.target.value = "";
              update({ photos: [...values.photos, ...picked].slice(0, MAX_PHOTOS) });
            }}
          />
          {values.photos.length < MAX_PHOTOS && (
            <Button type="button" variant="outline" className="justify-self-start" disabled={submitting} onClick={() => fileInput.current?.click()} data-testid="add-photo">
              <Camera aria-hidden />
              {DELIVERIES_TEXT.addPhoto}
            </Button>
          )}
          {errors.photos && <FieldError data-testid="error-photos">{errors.photos}</FieldError>}
        </div>
      )}

      {values.handoverResult && (
        <TextAreaField
          label={DELIVERIES_TEXT.resultNote}
          maxLength={500}
          rows={2}
          placeholder={DELIVERIES_TEXT.resultNotePlaceholder}
          value={values.note}
          onChange={(event) => update({ note: event.target.value })}
          disabled={submitting}
          data-testid="result-note"
          id="result-note"
        />
      )}

      <Button type="submit" variant="accent" loading={submitting} data-testid="confirm-delivery">
        {DELIVERIES_TEXT.confirmDelivery}
      </Button>
    </form>
  );
}
