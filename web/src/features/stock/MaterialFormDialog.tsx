"use client";

import { useEffect, useId, useState, type ChangeEvent, type FormEvent } from "react";
import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Trash2, X } from "lucide-react";
import { ApiError, errorMessage } from "@/api/client";
import { api } from "@/api/endpoints";
import type { Category, CreateMaterialRequest, FundSource, Material } from "@/api/types";
import { Modal } from "@/components/patterns/AppDialog";
import { SelectField, TextAreaField, TextField } from "@/components/patterns/FormFields";
import { UploadImagePreview } from "@/components/patterns/UploadImagePreview";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { FieldError } from "@/components/ui/shadcn/field";
import { COMMON_TEXT } from "@/constants/common";
import { STOCK_TEXT } from "@/constants/stock";
import { FUND_SOURCES, FUND_SOURCE_LABEL } from "@/constants/status-labels";
import { filterNumericInput, sanitizeNumericText } from "@/lib/number-input";
import { cn } from "@/lib/shadcn-utils";
import { categoryKey, MaterialCategoryField } from "./MaterialCategoryField";
import styles from "./MaterialFormDialog.module.css";

const MAX_UNIT_PRICE = 21_474_836.47;
const MAX_RECEIVE_QUANTITY = 2_147_483_647;
const CONTROL_STYLE = cn(styles.control, "rounded-none border-0 border-b border-line bg-transparent px-1 aria-invalid:border-danger-600");
const WRAPPING_TEXT_STYLE = cn(CONTROL_STYLE, "field-sizing-content min-h-11 resize-none wrap-break-word");
const EDIT_CONTROL_STYLE = "h-10 min-h-10 w-full rounded-card text-sm";
const BATCH_COLUMNS = [
  STOCK_TEXT.materialPhoto, COMMON_TEXT.code, COMMON_TEXT.materialName, COMMON_TEXT.category,
  COMMON_TEXT.unit, STOCK_TEXT.materialModel, STOCK_TEXT.receiveQuantity, STOCK_TEXT.unitPrice,
  STOCK_TEXT.reorderPoint, STOCK_TEXT.receiveFundSource, STOCK_TEXT.actions,
];


type SaveError = { fields?: Record<string, string>; message?: string };
type ImageDraft = { file: File; url: string };
type ReceiptDisplay = { quantity: number | null; fund: FundSource | ""; fallback: string };
type MaterialRow = {
  id: number;
  code: string;
  name: string;
  categoryName: string;
  unit: string;
  model: string;
  receiveQuantity: string;
  receiveFundSource: FundSource | "";
  initialReceiptQuantity?: string;
  initialReceiptFundSource?: FundSource;
  unitPrice: string;
  reorderPoint: string;
  image?: ImageDraft;
  invalidImage?: boolean;
};

function materialRow(id: number, material?: Material): MaterialRow {
  return {
    id,
    code: material?.code ?? "",
    name: material?.name ?? "",
    categoryName: material?.categoryName ?? "",
    unit: material?.unit ?? "",
    model: material?.model ?? "",
    receiveQuantity: "",
    receiveFundSource: "",
    unitPrice: material?.unitPrice == null ? "" : String(material.unitPrice),
    reorderPoint: material?.reorderPoint == null ? "" : String(material.reorderPoint),
  };
}

