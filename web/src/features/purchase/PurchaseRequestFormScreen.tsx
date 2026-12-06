"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { Material } from "@/api/types";
import { useToast } from "@/providers/ToastProvider";
import { todayBangkok, formatThaiDate } from "@/lib/date";
import {
  buildPurchaseBody,
  validatePurchaseForm,
  type PurchaseErrors,
  type PurchaseFormValues,
  type PurchaseMode,
} from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { CardSection, DetailList, PageHeader } from "@/components/ui/Card";
import { TextAreaField, TextField } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Feedback";
import { ConfirmModal } from "@/components/ui/Modal";
import { cn } from "@/lib/cn";
import { MaterialAutocomplete } from "./MaterialAutocomplete";

function ModeRadio({ value, checked, onChange, label, testId }: { value: PurchaseMode; checked: boolean; onChange: () => void; label: string; testId: string }) {
  return (
    <label
      className={cn(
        "flex min-h-12 flex-1 cursor-pointer items-center gap-3 rounded-md border px-4 py-2 font-semibold",
        checked ? "border-primary-800 bg-primary-50 text-primary-800" : "border-line bg-surface hover:border-primary-300",
      )}
    >
      <input type="radio" name="purchase-mode" value={value} checked={checked} onChange={onChange} data-testid={testId} className="h-5 w-5 accent-primary-800" />
      {label}
    </label>
  );
}

