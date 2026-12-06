"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import { useToast } from "@/providers/ToastProvider";
import { formatThaiDate, formatThaiDateTime } from "@/lib/date";
import { Button, LinkButton } from "@/components/ui/Button";
import { CardSection, DetailList, PageHeader } from "@/components/ui/Card";
import { Alert, ErrorState, Spinner } from "@/components/ui/Feedback";
import { ConfirmModal } from "@/components/ui/Modal";
import { Pill, StatusBadge } from "@/components/ui/StatusBadge";

/** S-08 รายละเอียดคำขอจัดซื้อ + ดำเนินการเสร็จสิ้น + ปุ่มลัดไปบันทึกรับเข้า */
export function OfficerPurchaseRequestDetailScreen() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const q = useQuery({ queryKey: ["purchase-requests", "detail", id], queryFn: () => api.purchaseRequest(id), enabled: Number.isFinite(id) });

  const done = useMutation({
    mutationFn: () => api.completePurchaseRequest(id),
    onSuccess: (p) => {
      setConfirmOpen(false);
      setNotice(null);
      queryClient.setQueryData(["purchase-requests", "detail", id], p);
      void queryClient.invalidateQueries({ queryKey: ["purchase-requests"] });
      toast.success("อัปเดตสถานะเป็นดำเนินการเสร็จสิ้นแล้ว แจ้งผู้เบิกเรียบร้อย");
    },
    onError: (err) => {
      setConfirmOpen(false);
      if (err instanceof ApiError && err.status === 409) {
        setNotice(err.message);
        void queryClient.invalidateQueries({ queryKey: ["purchase-requests"] });
      } else {
        toast.error(errorMessage(err));
      }
    },
  });

  if (q.isLoading) return <Spinner />;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const p = q.data;

  return (
    <div>
      <PageHeader
        title="รายละเอียดคำขอจัดซื้อ"
        actions={
          <>
            <LinkButton href="/officer/purchase-requests" variant="secondary">
              กลับไปรายการ
            </LinkButton>
            {p.materialId && (
              <LinkButton href={`/officer/stock?receiveMaterialId=${p.materialId}`} variant="secondary" data-testid="go-receive">
                บันทึกรับเข้า
              </LinkButton>
            )}
            {p.status === "PENDING" && (
              <Button variant="accent" onClick={() => setConfirmOpen(true)} data-testid="mark-done">
                ดำเนินการเสร็จสิ้น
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
      <CardSection>
        <DetailList
          items={[
            { label: "ผู้แจ้ง", value: p.requester.name, testId: "pr-requester" },
            { label: "วันที่แจ้ง", value: formatThaiDateTime(p.createdAt) },
            { label: "วัสดุ", value: <span data-testid="pr-material">{p.materialName}</span> },
            { label: "ประเภทวัสดุ", value: <Pill tone={p.materialId ? "info" : "neutral"}>{p.materialId ? "มีในระบบ" : "ไม่มีในระบบ"}</Pill> },
            { label: "รายละเอียด", value: p.spec || "-" },
            { label: "จำนวน", value: `${p.quantity} ${p.unit ?? ""}`.trim(), testId: "pr-quantity-value" },
            { label: "เหตุผล", value: p.reason },
            { label: "วันที่ต้องการรับ", value: formatThaiDate(p.neededDate) },
            { label: "สถานะ", value: <StatusBadge kind="purchase" status={p.status} /> },
            ...(p.status === "DONE"
              ? [{ label: "ดำเนินการเสร็จเมื่อ", value: `${formatThaiDateTime(p.completedAt)}${p.completedBy ? ` · ${p.completedBy.name}` : ""}` }]
              : []),
          ]}
        />
      </CardSection>

      <ConfirmModal
        open={confirmOpen}
        title="ยืนยันการอัปเดตสถานะ"
        message={`เปลี่ยนสถานะคำขอจัดซื้อ "${p.materialName}" เป็นดำเนินการเสร็จสิ้น และแจ้งผู้เบิก?`}
        confirmLabel="ยืนยัน ดำเนินการเสร็จสิ้น"
        loading={done.isPending}
        onConfirm={() => done.mutate()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
