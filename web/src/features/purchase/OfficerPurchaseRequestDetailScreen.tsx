"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import type { PurchaseRequestStatus } from "@/api/types";
import { ApiError, errorMessage } from "@/api/client";
import { COMMON_TEXT } from "@/constants/common";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { useToast } from "@/providers/ToastProvider";
import { Button } from "@/components/ui/shadcn/button";
import { Alert } from "@/components/ui/shadcn/alert";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { PurchaseRequestDetailHeader } from "./PurchaseRequestDetailHeader";
import { PurchaseRequestDetails } from "./PurchaseRequestDetails";

const NEXT_STATUS = {
  PENDING: "IN_PROGRESS",
  IN_PROGRESS: "DONE",
  DONE: null,
} satisfies Record<PurchaseRequestStatus, PurchaseRequestStatus | null>;

export function OfficerPurchaseRequestDetailScreen() {
  const id = Number(useParams<{ id: string }>().id);
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const queryKey = ["purchase-requests", "detail", id] as const;

  const request = useQuery({ queryKey, queryFn: () => api.purchaseRequest(id), enabled: Number.isSafeInteger(id) && id > 0 });
  const update = useMutation({
    mutationFn: (status: "IN_PROGRESS" | "DONE") => api.updatePurchaseRequestStatus(id, status),
    onSuccess: (p) => {
      setConfirmOpen(false);
      setNotice(null);
      queryClient.setQueryData(queryKey, p);
      void queryClient.invalidateQueries({ queryKey: ["purchase-requests"] });
      toast.success(p.status === "DONE" ? PURCHASE_TEXT.completedNotice : PURCHASE_TEXT.startedNotice);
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

  const purchase = request.data;
  const next = purchase ? NEXT_STATUS[purchase.status] : null;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4">
      <PurchaseRequestDetailHeader backHref="/officer/purchase-requests" request={purchase} />
      {notice && <Alert variant="destructive" data-testid="status-notice">{notice}</Alert>}
      {request.isLoading ? <LoadingState /> : purchase ? (
        <PurchaseRequestDetails
          request={purchase}
          officer
          timelineAction={next ? {
            status: next,
            content: (
              <Button
                variant="accent"
                size="sm"
                className="max-w-full px-2 leading-tight whitespace-normal"
                loading={update.isPending && next === "IN_PROGRESS"}
                disabled={update.isPending}
                onClick={next === "IN_PROGRESS" ? () => update.mutate(next) : () => setConfirmOpen(true)}
                data-testid={next === "IN_PROGRESS" ? "mark-in-progress" : "mark-done"}
              >
                {next === "IN_PROGRESS" ? PURCHASE_TEXT.startProcessing : COMMON_TEXT.purchaseDone}
              </Button>
            ),
          } : undefined}
        />
      ) : <ErrorState error={request.error} onRetry={request.isError ? () => request.refetch() : undefined} />}
      {purchase && (
        <ConfirmModal
          open={confirmOpen && next === "DONE"}
          title={PURCHASE_TEXT.confirmStatusUpdate}
          message={PURCHASE_TEXT.confirmCompletionBody(PURCHASE_TEXT.requestCode(purchase.id))}
          confirmLabel={PURCHASE_TEXT.confirmCompletion}
          loading={update.isPending}
          onConfirm={() => update.mutate("DONE")}
          onCancel={() => setConfirmOpen(false)}
        />
      )}
    </div>
  );
}
