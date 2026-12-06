"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { Material, Requisition } from "@/api/types";
import { useToast } from "@/providers/ToastProvider";
import { validateIssuedQty } from "@/lib/validation";
import { cn } from "@/lib/cn";
import { Button, LinkButton } from "@/components/ui/Button";
import { CardSection, PageHeader } from "@/components/ui/Card";
import { Alert, ErrorState, Spinner } from "@/components/ui/Feedback";
import { ConfirmModal } from "@/components/ui/Modal";
import { Pill } from "@/components/ui/StatusBadge";
import { RequisitionInfo, RequisitionTimeline } from "./RequisitionParts";

interface BodyProps {
  requisition: Requisition;
  materials: Material[] | undefined;
}

/** Inner view (keyed by requisition id). */
export function OfficerRequisitionBody({ requisition: r, materials }: BodyProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [issued, setIssued] = useState<Record<number, string>>(() =>
    Object.fromEntries(r.items.map((it) => [it.materialId, String(it.requestedQty)])),
  );
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [confirm, setConfirm] = useState<"ack" | "prepare" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const matById = new Map((materials ?? []).map((m) => [m.id, m]));

  const refreshAfter = () => {
    void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
    void queryClient.invalidateQueries({ queryKey: ["materials"] });
  };

  const onConflict = (err: unknown) => {
    setConfirm(null);
    if (err instanceof ApiError && err.status === 409) {
      setNotice(err.message);
      refreshAfter();
      return true;
    }
    return false;
  };

  const acknowledge = useMutation({
    mutationFn: () =>
      api.acknowledgeRequisition(r.id, {
        items: r.items.map((it) => ({ materialId: it.materialId, issuedQty: Number(issued[it.materialId]) })),
      }),
    onSuccess: (updated) => {
      setConfirm(null);
      setNotice(null);
      queryClient.setQueryData(["requisitions", "detail", r.id], updated);
      refreshAfter();
      toast.success(`รับทราบใบเบิก ${updated.number} แล้ว ยอดคงเหลือถูกตัดตามจำนวนที่จ่ายจริง`);
    },
    onError: (err) => {
      if (onConflict(err)) return;
      setConfirm(null);
      if (err instanceof ApiError && err.status === 400) {
        const next: Record<number, string> = {};
        for (const d of err.details) {
          const m = /^items\[(\d+)\]/.exec(d.field);
          const item = m ? r.items[Number(m[1])] : undefined;
          if (item) next[item.materialId] = d.message;
        }
        setRowErrors(next);
        if (Object.keys(next).length === 0) setNotice(err.message);
      } else {
        toast.error(errorMessage(err));
      }
    },
  });

  const prepare = useMutation({
    mutationFn: () => api.prepareRequisition(r.id),
    onSuccess: (updated) => {
      setConfirm(null);
      setNotice(null);
      queryClient.setQueryData(["requisitions", "detail", r.id], updated);
      refreshAfter();
      toast.success(`ใบเบิก ${updated.number} จัดเตรียมเสร็จสิ้น แจ้งผู้เบิกแล้ว`);
    },
    onError: (err) => {
      if (!onConflict(err)) {
        setConfirm(null);
        toast.error(errorMessage(err));
      }
    },
  });

  function requestAcknowledge() {
    const errs: Record<number, string> = {};
    for (const it of r.items) {
      const e = validateIssuedQty(issued[it.materialId] ?? "", it.requestedQty);
      if (e) errs[it.materialId] = e;
    }
    setRowErrors(errs);
    if (Object.keys(errs).length === 0) setConfirm("ack");
  }

  const editable = r.status === "PENDING";
  const anyShort = r.items.some((it) => editable && Number(issued[it.materialId]) < it.requestedQty);

  return (
    <div>
      <PageHeader
        title={`ใบเบิก ${r.number}`}
        actions={
          <>
            <LinkButton href="/officer/requisitions" variant="secondary">
              กลับไปรายการใบเบิก
            </LinkButton>
            {r.status === "PENDING" && (
              <Button variant="accent" onClick={requestAcknowledge} data-testid="acknowledge">
                รับทราบใบเบิก
              </Button>
            )}
            {r.status === "ACKNOWLEDGED" && (
              <Button variant="accent" onClick={() => setConfirm("prepare")} data-testid="prepare">
                จัดเตรียมเสร็จสิ้น
              </Button>
            )}
          </>
        }
      />

      {notice && (
        <Alert tone="error" className="mb-4" testId="status-notice">
          {notice}
        </Alert>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-5">
          <CardSection title="ข้อมูลใบเบิก">
            <RequisitionInfo requisition={r} />
          </CardSection>

          <CardSection title={editable ? "รายการวัสดุ และจำนวนที่จ่ายจริง" : "รายการวัสดุ"}>
            {editable && (
              <p className="mb-3 text-sm text-muted">
                ค่าเริ่มต้นคือจำนวนที่ขอ ลดได้ตั้งแต่ 0 ถึงจำนวนที่ขอ หากของไม่พอหรือจ่ายไม่ครบ ยอดคงเหลือจะลดตามจำนวนที่จ่ายจริงเมื่อกดรับทราบ
              </p>
            )}
            <table className="rtable" data-testid="items-table">
              <thead>
                <tr>
                  <th>วัสดุ</th>
                  <th className="num">ยอดคงเหลือปัจจุบัน</th>
                  <th className="num">จำนวนที่ขอ</th>
                  <th className="num">จำนวนที่จ่ายจริง</th>
                  <th>หน่วย</th>
                </tr>
              </thead>
              <tbody>
                {r.items.map((it) => {
                  const m = matById.get(it.materialId);
                  const value = issued[it.materialId] ?? "";
                  const short = editable && value !== "" && Number(value) < it.requestedQty;
                  const err = rowErrors[it.materialId];
                  return (
                    <tr key={it.materialId} data-testid="item-row" data-material-id={it.materialId} data-short={short ? "true" : "false"} className={cn(short && "bg-accent-100/60")}>
                      <td data-label="วัสดุ">
                        <span className="font-semibold">{it.materialName}</span>
                        <span className="block text-sm text-muted">
                          {it.materialCode}
                          {it.model ? ` · ${it.model}` : ""}
                        </span>
                      </td>
                      <td className="num" data-label="ยอดคงเหลือปัจจุบัน" data-testid="current-balance">
                        {m ? m.balance : "-"}
                      </td>
                      <td className="num" data-label="จำนวนที่ขอ" data-testid="requested-qty">
                        {it.requestedQty}
                      </td>
                      <td className="num" data-label="จำนวนที่จ่ายจริง">
                        {editable ? (
                          <div className="flex flex-col items-end gap-1">
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={it.requestedQty}
                              step={1}
                              value={value}
                              onChange={(e) => {
                                setIssued((s) => ({ ...s, [it.materialId]: e.target.value }));
                                setRowErrors((x) => {
                                  const { [it.materialId]: _removed, ...rest } = x;
                                  void _removed;
                                  return rest;
                                });
                              }}
                              aria-label={`จำนวนที่จ่ายจริง ${it.materialName}`}
                              aria-invalid={err ? true : undefined}
                              data-testid={`issued-qty-${it.materialId}`}
                              className={cn("min-h-10 w-24 rounded-md border bg-surface px-2 text-center", err ? "border-danger-600" : "border-line")}
                            />
                            {short && <Pill tone="warn">จ่ายน้อยกว่าที่ขอ</Pill>}
                            {err && (
                              <span role="alert" className="text-sm font-medium text-danger-600" data-testid="issued-qty-error">
                                {err}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span data-testid="issued-qty">{it.issuedQty ?? "-"}</span>
                        )}
                      </td>
                      <td data-label="หน่วย">{it.unit}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardSection>
        </div>
        <CardSection title="ติดตามสถานะ" className="self-start">
          <RequisitionTimeline requisition={r} />
        </CardSection>
      </div>

      <ConfirmModal
        open={confirm === "ack"}
        title="ยืนยันการรับทราบใบเบิก"
        message={`รับทราบใบเบิก ${r.number} และบันทึกจำนวนที่จ่ายจริง? ยอดคงเหลือจะถูกตัดทันที`}
        confirmLabel="ยืนยันรับทราบ"
        loading={acknowledge.isPending}
        onConfirm={() => acknowledge.mutate()}
        onCancel={() => setConfirm(null)}
      >
        <ul className="mt-3 divide-y divide-line rounded-md border border-line text-sm" data-testid="ack-summary">
          {r.items.map((it) => (
            <li key={it.materialId} className="flex justify-between gap-3 px-3 py-2">
              <span>{it.materialName}</span>
              <span className="whitespace-nowrap font-semibold">
                {issued[it.materialId]} / {it.requestedQty} {it.unit}
              </span>
            </li>
          ))}
        </ul>
        {anyShort && <p className="mt-2 text-sm text-st-pending-fg">มีรายการที่จ่ายน้อยกว่าที่ขอ ส่วนต่างจะกลับมาอยู่ในยอดที่เบิกได้</p>}
      </ConfirmModal>

      <ConfirmModal
        open={confirm === "prepare"}
        title="ยืนยันการจัดเตรียมเสร็จสิ้น"
        message={`จัดเตรียมวัสดุตามใบเบิก ${r.number} เสร็จแล้ว และแจ้งผู้เบิกให้มารับของ?`}
        confirmLabel="ยืนยันจัดเตรียมเสร็จสิ้น"
        loading={prepare.isPending}
        onConfirm={() => prepare.mutate()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}

/** S-07 รายละเอียดใบเบิก (เจ้าหน้าที่) */
export function OfficerRequisitionDetailScreen() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const q = useQuery({ queryKey: ["requisitions", "detail", id], queryFn: () => api.requisition(id), enabled: Number.isFinite(id) });
  const materials = useQuery({ queryKey: ["materials", "all"], queryFn: api.allMaterials });

  if (q.isLoading) return <Spinner />;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return <OfficerRequisitionBody key={q.data.id} requisition={q.data} materials={materials.data} />;
}
