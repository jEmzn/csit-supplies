"use client";

import { useEffect, useId, useState, type ChangeEvent, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Trash2 } from "lucide-react";
import { ApiError, errorMessage } from "@/api/client";
import { api } from "@/api/endpoints";
import type { Category, CreateMaterialRequest, Material } from "@/api/types";
import { Modal } from "@/components/patterns/AppDialog";
import { SelectField, TextField } from "@/components/patterns/FormFields";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { FieldError } from "@/components/ui/shadcn/field";
import { COMMON_TEXT } from "@/constants/common";
import { STOCK_TEXT } from "@/constants/stock";

const MAX_OPENING_QUANTITY = 2_147_483_647;
const MAX_UNIT_PRICE = 21_474_836.47;
const MAX_REORDER_POINT = 1_000_000;
const DEFAULT_REORDER_POINT = 5;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

type SaveError = { fields?: Record<string, string>; message?: string };
type ImageDraft = { file: File; url: string };
type MaterialRow = {
  id: number;
  code: string;
  name: string;
  categoryId: string;
  unit: string;
  model: string;
  openingQuantity: string;
  reorderPoint: string;
  unitPrice: string;
  image?: ImageDraft;
  invalidImage?: boolean;
};

function materialRow(id: number, material?: Material): MaterialRow {
  return {
    id,
    code: material?.code ?? "",
    name: material?.name ?? "",
    categoryId: material ? String(material.categoryId) : "",
    unit: material?.unit ?? "",
    model: material?.model ?? "",
    openingQuantity: String(material?.openingQuantity ?? 0),
    reorderPoint: String(material?.reorderPoint ?? DEFAULT_REORDER_POINT),
    unitPrice: material?.unitPrice == null ? "" : String(material.unitPrice),
  };
}

function hasValues(row: MaterialRow) {
  return Boolean(row.image || row.invalidImage ||
    (row.openingQuantity && row.openingQuantity !== "0") ||
    (row.reorderPoint && row.reorderPoint !== String(DEFAULT_REORDER_POINT)) ||
    [row.code, row.name, row.categoryId, row.unit, row.model, row.unitPrice].some((value) => value.trim()));
}

function formatPrice(value: string) {
  return value.replace(/^(\d{1,8})(?=\.|$)/, (integer) =>
    integer.replace(/\B(?=(\d{3})+(?!\d))/g, ","));
}

function rowErrors(row: MaterialRow) {
  const fields: Record<string, string> = {};
  if (!row.code.trim()) fields.code = STOCK_TEXT.requiredField;
  if (!row.name.trim()) fields.name = STOCK_TEXT.requiredField;
  if (!row.unit.trim()) fields.unit = STOCK_TEXT.requiredField;
  if (!row.categoryId) fields.categoryId = COMMON_TEXT.selectFromList;
  if (!/^\d+$/.test(row.openingQuantity) || Number(row.openingQuantity) > MAX_OPENING_QUANTITY) {
    fields.openingQuantity = STOCK_TEXT.invalidOpeningQuantity;
  }
  if (!/^\d+$/.test(row.reorderPoint) || Number(row.reorderPoint) > MAX_REORDER_POINT) {
    fields.reorderPoint = STOCK_TEXT.invalidReorderPoint;
  }
  if (row.unitPrice !== "" && (!/^\d+(\.\d{1,2})?$/.test(row.unitPrice) || Number(row.unitPrice) > MAX_UNIT_PRICE)) {
    fields.unitPrice = STOCK_TEXT.invalidUnitPrice;
  }
  if (row.invalidImage) fields.image = STOCK_TEXT.materialImageHint;
  return fields;
}

