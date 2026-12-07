"use client";

import { COMMON_TEXT } from "@/constants/common";
import { PURCHASE_TEXT } from "@/constants/purchase";
import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import { useToast } from "@/providers/ToastProvider";
import { Button } from "@/components/ui/shadcn/button";
import { PageHeader } from "@/components/patterns/PageSections";
import { Alert } from "@/components/ui/shadcn/alert";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { PurchaseRequestDetails } from "./PurchaseRequestDetails";
import { purchaseMaterials } from "./purchase-materials";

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
      toast.success(PURCHASE_TEXT.completedNotice);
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

  if (q.isLoading) return <LoadingState />;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const p = q.data;
  const materials = purchaseMaterials(p);

  return (
    <div>
      <PageHeader
        title={PURCHASE_TEXT.detailTitle}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/officer/purchase-requests">
                {PURCHASE_TEXT.backToList}
              </Link>
            </Button>
            {materials.length === 1 && p.materialId && (
              <Button asChild variant="outline">
                <Link href={`/officer/stock?receiveMaterialId=${p.materialId}`} data-testid="go-receive">
                  {COMMON_TEXT.recordReceipt}
                </Link>
              </Button>
            )}
            {p.status === "PENDING" && (
              <Button variant="accent" onClick={() => setConfirmOpen(true)} data-testid="mark-done">
                {COMMON_TEXT.purchaseDone}
              </Button>
            )}
          </>
        }
      />
      {notice && (
        <Alert variant="destructive" className="mb-4" data-testid="status-notice">
          {notice}
        </Alert>
      )}
      <PurchaseRequestDetails request={p} officer />

      <ConfirmModal
        open={confirmOpen}
        title={PURCHASE_TEXT.confirmStatusUpdate}
        message={PURCHASE_TEXT.confirmCompletionBody(materials.length === 1 ? p.materialName : PURCHASE_TEXT.requestCode(p.id))}
        confirmLabel={PURCHASE_TEXT.confirmCompletion}
        loading={done.isPending}
        onConfirm={() => done.mutate()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
