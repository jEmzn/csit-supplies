"use client";

import { Plus, Trash2 } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { Material } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { useToast } from "@/providers/ToastProvider";
import { todayBangkok, formatThaiDate } from "@/lib/date";
import { buildPurchaseBody, buildPurchaseItem, validatePurchaseForm, type PurchaseErrors, type PurchaseFormValues, type PurchaseMode } from "@/lib/validation";
import { Button } from "@/components/ui/shadcn/button";
import { DetailList } from "@/components/patterns/PageSections";
import { TextAreaField, TextField } from "@/components/patterns/FormFields";
import { DatePickerField } from "@/components/patterns/DatePickerField";
import { Alert } from "@/components/ui/shadcn/alert";
import { Modal } from "@/components/patterns/AppDialog";
import { cn } from "@/lib/cn";
import { MaterialAutocomplete } from "./MaterialAutocomplete";

const MAX_MATERIALS = 50;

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

function PurchaseMaterialFields({ item, material, errors, onChange }: {
  item: DraftItem;
  material: Material | null;
  errors?: PurchaseErrors;
  onChange: (patch: Partial<DraftItem>) => void;
}) {
  const name = useId();
  const field = (key: string) => item.key === 0 ? key : `${key}-${item.key}`;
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
        error={errors?.quantity} wrapperClassName="sm:max-w-52" data-testid={field("pr-quantity")} id={field("pr-quantity")}
      />
    </div>
  );
}

export function PurchaseRequestDialog({ initialMaterial, initialMaterialId = null, onClose }: {
  initialMaterial?: Material;
  initialMaterialId?: number | null;
  onClose: () => void;
}) {
  const formId = useId();
  const toast = useToast();
  const queryClient = useQueryClient();
  const nextKey = useRef(1);
  const [items, setItems] = useState(() => [newItem(0, initialMaterial)]);
  const [reason, setReason] = useState("");
  const [neededDate, setNeededDate] = useState("");
  const [errors, setErrors] = useState<PurchaseErrors[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const today = todayBangkok();

  const catalogue = useQuery({
    queryKey: ["materials", "all"],
    queryFn: api.allMaterials,
    enabled: initialMaterialId !== null && items.some((item) => item.key === 0 && item.material === undefined && item.mode === "existing"),
  });
  const preset = catalogue.data?.find((material) => material.id === initialMaterialId) ?? null;
  const picked = items.map((item) => item.material === undefined ? preset : item.material);
  const values: PurchaseFormValues[] = items.map((item, index) => ({
    ...item,
    materialId: picked[index]?.id ?? null,
    unit: item.mode === "existing" ? picked[index]?.unit ?? "" : item.unit,
    reason,
    neededDate,
  }));
  const submit = useMutation({
    mutationFn: () => {
      const [first, ...rest] = values;
      return api.createPurchaseRequest({
        ...buildPurchaseBody(first),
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
        for (const { field, message } of err.details) {
          const match = /^additionalItems\[(\d+)\]\.(\w+)$/.exec(field);
          const index = match ? Number(match[1]) + 1 : 0;
          const row = next[index];
          if (row) (row as Record<string, string>)[match?.[2] ?? field] = message;
        }
        setErrors(next);
        setFormError(err.message);
      } else {
        toast.error(errorMessage(err));
      }
    },
  });

  function onReview(event: FormEvent) {
    event.preventDefault();
    const invalid = values.map((value) => validatePurchaseForm(value, today));
    setErrors(invalid);
    setFormError(null);
    if (invalid.every((row) => Object.keys(row).length === 0)) setConfirmOpen(true);
  }

  return (
    <Modal
      open
      title={confirmOpen ? PURCHASE_TEXT.confirmSendTitle : COMMON_TEXT.requestPurchase}
      onClose={confirmOpen ? () => setConfirmOpen(false) : onClose}
      busy={submit.isPending}
      size="lg"
      testId="purchase-request-dialog"
      footer={confirmOpen ? (
        <>
          <Button variant="outline" disabled={submit.isPending} onClick={() => setConfirmOpen(false)} data-testid="confirm-modal-cancel">{COMMON_TEXT.back}</Button>
          <Button loading={submit.isPending} onClick={() => submit.mutate()} data-testid="confirm-modal-confirm">{PURCHASE_TEXT.confirmSend}</Button>
        </>
      ) : (
        <Button type="submit" form={formId} variant="accent" data-testid="pr-submit">{PURCHASE_TEXT.reviewAndSend}</Button>
      )}
    >
      {confirmOpen ? (
        <div className="grid gap-4" data-testid="pr-summary">
          <ul className="divide-y divide-line rounded-md border border-line">
            {values.map((value, index) => (
              <li key={items[index].key} className="flex justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-semibold">{value.mode === "existing" ? picked[index]?.name : value.materialName.trim()}</p>
                  <p className="text-sm text-muted">{value.mode === "existing" ? PURCHASE_TEXT.inCatalogue : PURCHASE_TEXT.outsideCatalogue}{value.mode === "new" && COMMON_TEXT.detailSuffix(value.spec.trim())}</p>
                </div>
                <span className="shrink-0">{value.quantity} {value.unit}</span>
              </li>
            ))}
          </ul>
          <DetailList items={[
            { label: PURCHASE_TEXT.neededDate, value: formatThaiDate(neededDate) },
            { label: PURCHASE_TEXT.reason, value: reason.trim() },
          ]} />
        </div>
      ) : (
        <form id={formId} onSubmit={onReview} noValidate className="flex flex-col gap-4" data-testid="purchase-form">
          {items.map((item, index) => (
            <section key={item.key} className="grid gap-3 rounded-lg border border-line p-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-primary">{PURCHASE_TEXT.materialLine(index + 1)}</h3>
                {items.length > 1 && <Button variant="ghost" size="icon" aria-label={PURCHASE_TEXT.removeMaterial} onClick={() => {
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
          <Button type="button" variant="outline" className="justify-self-start self-start" disabled={items.length >= MAX_MATERIALS} onClick={() => {
            const item = newItem(nextKey.current++, null);
            setItems((current) => [...current, item]);
          }}><Plus aria-hidden />{PURCHASE_TEXT.addMaterial}</Button>
          <div className="grid gap-3">
            <DatePickerField label={PURCHASE_TEXT.neededDate} required min={today} value={neededDate} onValueChange={setNeededDate} error={errors[0]?.neededDate} data-testid="pr-needed-date" id="pr-needed-date" />
            <TextAreaField label={PURCHASE_TEXT.requestReason} required maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} error={errors[0]?.reason} data-testid="pr-reason" id="pr-reason" />
          </div>
          {formError && <Alert variant="destructive">{formError}</Alert>}
        </form>
      )}
    </Modal>
  );
}
