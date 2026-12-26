"use client";

import { Camera, X } from "lucide-react";
import { useRef, useState } from "react";
import type { HandoverMethod } from "@/api/types";
import type { DeliverRequest } from "@/api/endpoints";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { HANDOVER_METHOD_LABEL } from "@/constants/status-labels";
import { TextAreaField } from "@/components/patterns/FormFields";
import { Button } from "@/components/ui/shadcn/button";
import { FieldError } from "@/components/ui/shadcn/field";
import { useBlobImage } from "./DeliveryPhotos";
import { validateDeliverForm, type DeliverFormErrors, type DeliverFormValues } from "./deliver-form";

function PhotoPreview({ file, index, onRemove, disabled }: { file: File; index: number; onRemove: () => void; disabled?: boolean }) {
  const { img } = useBlobImage(file);
  return (
    <li className="relative">
      {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
      <img ref={img} alt={DELIVERIES_TEXT.photoAlt(index)} className="aspect-square w-full rounded-md border border-line object-cover" data-testid="photo-preview" />
      <Button type="button" size="icon" variant="outline" className="absolute end-1 top-1 size-8 bg-surface" onClick={onRemove} disabled={disabled} aria-label={DELIVERIES_TEXT.removePhoto(index)}>
        <X aria-hidden />
      </Button>
    </li>
  );
}

/**
 * UC-10: ส่งมอบตามวิธีส่งมอบที่ผู้เบิกเลือก (BR-D7) → [วางไว้: แนบรูปหลักฐาน 1 รูป]
 * → ระบุหมายเหตุจากผู้จัดส่ง (ไม่บังคับ) → ยืนยันการจัดส่ง
 */
export function DeliverForm({ method, submitting, onSubmit }: {
  method: HandoverMethod;
  submitting: boolean;
  onSubmit: (body: DeliverRequest) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<DeliverFormValues>({ note: "", photo: null });
  const [errors, setErrors] = useState<DeliverFormErrors>({});
  const [attempted, setAttempted] = useState(false);
  const dropOff = method === "DROP_OFF";

  const update = (patch: Partial<DeliverFormValues>) => {
    const next = { ...values, ...patch };
    setValues(next);
    if (attempted) setErrors(validateDeliverForm(next, method));
  };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setAttempted(true);
    const found = validateDeliverForm(values, method);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    onSubmit({
      note: values.note.trim() || undefined,
      photos: dropOff && values.photo ? [values.photo] : [],
    });
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-3" data-testid="deliver-form">
      <div className="grid gap-0.5 rounded-md border border-primary-500 bg-primary-50 p-2 text-sm" data-testid="deliver-method">
        <span className="text-[0.8125rem] text-muted">{DELIVERIES_TEXT.deliverMethod}</span>
        <span className="font-semibold text-primary">{HANDOVER_METHOD_LABEL[method]}</span>
        <span className="text-[0.8125rem] leading-snug text-muted">{dropOff ? DELIVERIES_TEXT.deliverDropOffHint : DELIVERIES_TEXT.deliverHandOverHint}</span>
      </div>

      {dropOff && (
        <div className="relative grid gap-2">
          <p className="text-sm font-medium">
            {DELIVERIES_TEXT.photos}
            <span className="text-danger-700"> *</span>
          </p>
          <p className="text-[0.8125rem] text-muted">{DELIVERIES_TEXT.photosHint}</p>
          {values.photo && (
            <ul className="grid max-w-md grid-cols-3 gap-2">
              <PhotoPreview file={values.photo} index={1} disabled={submitting} onRemove={() => update({ photo: null })} />
            </ul>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="sr-only"
            tabIndex={-1}
            data-testid="photo-input"
            onChange={(event) => {
              const picked = event.target.files?.[0] ?? null;
              event.target.value = "";
              if (picked) update({ photo: picked });
            }}
          />
          {!values.photo && (
            <Button type="button" variant="outline" className="justify-self-start" disabled={submitting} onClick={() => fileInput.current?.click()} data-testid="add-photo">
              <Camera aria-hidden />
              {DELIVERIES_TEXT.addPhoto}
            </Button>
          )}
          {errors.photos && <FieldError data-testid="error-photos">{errors.photos}</FieldError>}
        </div>
      )}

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

      <Button type="submit" variant="accent" loading={submitting} data-testid="confirm-delivery">
        {DELIVERIES_TEXT.confirmDelivery}
      </Button>
    </form>
  );
}
