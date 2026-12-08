"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { requesterStatusPath } from "@/lib/nav";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { PurchaseRequestDetailHeader } from "./PurchaseRequestDetailHeader";
import { PurchaseRequestDetails } from "./PurchaseRequestDetails";

export function MyPurchaseRequestDetailScreen() {
  const id = Number(useParams<{ id: string }>().id);
  const request = useQuery({
    queryKey: ["purchase-requests", "detail", id],
    queryFn: () => api.purchaseRequest(id),
    enabled: Number.isSafeInteger(id) && id > 0,
  });

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4">
      <PurchaseRequestDetailHeader backHref={requesterStatusPath("purchases")} request={request.data} />
      {request.isLoading ? <LoadingState /> : request.data
        ? <PurchaseRequestDetails request={request.data} />
        : <ErrorState error={request.error} onRetry={request.isError ? () => request.refetch() : undefined} />}
    </div>
  );
}
