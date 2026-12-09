"use client";

import { Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { Material } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { useToast } from "@/providers/ToastProvider";
import { todayBangkok, formatThaiDate } from "@/lib/date";
import { buildPurchaseBody, buildPurchaseItem, purchaseStockErrors, validatePurchaseForm, type PurchaseErrors, type PurchaseFormValues, type PurchaseMode } from "@/lib/validation";
import { Button } from "@/components/ui/shadcn/button";
import { DetailList } from "@/components/patterns/PageSections";
import { TextAreaField, TextField } from "@/components/patterns/FormFields";
import { DatePickerField } from "@/components/patterns/DatePickerField";
import { Alert } from "@/components/ui/shadcn/alert";
import { Modal } from "@/components/patterns/AppDialog";
import { cn } from "@/lib/cn";
import { validateRequisitionHeader, type HeaderErrors, type RequisitionDraftHeader } from "@/lib/cart";
import { requisitionTypeLabel } from "@/lib/labels";
import { RequisitionTypeFields } from "@/features/requisitions/RequisitionTypeFields";
import { MaterialAutocomplete } from "./MaterialAutocomplete";

const MAX_MATERIALS = 50;
const USAGE_FIELDS = ["requisitionType", "roomId", "otherLocation"];
const EMPTY_USAGE: RequisitionDraftHeader = { type: null, room: null, otherLocation: "" };

type DraftItem = {
  key: number;
  mode: PurchaseMode;
  material: Material | null | undefined;
  materialName: string;
  spec: string;
  unit: string;
  quantity: string;
};

function newItem(key: number, material?: Material | null): DraftItem {
  return { key, material, mode: "existing", materialName: "", spec: "", unit: "", quantity: "1" };
}

/** A line counts as filled once it names a material: picked from the catalogue, or typed for one outside it. */
function isFilled(item: DraftItem, material: Material | null): boolean {
  return item.mode === "existing" ? material !== null : item.materialName.trim() !== "";
}

function PurchaseMaterialFields({ item, material, errors, onChange }: {
  item: DraftItem;
  material: Material | null;
  errors?: PurchaseErrors;
  onChange: (patch: Partial<DraftItem>) => void;
}) {
  const name = useId();
  const field = (key: string) => item.key === 0 ? key : `${key}-${item.key}`;
  const stockHint = item.mode === "existing" && material && material.available > 0
    ? PURCHASE_TEXT.quantityMustExceed(material.available, material.unit)
    : undefined;
  return (
    <div className="grid gap-3">
      <fieldset className="flex flex-col gap-2 sm:flex-row">
        <legend className="sr-only">{PURCHASE_TEXT.materialType}</legend>
        {(["existing", "new"] as const).map((mode) => (
          <label key={mode} className={cn(
            "flex min-h-12 flex-1 cursor-pointer items-center gap-3 rounded-md border px-4 py-2 font-semibold",
            item.mode === mode ? "border-primary-800 bg-primary-50 text-primary-800" : "border-line bg-surface hover:border-primary-300",
          )}>
            <input type="radio" name={name} value={mode} checked={item.mode === mode} onChange={() => onChange({ mode })} data-testid={field(`mode-${mode}`)} className="size-5 accent-primary-800" />
            {mode === "existing" ? PURCHASE_TEXT.existingMaterial : PURCHASE_TEXT.newMaterial}
          </label>
        ))}
      </fieldset>
      {item.mode === "existing" ? (
        <MaterialAutocomplete selected={material} onSelect={(next) => onChange({ material: next })} error={errors?.materialId} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label={COMMON_TEXT.materialName} required maxLength={200} value={item.materialName} onChange={(e) => onChange({ materialName: e.target.value })} error={errors?.materialName} wrapperClassName="sm:col-span-2" data-testid={field("pr-material-name")} id={field("pr-material-name")} />
          <TextField label={PURCHASE_TEXT.specifications} maxLength={500} value={item.spec} onChange={(e) => onChange({ spec: e.target.value })} data-testid={field("pr-spec")} id={field("pr-spec")} />
          <TextField label={PURCHASE_TEXT.countingUnit} maxLength={50} placeholder={PURCHASE_TEXT.unitExample} value={item.unit} onChange={(e) => onChange({ unit: e.target.value })} error={errors?.unit} data-testid={field("pr-unit")} id={field("pr-unit")} />
        </div>
      )}
      <TextField
        label={PURCHASE_TEXT.quantityLabel(item.mode === "existing" ? material?.unit : item.unit)}
        required type="number" inputMode="numeric" min={1} step={1} value={item.quantity}
        onChange={(e) => onChange({ quantity: e.target.value })}
        hint={stockHint} error={errors?.quantity} className="sm:max-w-52" data-testid={field("pr-quantity")} id={field("pr-quantity")}
      />
    </div>
  );
}

export function PurchaseRequestDialog({ initialMaterial, initialMaterialId = null, initialUsage = EMPTY_USAGE, onClose }: {
  initialMaterial?: Material;
  initialMaterialId?: number | null;
  /** Pre-filled "where will it be used" (e.g. the type already chosen on the requisition page). */
  initialUsage?: RequisitionDraftHeader;
  onClose: () => void;
}) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const toast = useToast();
  const queryClient = useQueryClient();
  const nextKey = useRef(1);
  const [items, setItems] = useState(() => [newItem(0, initialMaterial)]);
  const [reason, setReason] = useState("");
  const [neededDate, setNeededDate] = useState("");
  const [usage, setUsage] = useState(initialUsage);
  const [usageErrors, setUsageErrors] = useState<HeaderErrors>({});
  const [errors, setErrors] = useState<PurchaseErrors[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const today = todayBangkok();

  const catalogue = useQuery({
    queryKey: ["materials", "all"],
    queryFn: api.allMaterials,
    enabled: initialMaterialId !== null && items.some((item) => item.key === 0 && item.material === undefined && item.mode === "existing"),
  });
  const rooms = useQuery({ queryKey: ["rooms"], queryFn: api.rooms, enabled: usage.type === "ROOM_ACTIVITY", staleTime: 5 * 60_000 });
  const roomName = rooms.data?.find((room) => room.id === usage.room)?.name ?? null;
  const preset = catalogue.data?.find((material) => material.id === initialMaterialId) ?? null;
  const picked = items.map((item) => item.material === undefined ? preset : item.material);
  const filled = items.map((item, index) => isFilled(item, picked[index]));
  // Always keep exactly one empty line at the end: a new line appears once the last one names a material.
  const lastFilled = filled[filled.length - 1];
  const trailingEmpties = items.length >= 2 && !filled[filled.length - 1] && !filled[filled.length - 2];
  useEffect(() => {
    if (lastFilled && items.length < MAX_MATERIALS) {
      setItems((current) => [...current, newItem(nextKey.current++, null)]);
    } else if (trailingEmpties) {
      setItems((current) => current.slice(0, -1));
    }
  }, [lastFilled, trailingEmpties, items.length]);
  // Lines without a material are left out; if none has one, the first line is validated so its errors show.
  const submitted = filled.some(Boolean) ? items.flatMap((_, index) => filled[index] ? [index] : []) : [0];
  const allValues: PurchaseFormValues[] = items.map((item, index) => ({
    ...item,
    materialId: picked[index]?.id ?? null,
    unit: item.mode === "existing" ? picked[index]?.unit ?? "" : item.unit,
    reason,
    neededDate,
  }));
  const values = submitted.map((index) => allValues[index]);
  const submit = useMutation({
    mutationFn: () => {
      const [first, ...rest] = values;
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
    onError: (err) => {
      setConfirmOpen(false);
      if (err instanceof ApiError && err.status === 400) {
        const next: PurchaseErrors[] = items.map(() => ({}));
        const nextUsage: HeaderErrors = {};
        for (const { field, message } of err.details) {
          if (USAGE_FIELDS.includes(field)) {
            nextUsage[field === "requisitionType" ? "type" : field === "roomId" ? "room" : (field as keyof HeaderErrors)] = message;
            continue;
          }
          const match = /^additionalItems\[(\d+)\]\.(\w+)$/.exec(field);
          const row = next[submitted[match ? Number(match[1]) + 1 : 0]];
          if (row) (row as Record<string, string>)[match?.[2] ?? field] = message;
        }
        setErrors(next);
        setUsageErrors(nextUsage);
        setFormError(err.message);
      } else {
        toast.error(errorMessage(err));
      }
    },
  });

  function onReview(event: FormEvent) {
    event.preventDefault();
    const invalid: PurchaseErrors[] = items.map(() => ({}));
    for (const index of submitted) invalid[index] = validatePurchaseForm(allValues[index], today);
    const stockErrors = purchaseStockErrors(submitted.map((index) => ({
      ...allValues[index],
      materialId: items[index].mode === "existing" ? allValues[index].materialId : null,
      available: picked[index]?.available,
    })));
    let coveredByStock = false;
    submitted.forEach((index, position) => {
      if (stockErrors[position] && !invalid[index].quantity) {
        invalid[index].quantity = stockErrors[position];
        coveredByStock = true;
      }
    });
    const invalidUsage = validateRequisitionHeader(usage);
    setErrors(invalid);
    setUsageErrors(invalidUsage);
    setFormError(coveredByStock ? PURCHASE_TEXT.coveredByStockSummary : null);
    if (invalid.every((row) => Object.keys(row).length === 0) && Object.keys(invalidUsage).length === 0) {
      setConfirmOpen(true);
    } else {
      // The errors may sit above the visible part of the dialog: bring the first one into view.
      setTimeout(() => {
        const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        first?.scrollIntoView?.({ block: "center", behavior: "smooth" });
        first?.focus({ preventScroll: true });
      });
    }
  }

  return (
    <Modal
      open
      title={confirmOpen ? PURCHASE_TEXT.confirmSendTitle : COMMON_TEXT.requestPurchase}
      onClose={onClose}
      busy={submit.isPending}
      size="lg"
      testId="purchase-request-dialog"
      footer={confirmOpen ? (
        <>
          {/* distinct keys: if React reused the submit button's DOM node for "กลับ", the browser would finish the
              click by submitting the re-rendered form and jump straight back to this confirm step */}
          <Button key="back" type="button" variant="outline" disabled={submit.isPending} onClick={() => setConfirmOpen(false)} data-testid="confirm-modal-cancel">{COMMON_TEXT.back}</Button>
          <Button key="confirm" type="button" loading={submit.isPending} onClick={() => submit.mutate()} data-testid="confirm-modal-confirm">{COMMON_TEXT.confirm}</Button>
        </>
      ) : (
        <Button key="review" type="submit" form={formId} variant="accent" data-testid="pr-submit">{PURCHASE_TEXT.reviewAndSend}</Button>
      )}
    >
      {confirmOpen ? (
        <div className="grid gap-4" data-testid="pr-summary">
          <ul className="divide-y divide-line rounded-md border border-line">
            {submitted.map((index) => {
              const value = allValues[index];
              return (
              <li key={items[index].key} className="flex justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-semibold">{value.mode === "existing" ? picked[index]?.name : value.materialName.trim()}</p>
                  <p className="text-sm text-muted">{value.mode === "existing" ? PURCHASE_TEXT.inCatalogue : PURCHASE_TEXT.outsideCatalogue}{value.mode === "new" && COMMON_TEXT.detailSuffix(value.spec.trim())}</p>
                </div>
                <span className="shrink-0">{value.quantity} {value.unit}</span>
              </li>
              );
            })}
          </ul>
          <DetailList items={[
            { label: PURCHASE_TEXT.neededDate, value: formatThaiDate(neededDate) },
            { label: PURCHASE_TEXT.reason, value: reason.trim() },
            { label: COMMON_TEXT.requisitionType, value: usageSummary(usage, roomName), testId: "pr-summary-usage" },
          ]} />
          <p className="text-sm text-muted">{PURCHASE_TEXT.usageHint}</p>
          {values.some((value) => value.mode === "new") && (
            <Alert data-testid="pr-outside-catalogue-note">{PURCHASE_TEXT.outsideCatalogueNotRequisitioned}</Alert>
          )}
        </div>
      ) : (
        <form ref={formRef} id={formId} onSubmit={onReview} noValidate className="flex flex-col gap-4" data-testid="purchase-form">
          {items.map((item, index) => (
            <section key={item.key} className="grid gap-3 rounded-lg border border-line p-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-primary">{PURCHASE_TEXT.materialLine(index + 1)}</h3>
                {items.length > 1 && filled[index] && <Button variant="ghost" size="icon" aria-label={PURCHASE_TEXT.removeMaterial} onClick={() => {
                  setItems((current) => current.filter((entry) => entry.key !== item.key));
                  setErrors([]);
                  setFormError(null);
                }}><Trash2 aria-hidden /></Button>}
              </div>
              <PurchaseMaterialFields item={item} material={picked[index]} errors={errors[index]} onChange={(patch) => {
                setItems((current) => current.map((entry) => entry.key === item.key ? { ...entry, ...patch } : entry));
                setFormError(null);
              }} />
            </section>
          ))}
          <fieldset className="grid gap-2 rounded-lg border border-line p-3" data-testid="pr-usage">
            <legend className="px-1 font-semibold text-primary">{COMMON_TEXT.requisitionType}<span className="text-danger-700"> *</span></legend>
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
            <DatePickerField label={PURCHASE_TEXT.neededDate} required min={today} value={neededDate} onValueChange={setNeededDate} error={errors[0]?.neededDate} data-testid="pr-needed-date" id="pr-needed-date" />
            <TextAreaField label={PURCHASE_TEXT.requestReason} required maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} error={errors[0]?.reason} data-testid="pr-reason" id="pr-reason" />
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
