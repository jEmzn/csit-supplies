"use client";

import { Minus, Plus, X } from "lucide-react";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { Material } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { MATERIALS_TEXT } from "@/constants/materials";
import { VALIDATION_TEXT } from "@/constants/validation";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { useToast } from "@/providers/ToastProvider";
import { todayBangkok, formatThaiDate } from "@/lib/date";
import { buildPurchaseBody, buildPurchaseItem, purchaseStockErrors, validatePurchaseForm, type PurchaseErrors, type PurchaseFormValues, type PurchaseMode } from "@/lib/validation";
import { Button } from "@/components/ui/shadcn/button";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { DetailList } from "@/components/patterns/PageSections";
import { TextAreaField, TextField } from "@/components/patterns/FormFields";
import { DatePickerField } from "@/components/patterns/DatePickerField";
import { Alert } from "@/components/ui/shadcn/alert";
import { Modal } from "@/components/patterns/AppDialog";
import { filterNumericInput } from "@/lib/number-input";
import { cn } from "@/lib/cn";
import { parseQty, validateRequisitionHeader, type HeaderErrors, type RequisitionDraftHeader } from "@/lib/cart";
import { requisitionTypeLabel } from "@/lib/labels";
import { RequisitionTypeFields } from "@/features/requisitions/RequisitionTypeFields";
import { MaterialAutocomplete } from "./MaterialAutocomplete";

const MAX_MATERIALS = 50;
const USAGE_FIELDS = ["requisitionType", "roomId", "otherLocation"];
const EMPTY_USAGE: RequisitionDraftHeader = { type: null, room: null, otherLocation: "" };

const EMPTY_NEW_MATERIAL = { materialName: "", spec: "", unit: "" };

type DraftItem = typeof EMPTY_NEW_MATERIAL & {
  key: number;
  mode: PurchaseMode;
  material?: Material;
  quantity: string;
};

type ReviewItem = {
  key: number;
  material?: Material;
  value: PurchaseFormValues;
};

function PurchaseMaterialCard({ entry, errors, quantityTestId, onQuantityChange, onRemove }: {
  entry: ReviewItem;
  errors?: PurchaseErrors;
  quantityTestId: string;
  onQuantityChange: (quantity: string) => void;
  onRemove?: () => void;
}) {
  const hintId = useId();
  const errorId = useId();
  const { material, value } = entry;
  const name = material?.name ?? value.materialName;
  const quantity = parseQty(value.quantity);
  const stockHint = material && material.available > 0
    ? PURCHASE_TEXT.quantityMustExceed(material.available, material.unit)
    : undefined;
  const itemError = errors?.materialId ?? errors?.materialName ?? errors?.unit;

  return (
    <li
      tabIndex={0}
      className="group relative rounded-card border border-line bg-surface p-3 transition-colors hover:bg-primary-50/40 focus-within:bg-primary-50/40"
      data-testid={material ? "selected-material" : "new-purchase-material"}
    >
      <div className={cn("flex items-center justify-between gap-2 sm:gap-4", onRemove && "pe-7")}>
        <div className="min-w-0 wrap-break-word">
          <p className="font-semibold" data-testid={material ? "selected-material-name" : undefined}>{name}</p>
          {material ? (
            <>
              <p className="text-sm text-muted">{PURCHASE_TEXT.selectedMaterialSummary(material.code, material.unit)}</p>
              <p className="text-sm font-semibold text-primary-800" data-testid="selected-material-available">
                {PURCHASE_TEXT.availableNow(Math.max(0, material.available), material.unit)}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">{[value.spec, value.unit].filter(Boolean).join(COMMON_TEXT.middleDot)}</p>
          )}
        </div>
        <div className={cn("inline-flex shrink-0 items-center gap-0.5 rounded-full border bg-surface p-0.5", errors?.quantity ? "border-danger-600" : "border-line")}>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 rounded-full text-primary"
            disabled={!onRemove && quantity === 1}
            aria-label={MATERIALS_TEXT.decreaseQuantity(name)}
            onClick={() => quantity === 1 ? onRemove?.() : onQuantityChange(String((quantity ?? 2) - 1))}
          >
            <Minus aria-hidden />
          </Button>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={value.quantity}
            aria-label={`${PURCHASE_TEXT.quantityLabel(value.unit)} ${name}`}
            aria-invalid={errors?.quantity ? true : undefined}
            aria-describedby={errors?.quantity ? errorId : stockHint ? hintId : undefined}
            data-testid={quantityTestId}
            className="h-8 w-10 min-w-0 rounded-full bg-transparent px-1 text-center tabular-nums"
            onChange={(event) => onQuantityChange(filterNumericInput(event.currentTarget))}
          />
          <Button
            variant="ghost"
            size="icon"
            className="size-8 rounded-full text-primary"
            disabled={quantity === Number.MAX_SAFE_INTEGER}
            aria-label={MATERIALS_TEXT.increaseQuantity(name)}
            onClick={() => onQuantityChange(String((quantity ?? 0) + 1))}
          >
            <Plus aria-hidden />
          </Button>
        </div>
      </div>
      {onRemove && (
        <Button
          variant="ghost"
          size="icon"
          className="absolute end-1 top-1 size-8 rounded-full text-muted hover:text-danger-700 [@media(hover:hover)]:opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
          aria-label={`${PURCHASE_TEXT.removeMaterial} ${name}`}
          onClick={onRemove}
          data-testid="clear-material"
        >
          <X aria-hidden />
        </Button>
      )}
      {errors?.quantity ? (
        <p id={errorId} role="alert" className="mt-1 text-sm text-danger-700" data-testid={`error-${quantityTestId}`}>{errors.quantity}</p>
      ) : stockHint && (
        <p id={hintId} className="mt-1 text-xs text-muted">{stockHint}</p>
      )}
      {itemError && <p role="alert" className="mt-1 text-sm text-danger-700">{itemError}</p>}
    </li>
  );
}