/** S-05 แจ้งคำขอจัดซื้อเพิ่ม */
export function PurchaseRequestFormScreen() {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const prefillId = Number(params.get("materialId")) || null;

  const [mode, setMode] = useState<PurchaseMode>("existing");
  // undefined = untouched (use the ?materialId= prefill, if any); null = user cleared the selection
  const [picked, setPicked] = useState<Material | null | undefined>(undefined);
  const [form, setForm] = useState({ materialName: "", spec: "", unit: "", quantity: "1", reason: "", neededDate: "" });
  const [errors, setErrors] = useState<PurchaseErrors>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const today = todayBangkok();

  // ?materialId= prefill (from the "แจ้งจัดซื้อเพิ่ม" link on an out-of-stock card)
  const all = useQuery({ queryKey: ["materials", "all"], queryFn: api.allMaterials, enabled: prefillId !== null });
  const prefillMaterial = prefillId !== null ? (all.data?.find((m) => m.id === prefillId) ?? null) : null;
  const material = picked !== undefined ? picked : prefillMaterial;

  const values: PurchaseFormValues = {
    mode,
    materialId: material?.id ?? null,
    materialName: form.materialName,
    spec: form.spec,
    unit: mode === "existing" ? (material?.unit ?? "") : form.unit,
    quantity: form.quantity,
    reason: form.reason,
    neededDate: form.neededDate,
  };

  const submit = useMutation({
    mutationFn: () => api.createPurchaseRequest(buildPurchaseBody(values)),
    onSuccess: () => {
      setConfirmOpen(false);
      toast.success("ส่งคำขอจัดซื้อเรียบร้อย เจ้าหน้าที่พัสดุจะได้รับแจ้งเตือน");
      void queryClient.invalidateQueries({ queryKey: ["purchase-requests"] });
      router.push("/purchase-requests/mine");
    },
    onError: (err) => {
      setConfirmOpen(false);
      if (err instanceof ApiError && err.status === 400) {
        const next: PurchaseErrors = {};
        for (const d of err.details) (next as Record<string, string>)[d.field] = d.message;
        setErrors(next);
        setFormError(err.message);
      } else {
        toast.error(errorMessage(err));
      }
    },
  });

  const set = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setFormError(null);
  };

  function onReview(e: React.FormEvent) {
    e.preventDefault();
    const errs = validatePurchaseForm(values, today);
    setErrors(errs);
    if (Object.keys(errs).length === 0) setConfirmOpen(true);
  }

  const displayName = mode === "existing" ? (material?.name ?? "-") : form.materialName.trim();
  const displayUnit = values.unit;

  return (
    <div>
      <PageHeader title="แจ้งจัดซื้อเพิ่ม" subtitle="แจ้งวัสดุที่หมดหรือยังไม่มีในระบบ เจ้าหน้าที่พัสดุจะได้รับแจ้งเตือน" />
      <form onSubmit={onReview} noValidate data-testid="purchase-form">
        <CardSection>
          <div className="flex flex-col gap-5">
            <fieldset className="flex flex-col gap-2 sm:flex-row">
              <legend className="mb-2 text-sm font-semibold text-ink">วัสดุที่ต้องการ</legend>
              <ModeRadio
                value="existing"
                checked={mode === "existing"}
                onChange={() => {
                  setMode("existing");
                  setErrors({});
                }}
                label="วัสดุที่มีในระบบ"
                testId="mode-existing"
              />
              <ModeRadio
                value="new"
                checked={mode === "new"}
                onChange={() => {
                  setMode("new");
                  setErrors({});
                }}
                label="วัสดุที่ไม่มีในระบบ"
                testId="mode-new"
              />
            </fieldset>

            {mode === "existing" ? (
              <MaterialAutocomplete
                selected={material}
                onSelect={(m) => {
                  setPicked(m);
                  setErrors((x) => ({ ...x, materialId: undefined }));
                }}
                error={errors.materialId}
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  label="ชื่อวัสดุ"
                  required
                  maxLength={200}
                  value={form.materialName}
                  onChange={(e) => set({ materialName: e.target.value })}
                  error={errors.materialName}
                  wrapperClassName="sm:col-span-2"
                  data-testid="pr-material-name"
                  id="pr-material-name"
                />
                <TextField label="รายละเอียด / คุณลักษณะ" maxLength={500} value={form.spec} onChange={(e) => set({ spec: e.target.value })} data-testid="pr-spec" id="pr-spec" />
                <TextField label="หน่วยนับ" maxLength={50} placeholder="เช่น อัน, รีม" value={form.unit} onChange={(e) => set({ unit: e.target.value })} error={errors.unit} data-testid="pr-unit" id="pr-unit" />
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={`จำนวน${displayUnit ? ` (${displayUnit})` : ""}`}
                required
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={form.quantity}
                onChange={(e) => set({ quantity: e.target.value })}
                error={errors.quantity}
                data-testid="pr-quantity"
                id="pr-quantity"
              />
              <TextField
                label="วันที่ต้องการรับ"
                required
                type="date"
                min={today}
                value={form.neededDate}
                onChange={(e) => set({ neededDate: e.target.value })}
                error={errors.neededDate}
                data-testid="pr-needed-date"
                id="pr-needed-date"
              />
              <TextAreaField
                label="เหตุผลที่ต้องการ"
                required
                maxLength={500}
                value={form.reason}
                onChange={(e) => set({ reason: e.target.value })}
                error={errors.reason}
                wrapperClassName="sm:col-span-2"
                data-testid="pr-reason"
                id="pr-reason"
              />
            </div>

            {formError && <Alert tone="error">{formError}</Alert>}

            <div className="flex justify-end">
              <Button type="submit" variant="accent" data-testid="pr-submit">
                ตรวจสอบและส่งคำขอ
              </Button>
            </div>
          </div>
        </CardSection>
      </form>

      <ConfirmModal
        open={confirmOpen}
        title="ยืนยันการส่งคำขอจัดซื้อ"
        confirmLabel="ยืนยันส่งคำขอ"
        loading={submit.isPending}
        onConfirm={() => submit.mutate()}
        onCancel={() => setConfirmOpen(false)}
      >
        <div data-testid="pr-summary">
          <DetailList
            items={[
              { label: "วัสดุ", value: displayName },
              { label: "ประเภท", value: mode === "existing" ? "วัสดุที่มีในระบบ" : "วัสดุที่ไม่มีในระบบ" },
              ...(mode === "new" && form.spec.trim() ? [{ label: "รายละเอียด", value: form.spec.trim() }] : []),
              { label: "จำนวน", value: `${form.quantity} ${displayUnit}`.trim() },
              { label: "วันที่ต้องการรับ", value: formatThaiDate(form.neededDate) },
              { label: "เหตุผล", value: form.reason.trim() },
            ]}
          />
        </div>
      </ConfirmModal>
    </div>
  );
}
