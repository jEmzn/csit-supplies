"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { Material } from "@/api/types";
import { useToast } from "@/providers/ToastProvider";
import { todayBangkok } from "@/lib/date";
import { buildReceiptBody, validateReceiptForm, type ReceiptErrors } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";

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
      toast.success(`รับเข้า ${r.materialName} ${r.quantity} ${r.unit} เรียบร้อย`);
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
        label="วัสดุ"
        required
        value={materialId ?? ""}
        onChange={(e) => setMaterialId(e.target.value ? Number(e.target.value) : null)}
        error={errors.materialId}
        data-testid="receive-material"
        id="receive-material"
      >
        <option value="">-- เลือกวัสดุ --</option>
        {materials.map((m) => (
          <option key={m.id} value={m.id}>
            {m.code} {m.name}
          </option>
        ))}
      </SelectField>
      {material && (
        <p className="-mt-2 text-sm text-muted" data-testid="receive-current">
          ยอดคงเหลือปัจจุบัน {material.balance} {material.unit} · เบิกได้ {material.available} {material.unit}
        </p>
      )}
      <TextField
        label={`จำนวนที่รับเข้า${material ? ` (${material.unit})` : ""}`}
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
      <TextField
        label="วันที่รับเข้า"
        required
        type="date"
        max={today}
        value={receivedDate}
        onChange={(e) => setReceivedDate(e.target.value)}
        error={errors.receivedDate}
        data-testid="receive-date"
        id="receive-date"
      />
      <TextAreaField label="หมายเหตุ" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} data-testid="receive-note" id="receive-note" />
      {formError && <Alert tone="error">{formError}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose} disabled={save.isPending} data-testid="receive-cancel">
          ปิด
        </Button>
        <Button type="submit" variant="primary" loading={save.isPending} data-testid="receive-submit">
          บันทึกรับเข้า
        </Button>
      </div>
    </form>
  );
}

/** Stock receipt form (modal). Remounts the form each time it opens so state is fresh. */
export function ReceiveModal({ open, materials, initialMaterialId, onClose, today = todayBangkok() }: Props) {
  return (
    <Modal open={open} title="บันทึกรับเข้าวัสดุ" onClose={onClose} testId="receive-modal">
      <ReceiveForm materials={materials} initialMaterialId={initialMaterialId} onClose={onClose} today={today} />
    </Modal>
  );
}