export function PurchaseRequestDialog({ initialMaterial, initialMaterialId = null, initialUsage = EMPTY_USAGE, onClose }: {
  initialMaterial?: Material;
  initialMaterialId?: number | null;
  /** Usage carried over from an existing requisition draft. */
  initialUsage?: RequisitionDraftHeader;
  onClose: () => void;
}) {
  const formId = useId();
  const modeErrorId = `${formId}-mode-error`;
  const formRef = useRef<HTMLFormElement>(null);
  const toast = useToast();
  const queryClient = useQueryClient();
  const nextKey = useRef(1);
  const singleMaterial = Boolean(initialMaterial) || initialMaterialId !== null;
  const [items, setItems] = useState<DraftItem[]>(() => singleMaterial
    ? [{ ...EMPTY_NEW_MATERIAL, key: 0, mode: "existing", material: initialMaterial, quantity: "1" }]
    : []);
  const [mode, setMode] = useState<PurchaseMode | null>(null);
  const [newMaterial, setNewMaterial] = useState(EMPTY_NEW_MATERIAL);
  const [reason, setReason] = useState("");
  const [neededDate, setNeededDate] = useState("");
  const [usage, setUsage] = useState(initialUsage);
  const [usageErrors, setUsageErrors] = useState<HeaderErrors>({});
  const [lineErrors, setLineErrors] = useState<Record<number, PurchaseErrors>>({});
  const [fieldErrors, setFieldErrors] = useState<PurchaseErrors>({});
  const [review, setReview] = useState<ReviewItem[] | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const today = todayBangkok();

  const catalogue = useQuery({
    queryKey: ["materials", "all"],
    queryFn: api.allMaterials,
    enabled: initialMaterialId !== null && !initialMaterial,
  });
  const rooms = useQuery({ queryKey: ["rooms"], queryFn: api.rooms, enabled: usage.type === "ROOM_ACTIVITY", staleTime: 5 * 60_000 });
  const roomName = rooms.data?.find((room) => room.id === usage.room)?.name ?? null;
  const preset = catalogue.data?.find((material) => material.id === initialMaterialId);

  function toReviewItem(item: DraftItem, material = item.material): ReviewItem {
    return {
      key: item.key,
      material,
      value: {
        mode: item.mode,
        materialId: material?.id ?? null,
        materialName: item.materialName,
        spec: item.spec,
        unit: material?.unit ?? item.unit,
        quantity: item.quantity,
        reason,
        neededDate,
      },
    };
  }

  const entries = items.flatMap((item) => {
    const entry = toReviewItem(item, item.mode === "existing" ? item.material ?? preset : undefined);
    return item.mode === "existing" && !entry.material ? [] : [entry];
  });
  const canAdd = !singleMaterial && entries.length < MAX_MATERIALS;
  const hasNewDraft = !singleMaterial && Object.values(newMaterial).some((value) => value.trim());
  const waitingForMaterial = singleMaterial && entries.length === 0;

  const submit = useMutation({
    mutationFn: (reviewed: ReviewItem[]) => {
      const [first, ...rest] = reviewed.map((entry) => entry.value);
      return api.createPurchaseRequest({
        ...buildPurchaseBody(first, usage),
        ...(rest.length > 0 && { additionalItems: rest.map(buildPurchaseItem) }),
      });
    },
    onSuccess: () => {
      toast.success(PURCHASE_TEXT.submissionSuccess);
      void queryClient.invalidateQueries({ queryKey: ["purchase-requests"] });
      onClose();
    },
    onError: (err, reviewed) => {
      setReview(null);
      if (err instanceof ApiError && err.status === 400) {
        const next: Record<number, PurchaseErrors> = {};
        const nextFields: PurchaseErrors = {};
        const nextUsage: HeaderErrors = {};
        for (const { field, message } of err.details) {
          if (USAGE_FIELDS.includes(field)) {
            nextUsage[field === "requisitionType" ? "type" : field === "roomId" ? "room" : (field as keyof HeaderErrors)] = message;
          } else if (field === "reason" || field === "neededDate") {
            nextFields[field] = message;
          } else {
            const match = /^additionalItems\[(\d+)\]\.(\w+)$/.exec(field);
            const entry = reviewed[match ? Number(match[1]) + 1 : 0];
            if (entry) {
              const row = next[entry.key] ??= {};
              (row as Record<string, string>)[match?.[2] ?? field] = message;
            }
          }
        }
        setLineErrors(next);
        setFieldErrors(nextFields);
        setUsageErrors(nextUsage);
        focusInvalidField();
      }
      setFormError(errorMessage(err));
    },
  });

  function focusInvalidField() {
    setTimeout(() => {
      const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      first?.scrollIntoView?.({ block: "center", behavior: "smooth" });
      first?.focus({ preventScroll: true });
    });
  }

  function editItems(change: (current: DraftItem[]) => DraftItem[]) {
    setItems(change);
    setFormError(null);
  }

  function addExisting(material: Material) {
    if (!canAdd) return;
    const key = nextKey.current++;
    editItems((current) => [...current, { ...EMPTY_NEW_MATERIAL, key, mode: "existing", material, quantity: "1" }]);
    setFieldErrors((current) => ({ ...current, materialId: undefined }));
  }

  function commitNew(item: DraftItem) {
    nextKey.current++;
    editItems((current) => [...current, item]);
    setNewMaterial(EMPTY_NEW_MATERIAL);
    setFieldErrors((current) => ({ ...current, materialName: undefined }));
  }

  function addNew() {
    if (!canAdd) return;
    if (!newMaterial.materialName.trim()) {
      setFieldErrors((current) => ({ ...current, materialName: VALIDATION_TEXT.materialNameRequired }));
      focusInvalidField();
      return;
    }
    commitNew({ ...newMaterial, key: nextKey.current, mode: "new", quantity: "1" });
    formRef.current?.querySelector<HTMLInputElement>("#pr-material-name")?.focus();
  }

  function onReview(event: FormEvent) {
    event.preventDefault();
    if (waitingForMaterial) return;
    const reviewing = [...entries];
    const pending = hasNewDraft ? { ...newMaterial, key: nextKey.current, mode: "new" as const, quantity: "1" } : null;
    if (pending && !canAdd) {
      setMode("new");
      setFormError(PURCHASE_TEXT.materialLimit(MAX_MATERIALS));
      return;
    }
    if (pending?.materialName.trim()) reviewing.push(toReviewItem(pending));

    const nextFields: PurchaseErrors = {};
    const nextLines: Record<number, PurchaseErrors> = {};
    const fallback = toReviewItem({ ...EMPTY_NEW_MATERIAL, key: -1, mode: mode ?? "existing", quantity: "1" });
    const stockErrors = purchaseStockErrors(reviewing.map(({ material, value }) => ({ ...value, available: material?.available })));
    let coveredByStock = false;
    for (const [index, { key, value }] of (reviewing.length ? reviewing : [fallback]).entries()) {
      const { reason, neededDate, ...itemErrors } = validatePurchaseForm(value, today);
      nextFields.reason = reason;
      nextFields.neededDate = neededDate;
      if (key === -1) {
        Object.assign(nextFields, itemErrors);
      } else {
        if (stockErrors[index] && !itemErrors.quantity) {
          itemErrors.quantity = stockErrors[index];
          coveredByStock = true;
        }
        if (Object.keys(itemErrors).length) nextLines[key] = itemErrors;
      }
    }
    if (pending && !pending.materialName.trim()) {
      nextFields.materialName = VALIDATION_TEXT.materialNameRequired;
      setMode("new");
    }

    const invalidUsage = validateRequisitionHeader(usage);
    setLineErrors(nextLines);
    setFieldErrors(nextFields);
    setUsageErrors(invalidUsage);
    setFormError(coveredByStock ? PURCHASE_TEXT.coveredByStockSummary : null);
    if (reviewing.length && !Object.values(nextFields).some(Boolean) && !Object.keys(nextLines).length && !Object.keys(invalidUsage).length) {
      if (pending) commitNew(pending);
      setReview(reviewing);
    } else {
      focusInvalidField();
    }
  }

  return (
    <Modal
      open
      title={review ? PURCHASE_TEXT.confirmSendTitle : COMMON_TEXT.requestPurchase}
      onClose={onClose}
      busy={submit.isPending}
      size="lg"
      testId="purchase-request-dialog"
      footer={review ? (
        <>
          {/* distinct keys: if React reused the submit button's DOM node for "กลับ", the browser would finish the
              click by submitting the re-rendered form and jump straight back to this confirm step */}
          <Button key="back" type="button" variant="outline" disabled={submit.isPending} onClick={() => setReview(null)} data-testid="confirm-modal-cancel">{COMMON_TEXT.back}</Button>
          <Button key="confirm" type="button" loading={submit.isPending} onClick={() => submit.mutate(review)} data-testid="confirm-modal-confirm">{COMMON_TEXT.confirm}</Button>
        </>
      ) : (
        <Button key="review" type="submit" form={formId} variant="accent" disabled={waitingForMaterial} data-testid="pr-submit">{PURCHASE_TEXT.reviewAndSend}</Button>
      )}
    >
      {review ? (
        <div className="grid gap-4" data-testid="pr-summary">
          <ul className="divide-y divide-line rounded-md border border-line">
            {review.map(({ key, material, value }) => (
              <li key={key} className="flex justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-semibold">{material?.name ?? value.materialName.trim()}</p>
                  <p className="text-sm text-muted">{value.mode === "existing" ? PURCHASE_TEXT.inCatalogue : PURCHASE_TEXT.outsideCatalogue}{value.mode === "new" && COMMON_TEXT.detailSuffix(value.spec.trim())}</p>
                </div>
                <span className="shrink-0">{value.quantity} {value.unit}</span>
              </li>
            ))}
          </ul>
          <DetailList items={[
            { label: PURCHASE_TEXT.neededDate, value: formatThaiDate(neededDate) },
            { label: PURCHASE_TEXT.reason, value: reason.trim() },
            { label: COMMON_TEXT.requisitionType, value: usageSummary(usage, roomName), testId: "pr-summary-usage" },
          ]} />
          <p className="text-sm text-muted">{PURCHASE_TEXT.usageHint}</p>
          {review.some(({ value }) => value.mode === "new") && (
            <Alert data-testid="pr-outside-catalogue-note">{PURCHASE_TEXT.outsideCatalogueNotRequisitioned}</Alert>
          )}
        </div>
      ) : (
        <form ref={formRef} id={formId} onSubmit={onReview} noValidate className="flex flex-col gap-4" data-testid="purchase-form">
          <section className="grid gap-2">
            {waitingForMaterial && (catalogue.isLoading ? (
              <LoadingState />
            ) : catalogue.isError ? (
              <ErrorState error={catalogue.error} onRetry={() => catalogue.refetch()} />
            ) : (
              <Alert variant="destructive">{PURCHASE_TEXT.linkedMaterialMissing}</Alert>
            ))}
            {entries.length > 0 && (
              <ul className="grid gap-2">
                {entries.map((entry, index) => (
                  <PurchaseMaterialCard
                    key={entry.key}
                    entry={entry}
                    errors={lineErrors[entry.key]}
                    quantityTestId={index === 0 ? "pr-quantity" : `pr-quantity-${index}`}
                    onQuantityChange={(quantity) => {
                      editItems((current) => current.map((item) => item.key === entry.key ? { ...item, quantity } : item));
                      setLineErrors((current) => ({ ...current, [entry.key]: { ...current[entry.key], quantity: undefined } }));
                    }}
                    onRemove={singleMaterial ? undefined : () => editItems((current) => current.filter((item) => item.key !== entry.key))}
                  />
                ))}
              </ul>
            )}
            {(canAdd || hasNewDraft) && (
              <div
                role="group"
                aria-label={PURCHASE_TEXT.materialType}
                className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-primary-50/50 p-1"
              >
                {(["existing", "new"] as const).map((option) => (
                  <Button
                    key={option}
                    variant={mode === option ? "default" : "ghost"}
                    size="sm"
                    aria-pressed={mode === option}
                    aria-invalid={mode === null && fieldErrors.materialId && option === "existing" ? true : undefined}
                    aria-describedby={mode === null && fieldErrors.materialId ? modeErrorId : undefined}
                    disabled={option === "existing" && !canAdd}
                    className={cn("min-h-10 min-w-0 whitespace-normal px-2 text-center", mode !== option && "text-primary")}
                    onClick={() => {
                      setMode(option);
                      setFieldErrors((current) => ({ ...current, materialId: undefined, materialName: undefined }));
                    }}
                    data-testid={`mode-${option}`}
                  >
                    {option === "existing" ? PURCHASE_TEXT.existingMaterial : PURCHASE_TEXT.newMaterial}
                  </Button>
                ))}
              </div>
            )}
            {!mode && fieldErrors.materialId && (
              <p id={modeErrorId} role="alert" className="text-sm text-danger-700">{PURCHASE_TEXT.chooseMaterialType}</p>
            )}
            {canAdd && mode === "existing" && (
              <MaterialAutocomplete onSelect={addExisting} required={entries.length === 0} error={fieldErrors.materialId} />
            )}
            {(canAdd || hasNewDraft) && mode === "new" && (
              <div className="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-2">
                <TextField label={COMMON_TEXT.materialName} maxLength={200} value={newMaterial.materialName} onChange={(event) => {
                  setNewMaterial({ ...newMaterial, materialName: event.target.value });
                  setFieldErrors((current) => ({ ...current, materialName: undefined }));
                }} error={fieldErrors.materialName} wrapperClassName="sm:col-span-2" data-testid="pr-material-name" id="pr-material-name" />
                <TextField label={PURCHASE_TEXT.specifications} maxLength={500} value={newMaterial.spec} onChange={(event) => setNewMaterial({ ...newMaterial, spec: event.target.value })} data-testid="pr-spec" id="pr-spec" />
                <TextField label={PURCHASE_TEXT.countingUnit} maxLength={50} placeholder={PURCHASE_TEXT.unitExample} value={newMaterial.unit} onChange={(event) => setNewMaterial({ ...newMaterial, unit: event.target.value })} data-testid="pr-unit" id="pr-unit" />
                <Button variant="secondary" size="sm" className="justify-self-end sm:col-span-2" onClick={addNew} disabled={!canAdd} data-testid="pr-add-new-material">
                  <Plus aria-hidden />
                  {PURCHASE_TEXT.addMaterial}
                </Button>
              </div>
            )}
          </section>
          <fieldset className="grid gap-2 rounded-lg border border-line p-3" data-testid="pr-usage">
            <legend className="px-1 font-semibold text-primary">{COMMON_TEXT.requisitionType}</legend>
            <p className="text-sm text-muted">{PURCHASE_TEXT.usageHint}</p>
            <RequisitionTypeFields
              header={usage}
              errors={usageErrors}
              idPrefix="pr-"
              onChange={(patch) => {
                setUsage((current) => ({ ...current, ...patch }));
                setUsageErrors({});
                setFormError(null);
              }}
            />
          </fieldset>
          <div className="grid gap-3">
            <DatePickerField label={PURCHASE_TEXT.neededDate} required min={today} value={neededDate} onValueChange={setNeededDate} error={fieldErrors.neededDate} data-testid="pr-needed-date" id="pr-needed-date" />
            <TextAreaField label={PURCHASE_TEXT.requestReason} required maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} error={fieldErrors.reason} data-testid="pr-reason" id="pr-reason" />
          </div>
          {formError && <Alert variant="destructive" data-testid="pr-form-error">{formError}</Alert>}
        </form>
      )}
    </Modal>
  );
}

/** Type on the first line; for room/activity requisitions the usage location on its own line below. */
function usageSummary(usage: RequisitionDraftHeader, roomName: string | null): ReactNode {
  if (!usage.type) return "";
  if (usage.type === "OFFICIAL") return requisitionTypeLabel(usage.type);
  const where = typeof usage.room === "number" ? roomName ?? "" : usage.otherLocation.trim();
  return (
    <>
      <span className="block">{requisitionTypeLabel(usage.type)}</span>
      <span className="block" data-testid="pr-summary-location">{where}</span>
    </>
  );
}