export function MaterialFormDialog({ material, categories, onClose }: {
  material?: Material;
  categories: Category[];
  onClose: () => void;
}) {
  const client = useQueryClient();
  const formId = useId();
  const [rows, setRows] = useState(() => [materialRow(1, material)]);
  const [errors, setErrors] = useState<Record<number, SaveError>>({});
  const [notice, setNotice] = useState<string>();

  const save = useMutation({
    mutationFn: async (submitted: MaterialRow[]) => {
      const saved: number[] = [];
      const failed: Record<number, SaveError> = {};
      for (const row of submitted) {
        const openingQuantity = Number(row.openingQuantity);
        const body: CreateMaterialRequest = {
          code: row.code.trim(),
          name: row.name.trim(),
          categoryId: Number(row.categoryId),
          unit: row.unit.trim(),
          model: row.model.trim() || null,
          unitPrice: row.unitPrice === "" ? null : Number(row.unitPrice),
          reorderPoint: Number(row.reorderPoint),
          ...((!material || openingQuantity !== (material.openingQuantity ?? 0)) && { openingQuantity }),
        };
        try {
          if (material) await api.updateMaterial(material.id, body, row.image?.file);
          else await api.createMaterial(body, row.image?.file);
          saved.push(row.id);
        } catch (error) {
          failed[row.id] = error instanceof ApiError && error.details.length
            ? { fields: Object.fromEntries(error.details.map(({ field, message }) => [field, message])) }
            : { message: errorMessage(error) };
        }
      }
      return { saved, failed };
    },
    onSuccess: ({ saved, failed }) => {
      if (saved.length) {
        void client.invalidateQueries({ queryKey: ["materials"] });
        void client.invalidateQueries({ queryKey: ["reports", "monthly"] });
        void client.invalidateQueries({ queryKey: ["stock-receipts"] });
      }
      if (Object.keys(failed).length === 0) {
        onClose();
      } else {
        setRows((current) => current.filter((row) => !saved.includes(row.id)));
        setErrors(failed);
        setNotice(saved.length ? STOCK_TEXT.partialMaterialSave(saved.length) : undefined);
      }
    },
  });

  function updateRow(id: number, patch: Partial<MaterialRow>) {
    setRows((current) => {
      const next = current.map((row) => row.id === id ? { ...row, ...patch } : row);
      const last = next[next.length - 1];
      if (!material && hasValues(last)) next.push(materialRow(last.id + 1));
      return next;
    });
    setErrors((current) => ({ ...current, [id]: {} }));
    setNotice(undefined);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const submitted = material ? rows : rows.filter(hasValues);
    setNotice(submitted.length ? undefined : STOCK_TEXT.addMaterialFirst);
    const next: Record<number, SaveError> = {};
    const codes = new Set<string>();
    for (const row of submitted) {
      const fields = rowErrors(row);
      const code = row.code.trim();
      if (code && codes.has(code)) fields.code = STOCK_TEXT.duplicateMaterialCode;
      codes.add(code);
      if (Object.keys(fields).length) next[row.id] = { fields };
    }
    setErrors(next);
    if (submitted.length && !Object.keys(next).length) save.mutate(submitted);
  }

  return (
    <Modal open title={material ? STOCK_TEXT.editMaterial : STOCK_TEXT.addMaterial} busy={save.isPending} onClose={onClose}
      size="xl" className="h-[min(36rem,92dvh)] sm:max-w-6xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>{COMMON_TEXT.cancel}</Button>
          <Button type="submit" form={formId} loading={save.isPending}>{STOCK_TEXT.saveMaterial}</Button>
        </>
      }>
      <form id={formId} onSubmit={submit} noValidate className="grid min-w-0 gap-3">
        {notice && <Alert variant="destructive">{notice}</Alert>}
        {rows.map((row, index) => (
          <MaterialFormRow
            key={row.id}
            row={row}
            index={index + 1}
            categories={categories}
            existingImage={material?.imageUrl}
            openingQuantityHint={material ? STOCK_TEXT.openingQuantityHint : undefined}
            error={errors[row.id]}
            disabled={save.isPending}
            onChange={(patch) => updateRow(row.id, patch)}
            onRemove={material || index === rows.length - 1 ? undefined : () => {
              setRows((current) => current.filter((item) => item.id !== row.id));
              setNotice(undefined);
            }}
          />
        ))}
      </form>
    </Modal>
  );
}