function hasValues(row: MaterialRow) {
  return Boolean(row.image || row.invalidImage ||
    [row.code, row.name, row.categoryName, row.unit, row.model, row.unitPrice, row.reorderPoint, row.receiveQuantity, row.receiveFundSource]
      .some((value) => value.trim()));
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
  if (!row.categoryName.trim()) fields.categoryName = STOCK_TEXT.categoryRequired;
  if (row.receiveQuantity && (!/^\d+$/.test(row.receiveQuantity) || Number(row.receiveQuantity) < 1 || Number(row.receiveQuantity) > MAX_RECEIVE_QUANTITY)) {
    fields.receiveQuantity = COMMON_TEXT.positiveIntegerRequired;
  }
  if (row.receiveQuantity && !row.receiveFundSource) fields.receiveFundSource = STOCK_TEXT.chooseReceiveFund;
  if (!row.receiveQuantity && row.receiveFundSource) fields.receiveQuantity = COMMON_TEXT.positiveIntegerRequired;
  if (row.initialReceiptQuantity !== undefined && (!/^\d+$/.test(row.initialReceiptQuantity) || Number(row.initialReceiptQuantity) > MAX_RECEIVE_QUANTITY)) {
    fields.initialReceiptQuantity = STOCK_TEXT.invalidInitialReceiptQuantity;
  }
  if (row.unitPrice !== "" && (!/^\d+(\.\d{1,2})?$/.test(row.unitPrice) || Number(row.unitPrice) > MAX_UNIT_PRICE)) {
    fields.unitPrice = STOCK_TEXT.invalidUnitPrice;
  }
  if (row.reorderPoint && (!/^\d+$/.test(row.reorderPoint) || Number(row.reorderPoint) < 5 || Number(row.reorderPoint) > 1_000_000)) {
    fields.reorderPoint = STOCK_TEXT.invalidReorderPoint;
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
  const initialReceipt = useQuery({
    queryKey: ["stock-receipts", "initial", material?.id],
    queryFn: material ? () => api.materialInitialReceipt(material.id) : skipToken,
  });
  const receiptStatus = initialReceipt.isPending
    ? COMMON_TEXT.loading
    : initialReceipt.isError ? COMMON_TEXT.loadFailed : COMMON_TEXT.unavailable;
  const receiptDisplay: ReceiptDisplay | undefined = material ? {
    quantity: initialReceipt.data?.quantity ?? null,
    fund: initialReceipt.data?.fundSource ?? "",
    fallback: receiptStatus,
  } : undefined;

  const save = useMutation({
    mutationFn: async (submitted: MaterialRow[]) => {
      const saved: number[] = [];
      const failed: Record<number, SaveError> = {};
      for (const row of submitted) {
        const selected = categories.find(({ name }) => categoryKey(name) === categoryKey(row.categoryName));
        const body: CreateMaterialRequest = {
          code: row.code.trim(),
          name: row.name.trim(),
          ...(selected ? { categoryId: selected.id } : { categoryName: row.categoryName.trim() }),
          unit: row.unit.trim(),
          model: row.model.trim() || null,
          unitPrice: row.unitPrice === "" ? null : Number(row.unitPrice),
          ...(row.reorderPoint && { reorderPoint: Number(row.reorderPoint) }),
          ...(material && row.initialReceiptQuantity !== undefined && Number(row.initialReceiptQuantity) !== initialReceipt.data?.quantity && {
            initialReceiptQuantity: Number(row.initialReceiptQuantity),
          }),
          ...(material && row.initialReceiptFundSource && row.initialReceiptFundSource !== initialReceipt.data?.fundSource && {
            initialReceiptFundSource: row.initialReceiptFundSource,
          }),
          ...(!material && row.receiveQuantity && row.receiveFundSource ? {
            receiveQuantity: Number(row.receiveQuantity),
            receiveFundSource: row.receiveFundSource,
          } : {}),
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
        void client.invalidateQueries({ queryKey: ["categories"] });
        void client.invalidateQueries({ queryKey: ["reports"] });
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
      if (code && codes.has(code) && !row.receiveQuantity) fields.code = STOCK_TEXT.duplicateMaterialCode;
      codes.add(code);
      if (Object.keys(fields).length) next[row.id] = { fields };
    }
    setErrors(next);
    if (submitted.length && !Object.keys(next).length) save.mutate(submitted);
  }

  function renderRow(row: MaterialRow, index: number) {
    return (
      <MaterialFormRow
        key={row.id}
        row={row}
        index={index + 1}
        categories={categories}
        existingImage={material?.imageUrl}
        receiptDisplay={receiptDisplay}
        error={errors[row.id]}
        disabled={save.isPending}
        onChange={(patch) => updateRow(row.id, patch)}
        onRemove={material || index === rows.length - 1 ? undefined : () => {
          setRows((current) => current.filter((item) => item.id !== row.id));
          setNotice(undefined);
        }}
      />
    );
  }

  return (
    <Modal open closeOnOutsideClick={false} title={material ? STOCK_TEXT.editMaterial : STOCK_TEXT.addMaterial} busy={save.isPending} onClose={onClose}
      size={material ? "lg" : "xl"}
      bodyClassName={material ? undefined : "p-0"}
      className={material ? "sm:rounded-card" : "inset-x-2 bottom-2 h-[calc(100dvh_-_1rem)] max-h-none w-auto rounded-card sm:h-[calc(100dvh_-_2rem)] sm:max-w-none sm:rounded-card"}
      footer={
        <>
          <Button variant="outline" className="rounded-card" onClick={onClose} disabled={save.isPending}>{COMMON_TEXT.cancel}</Button>
          <Button type="submit" form={formId} className="rounded-card" loading={save.isPending}>{STOCK_TEXT.saveMaterial}</Button>
        </>
      }>
      <form id={formId} onSubmit={submit} noValidate className="min-w-0">
        {notice && <Alert variant="destructive" className={material ? "mb-3" : "mx-3 my-2"}>{notice}</Alert>}
        {material ? rows.map(renderRow) : (
          <div className="overflow-x-auto" role="region" aria-label={STOCK_TEXT.addMaterial} tabIndex={0}>
            <div className={styles.batchSize}>
              <div className={cn(styles.batchColumns, "items-center bg-primary py-2.5 text-sm font-semibold text-primary-foreground")} aria-hidden="true" data-testid="material-column-headings">
                {BATCH_COLUMNS.map((heading) => <span key={heading}>{heading}</span>)}
              </div>
              <ul role="list" className="divide-y divide-line">
                {rows.map((row, index) => <li key={row.id} className="py-1.5">{renderRow(row, index)}</li>)}
              </ul>
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}

function MaterialFormRow({ row, index, categories, existingImage, receiptDisplay, error, disabled, onChange, onRemove }: {
  row: MaterialRow;
  index: number;
  categories: Category[];
  existingImage?: string | null;
  receiptDisplay?: ReceiptDisplay;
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
    const valid = file.size > 0 && file.size <= 5 * 1024 * 1024;
    onChange(valid ? { image: { file, url: URL.createObjectURL(file) }, invalidImage: false } : { invalidImage: true });
  }

  function changePrice(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const price = sanitizeNumericText(input.value);
    const display = formatPrice(price);
    if (display !== input.value) {
      const offset = sanitizeNumericText(input.value.slice(0, input.selectionStart ?? input.value.length)).length;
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
  const isEdit = receiptDisplay !== undefined;
  const controlStyle = isEdit ? EDIT_CONTROL_STYLE : CONTROL_STYLE;
  const wrappingStyle = isEdit ? cn(EDIT_CONTROL_STYLE, "field-sizing-content h-auto resize-none wrap-break-word") : WRAPPING_TEXT_STYLE;
  const fundError = fields?.[isEdit ? "initialReceiptFundSource" : "receiveFundSource"];
  const fundValue = row.initialReceiptFundSource ?? receiptDisplay?.fund ?? row.receiveFundSource;
  const fundField = (
    <SelectField label={STOCK_TEXT.receiveFundSource} hideLabel={!isEdit} value={fundValue} openOnClick
      className={cn(controlStyle, isEdit && "bg-surface", !fundValue && "text-muted")}
      error={fundError} disabled={disabled || (isEdit && !receiptDisplay.fund)}
      onValueChange={(value) => {
        const fund = FUND_SOURCES.find((option) => option === value);
        if (isEdit) onChange({ initialReceiptFundSource: fund });
        else onChange({ receiveFundSource: fund ?? "" });
      }}>
      {!receiptDisplay?.fund && <option value="">{receiptDisplay?.fallback ?? STOCK_TEXT.chooseReceiveFund}</option>}
      {FUND_SOURCES.map((fund) => <option key={fund} value={fund}>{FUND_SOURCE_LABEL[fund]}</option>)}
    </SelectField>
  );
  function wrappingField(key: "code" | "name" | "unit" | "model", label: string, maxLength: number, required = false) {
    return (
      <TextAreaField label={label} hideLabel={!isEdit} placeholder={isEdit ? undefined : label} rows={1} className={wrappingStyle}
        value={row[key]} maxLength={maxLength} aria-required={required || undefined} error={fields?.[key]}
        onChange={(event) => onChange({ [key]: event.currentTarget.value.replace(/[\r\n]+/g, " ") })}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.currentTarget.form?.requestSubmit();
        }} />
    );
  }

  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="sr-only">{STOCK_TEXT.materialRow(index)}</legend>
      <div className={cn("items-start", isEdit ? styles.editFields : styles.batchColumns)}>
        <div className={cn(styles.imageCell, "relative")}>
          <input id={imageId} type="file" className="peer sr-only" aria-label={STOCK_TEXT.materialImage}
            aria-invalid={imageError ? true : undefined} aria-describedby={imageError ? `${imageId}-error` : undefined} onChange={selectImage} />
          <label htmlFor={imageId} title={STOCK_TEXT.materialImage} className={cn(
            "relative grid cursor-pointer place-items-center overflow-hidden rounded-card text-primary hover:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-disabled:cursor-not-allowed",
            isEdit ? "h-28 w-full border border-line bg-primary-50" : "h-11 w-full border-b border-line",
          )}>
            {preview ? (
              <UploadImagePreview key={preview} src={preview} fileName={row.image?.file.name} alt={STOCK_TEXT.materialImagePreview} className={cn("absolute inset-0 size-full", isEdit ? "object-contain" : "object-cover")} />
            ) : <ImagePlus aria-hidden className={isEdit ? "size-7" : "size-5"} />}
          </label>
          {(row.image || row.invalidImage) && (
            <Button variant="ghost" size="icon" className="absolute top-0 right-0 size-6 rounded-card bg-surface/95 text-danger-700 shadow-sm"
              aria-label={STOCK_TEXT.removeMaterialImage} onClick={() => onChange({ image: undefined, invalidImage: false })}>
              <X aria-hidden />
            </Button>
          )}
        </div>
        <div className={styles.codeCell}>{wrappingField("code", COMMON_TEXT.code, 40, true)}</div>
        <div className={styles.nameCell}>{wrappingField("name", COMMON_TEXT.materialName, 180, true)}</div>
        <div className={styles.categoryCell}>
          <MaterialCategoryField categories={categories} value={row.categoryName} onChange={(categoryName) => onChange({ categoryName })}
            error={fields?.categoryName ?? fields?.categoryId} disabled={disabled} className={controlStyle} hideLabel={!isEdit} />
        </div>
        <div className={styles.unitCell}>{wrappingField("unit", COMMON_TEXT.unit, 50, true)}</div>
        <div className={styles.modelCell}>{wrappingField("model", STOCK_TEXT.materialModel, 180)}</div>
        {!isEdit && (
          <TextField label={STOCK_TEXT.receiveQuantity} hideLabel placeholder={STOCK_TEXT.receiveQuantity} inputMode="numeric"
            className={controlStyle} value={row.receiveQuantity} error={fields?.receiveQuantity}
            onChange={(event) => onChange({ receiveQuantity: filterNumericInput(event.currentTarget) })} />
        )}
        <TextField label={STOCK_TEXT.unitPrice} hideLabel={!isEdit} placeholder={isEdit ? undefined : STOCK_TEXT.unitPrice} inputMode="decimal"
          wrapperClassName={styles.priceCell} className={cn(controlStyle, "tabular-nums")} value={formatPrice(row.unitPrice)} error={fields?.unitPrice} onChange={changePrice} />
        <TextField label={STOCK_TEXT.reorderPoint} hideLabel={!isEdit} placeholder={isEdit ? undefined : STOCK_TEXT.reorderPoint} inputMode="numeric"
          wrapperClassName={styles.reorderCell} className={controlStyle} value={row.reorderPoint} error={fields?.reorderPoint}
          onChange={(event) => onChange({ reorderPoint: filterNumericInput(event.currentTarget) })} />
        {receiptDisplay ? (
          <div className={cn(styles.receiptCell, "grid grid-cols-2 gap-3 rounded-card bg-primary-50 p-2.5")}>
            <TextField label={STOCK_TEXT.receiveQuantity} className={cn(controlStyle, "bg-surface")} inputMode="numeric"
              value={row.initialReceiptQuantity ?? receiptDisplay.quantity?.toString() ?? ""}
              placeholder={receiptDisplay.quantity === null ? receiptDisplay.fallback : undefined}
              disabled={receiptDisplay.quantity === null} error={fields?.initialReceiptQuantity}
              onChange={(event) => onChange({ initialReceiptQuantity: filterNumericInput(event.currentTarget) })} />
            {fundField}
          </div>
        ) : fundField}
        {onRemove && <Button variant="ghost" size="icon" className="size-8 self-center rounded-card text-danger-700" onClick={onRemove} aria-label={STOCK_TEXT.removeMaterialRow(index)}><Trash2 aria-hidden /></Button>}
        {imageError && <FieldError id={`${imageId}-error`} className={cn(styles.feedback, "wrap-break-word")}>{imageError}</FieldError>}
        {error?.message && <Alert variant="destructive" className={styles.feedback}>{error.message}</Alert>}
      </div>
    </fieldset>
  );
}
