"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import { useToast } from "@/providers/ToastProvider";
import { Button, LinkButton } from "@/components/ui/Button";
import { CardSection, PageHeader } from "@/components/ui/Card";
import { Alert, ErrorState, Spinner } from "@/components/ui/Feedback";
import { ConfirmModal } from "@/components/ui/Modal";
import { RequisitionInfo, RequisitionTimeline } from "./RequisitionParts";

/** S-04 รายละเอียดใบเบิกของฉัน: timeline, ขอ/จ่ายจริง, ปุ่มยกเลิก (เฉพาะ PENDING) */
export function MyRequisitionDetailScreen() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const q = useQuery({ queryKey: ["requisitions", "detail", id], queryFn: () => api.requisition(id), enabled: Number.isFinite(id) });

  const cancel = useMutation({
    mutationFn: () => api.cancelRequisition(id),
    onSuccess: (r) => {
      setConfirmOpen(false);
      setNotice(null);
      queryClient.setQueryData(["requisitions", "detail", id], r);
      void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
      toast.success(`ยกเลิกใบเบิก ${r.number} เรียบร้อย`);
    },
    onError: (err) => {
      setConfirmOpen(false);
      if (err instanceof ApiError && err.status === 409) {
        setNotice(err.message);
        void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
      } else {
        toast.error(errorMessage(err));
      }
    },
  });

  if (q.isLoading) return <Spinner />;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const r = q.data;

  return (
    <div>
      <PageHeader
        title={`ใบเบิก ${r.number}`}
        actions={
          <>
            <LinkButton href="/requisitions/mine" variant="secondary">
              กลับไปใบเบิกของฉัน
            </LinkButton>
            {r.status === "PENDING" && (
              <Button variant="danger" onClick={() => setConfirmOpen(true)} data-testid="cancel-requisition">
                ยกเลิกใบเบิก
              </Button>
            )}
          </>
        }
      />

      {notice && (
        <Alert tone="error" className="mb-4" testId="cancel-notice">
          {notice}
        </Alert>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-5">
          <CardSection title="ข้อมูลใบเบิก">
            <RequisitionInfo requisition={r} />
          </CardSection>
          <CardSection title="รายการวัสดุ">
            <table className="rtable" data-testid="items-table">
              <thead>
                <tr>
                  <th>รหัส</th>
                  <th>วัสดุ</th>
                  <th className="num">จำนวนที่ขอ</th>
                  <th className="num">จำนวนที่จ่ายจริง</th>
                  <th>หน่วย</th>
                </tr>
              </thead>
              <tbody>
                {r.items.map((it) => (
                  <tr key={it.materialId} data-testid="item-row">
                    <td data-label="รหัส">{it.materialCode ?? "-"}</td>
                    <td data-label="วัสดุ">
                      <span className="font-semibold">{it.materialName}</span>
                      {it.model && <span className="block text-sm text-muted">{it.model}</span>}
                    </td>
                    <td className="num" data-label="จำนวนที่ขอ" data-testid="requested-qty">
                      {it.requestedQty}
                    </td>
                    <td className="num" data-label="จำนวนที่จ่ายจริง" data-testid="issued-qty">
                      {it.issuedQty === null ? <span className="text-muted">รอรับทราบ</span> : it.issuedQty}
                    </td>
                    <td data-label="หน่วย">{it.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardSection>
        </div>
        <CardSection title="ติดตามสถานะ" className="self-start">
          <RequisitionTimeline requisition={r} />
        </CardSection>
      </div>

      <ConfirmModal
        open={confirmOpen}
        title="ยืนยันการยกเลิกใบเบิก"
        message={`ยืนยันการยกเลิกใบเบิก ${r.number}? ยอดที่จองไว้จะถูกคืนทันที`}
        confirmLabel="ยืนยันยกเลิกใบเบิก"
        tone="danger"
        loading={cancel.isPending}
        onConfirm={() => cancel.mutate()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