function MaterialFormRow({ row, index, categories, existingImage, openingQuantityHint, error, disabled, onChange, onRemove }: {
  row: MaterialRow;
  index: number;
  categories: Category[];
  existingImage?: string | null;
  openingQuantityHint?: string;
  error?: SaveError;
  disabled: boolean;
  onChange: (patch: Partial<MaterialRow>) => void;
  onRemove?: () => void;
}) {
  const imageId = useId();
  const preview = row.image?.url ?? existingImage;
  const imageError = row.invalidImage ? STOCK_TEXT.materialImageHint : error?.fields?.image;

  useEffect(() => {
    const url = row.image?.url;
    if (url) return () => URL.revokeObjectURL(url);
  }, [row.image]);

  function selectImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const supported = IMAGE_TYPES.includes(file.type) || (!file.type && /\.(png|jpe?g|webp)$/i.test(file.name));
    const valid = supported && file.size > 0 && file.size <= 5 * 1024 * 1024;
    onChange(valid ? { image: { file, url: URL.createObjectURL(file) }, invalidImage: false } : { invalidImage: true });
  }

  function changePrice(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const price = input.value.replaceAll(",", "");
    const display = formatPrice(price);
    if (display !== input.value) {
      const offset = input.value.slice(0, input.selectionStart ?? input.value.length).replaceAll(",", "").length;
      let cursor = 0;
      for (let remaining = offset; cursor < display.length && remaining > 0; cursor++) {
        if (display[cursor] !== ",") remaining--;
      }
      if (event.nativeEvent instanceof InputEvent && event.nativeEvent.inputType === "deleteContentForward" && display[cursor] === ",") {
        cursor++;
      }
      input.value = display;
      input.setSelectionRange(cursor, cursor);
    }
    onChange({ unitPrice: price });
  }

  const fields = error?.fields;
  return (
    <fieldset disabled={disabled} className="grid min-w-0 grid-cols-2 items-start gap-2 rounded-md border border-line p-3 sm:grid-cols-4 lg:grid-cols-[4.5rem_minmax(4.5rem,0.8fr)_minmax(7rem,1.5fr)_minmax(6.5rem,1fr)_minmax(3.5rem,0.6fr)_minmax(4.5rem,0.9fr)_5.5rem_7rem_6.5rem_2rem] [&>[data-slot=field]]:min-w-0">
      <legend className="sr-only">{STOCK_TEXT.materialRow(index)}</legend>
      <div className="grid min-w-0 gap-1">
        <span className="text-sm font-semibold">{STOCK_TEXT.materialImageLabel}</span>
        <input id={imageId} type="file" accept={IMAGE_TYPES.join(",")} className="peer sr-only" aria-label={STOCK_TEXT.materialImage}
          aria-invalid={imageError ? true : undefined} aria-describedby={imageError ? `${imageId}-error` : undefined} onChange={selectImage} />
        <label htmlFor={imageId} title={STOCK_TEXT.materialImageHint} className="relative grid h-11 cursor-pointer place-items-center overflow-hidden rounded-md border border-dashed border-line bg-canvas text-primary hover:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-disabled:cursor-not-allowed">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt={STOCK_TEXT.materialImagePreview} className="absolute inset-0 size-full object-contain" />
          ) : <ImagePlus aria-hidden className="size-5" />}
        </label>
        {imageError && <FieldError id={`${imageId}-error`} className="wrap-break-word">{imageError}</FieldError>}
      </div>
      <TextField label={COMMON_TEXT.code} value={row.code} maxLength={40} aria-required="true" error={fields?.code} onChange={(event) => onChange({ code: event.target.value })} />
      <TextField label={COMMON_TEXT.materialName} value={row.name} maxLength={180} aria-required="true" error={fields?.name} onChange={(event) => onChange({ name: event.target.value })} />
      <SelectField label={COMMON_TEXT.category} value={row.categoryId} error={fields?.categoryId} onValueChange={(categoryId) => onChange({ categoryId })} disabled={disabled}>
        <option value="">{COMMON_TEXT.selectFromList}</option>
        {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
      </SelectField>
      <TextField label={COMMON_TEXT.unit} value={row.unit} maxLength={50} aria-required="true" error={fields?.unit} onChange={(event) => onChange({ unit: event.target.value })} />
      <TextField label={STOCK_TEXT.materialModel} value={row.model} maxLength={180} error={fields?.model} onChange={(event) => onChange({ model: event.target.value })} />
      <TextField label={STOCK_TEXT.openingQuantity} type="number" inputMode="numeric" className="no-number-spinner" min={0} step={1} max={MAX_OPENING_QUANTITY} value={row.openingQuantity} title={openingQuantityHint} error={fields?.openingQuantity} onChange={(event) => onChange({ openingQuantity: event.target.value })} />
      <TextField label={STOCK_TEXT.reorderPoint} type="number" inputMode="numeric" className="no-number-spinner" min={0} step={1} max={MAX_REORDER_POINT} value={row.reorderPoint} hint={STOCK_TEXT.reorderPointHint} error={fields?.reorderPoint} onChange={(event) => onChange({ reorderPoint: event.target.value })} />
      <TextField label={STOCK_TEXT.unitPrice} inputMode="decimal" className="tabular-nums" value={formatPrice(row.unitPrice)} error={fields?.unitPrice} onChange={changePrice} />
      {onRemove && <Button variant="ghost" size="icon" className="size-8 justify-self-end self-end text-danger-700 lg:mt-7 lg:self-start" onClick={onRemove} aria-label={STOCK_TEXT.removeMaterialRow(index)}><Trash2 aria-hidden /></Button>}
      {error?.message && <Alert variant="destructive" className="col-span-full">{error.message}</Alert>}
    </fieldset>
  );
}
