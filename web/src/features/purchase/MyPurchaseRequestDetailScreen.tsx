"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { requesterStatusPath } from "@/lib/nav";
import { useToast } from "@/providers/ToastProvider";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { RequestDetailFallback } from "@/components/patterns/RequestDetailLayout";
import { PurchaseRequestDetails } from "./PurchaseRequestDetails";

export function MyPurchaseRequestDetailScreen() {
  const id = Number(useParams<{ id: string }>().id);
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const detailKey = ["purchase-requests", "detail", id];
  const request = useQuery({
    queryKey: detailKey,
    queryFn: () => api.purchaseRequest(id),
    enabled: Number.isSafeInteger(id) && id > 0,
  });

  // BR-16: the owner may cancel while the request is still PENDING
  const cancel = useMutation({
    mutationFn: () => api.cancelPurchaseRequest(id),
    onSuccess: (p) => {
      setConfirmOpen(false);
      setNotice(null);
      queryClient.setQueryData(detailKey, p);
      void queryClient.invalidateQueries({ queryKey: ["purchase-requests"] });
      toast.success(PURCHASE_TEXT.cancellationSuccess(PURCHASE_TEXT.requestCode(p.id)));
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

  const data = request.data;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4 lg:min-h-0">
      {data
        ? (
          <PurchaseRequestDetails
            request={data}
            backHref={requesterStatusPath("purchases")}
            trackingAction={data.status === "PENDING" && (
              <Button variant="destructive" size="sm" className="ml-auto" onClick={() => setConfirmOpen(true)} data-testid="cancel-purchase-request">
                {PURCHASE_TEXT.cancelRequest}
              </Button>
            )}
            trackingNotice={notice && <Alert variant="destructive" className="mt-3" data-testid="cancel-notice">{notice}</Alert>}
          />
        )
        : (
          <RequestDetailFallback title={PURCHASE_TEXT.detailTitle} back={{ href: requesterStatusPath("purchases"), label: PURCHASE_TEXT.backToList }}>
            {request.isLoading ? <LoadingState /> : <ErrorState error={request.error} onRetry={request.isError ? () => request.refetch() : undefined} />}
          </RequestDetailFallback>
        )}
      {data && (
        <ConfirmModal
          open={confirmOpen}
          title={PURCHASE_TEXT.cancelConfirmationTitle}
          message={PURCHASE_TEXT.cancelConfirmationBody(PURCHASE_TEXT.requestCode(data.id))}
          confirmLabel={PURCHASE_TEXT.confirmCancellation}
          tone="danger"
          loading={cancel.isPending}
          onConfirm={() => cancel.mutate()}
          onCancel={() => setConfirmOpen(false)}
        />
      )}
    </div>
  );
}
