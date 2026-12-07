"use client";

import { COMMON_TEXT } from "@/constants/common";
import { STOCK_TEXT } from "@/constants/stock";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { Material } from "@/api/types";
import { useToast } from "@/providers/ToastProvider";
import { todayBangkok } from "@/lib/date";
import { buildReceiptBody, validateReceiptForm, type ReceiptErrors } from "@/lib/validation";
import { Button } from "@/components/ui/shadcn/button";
import { SelectField, TextAreaField, TextField } from "@/components/patterns/FormFields";
import { DatePickerField } from "@/components/patterns/DatePickerField";
import { Alert } from "@/components/ui/shadcn/alert";
import { Modal } from "@/components/patterns/AppDialog";

interface Props {
  open: boolean;
  materials: Material[];
  initialMaterialId: number | null;
  onClose: () => void;
  today?: string;
}

function ReceiveForm({ materials, initialMaterialId, onClose, today }: Omit<Props, "open"> & { today: string }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [materialId, setMaterialId] = useState<number | null>(initialMaterialId);
  const [quantity, setQuantity] = useState("");
  const [receivedDate, setReceivedDate] = useState(today);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<ReceiptErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const material = materials.find((m) => m.id === materialId) ?? null;

  const save = useMutation({
    mutationFn: () => api.createStockReceipt(buildReceiptBody({ materialId, quantity, receivedDate, note }, today)),
    onSuccess: (r) => {
      toast.success(STOCK_TEXT.receiptSaved(r.materialName, r.quantity, r.unit));
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
      void queryClient.invalidateQueries({ queryKey: ["stock-receipts"] });
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 400) {
        const next: ReceiptErrors = {};
        for (const d of err.details) (next as Record<string, string>)[d.field === "receivedAt" ? "receivedDate" : d.field] = d.message;
        setErrors(next);
        setFormError(err.message);
      } else {
        toast.error(errorMessage(err));
      }
    },
  });

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs = validateReceiptForm({ materialId, quantity, receivedDate, note }, today);
    setErrors(errs);
    setFormError(null);
    if (Object.keys(errs).length === 0) save.mutate();
  }

  return (
    <form onSubmit={onSubmit} noValidate data-testid="receive-form" className="flex flex-col gap-4">
      <SelectField
        label={COMMON_TEXT.material}
        required
        value={materialId ?? ""}
        onValueChange={(value) => setMaterialId(value ? Number(value) : null)}
        error={errors.materialId}
        data-testid="receive-material"
        id="receive-material"
      >
        <option value="">{STOCK_TEXT.chooseMaterial}</option>
        {materials.map((m) => (
          <option key={m.id} value={m.id}>
            {m.code} {m.name}
          </option>
        ))}
      </SelectField>
      {material && (
        <p className="-mt-2 text-sm text-muted" data-testid="receive-current">
          {STOCK_TEXT.materialBalance(material.balance, material.available, material.unit)}
        </p>
      )}
      <TextField
        label={STOCK_TEXT.receivedQuantityLabel(material?.unit)}
        required
        type="number"
        inputMode="numeric"
        min={1}
        step={1}
        value={quantity}
        onChange={(e) => setQuantity(e.target.value)}
        error={errors.quantity}
        data-testid="receive-quantity"
        id="receive-quantity"
      />
      <DatePickerField
        label={STOCK_TEXT.receivedOn}
        required
        max={today}
        value={receivedDate}
        onValueChange={(value) => setReceivedDate(value)}
        error={errors.receivedDate}
        data-testid="receive-date"
        id="receive-date"
      />
      <TextAreaField label={STOCK_TEXT.note} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} data-testid="receive-note" id="receive-note" />
      {formError && <Alert variant="destructive">{formError}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onClose} disabled={save.isPending} data-testid="receive-cancel">
          {COMMON_TEXT.close}
        </Button>
        <Button type="submit" variant="default" loading={save.isPending} data-testid="receive-submit">
          {COMMON_TEXT.recordReceipt}
        </Button>
      </div>
    </form>
  );
}

/** Stock receipt form (modal). Remounts the form each time it opens so state is fresh. */
export function ReceiveModal({ open, materials, initialMaterialId, onClose, today = todayBangkok() }: Props) {
  return (
    <Modal open={open} title={STOCK_TEXT.receiptTitle} onClose={onClose} testId="receive-modal">
      <ReceiveForm materials={materials} initialMaterialId={initialMaterialId} onClose={onClose} today={today} />
    </Modal>
  );
}
