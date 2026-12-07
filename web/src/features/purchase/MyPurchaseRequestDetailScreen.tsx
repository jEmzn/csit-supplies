"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { requesterStatusPath } from "@/lib/nav";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Button } from "@/components/ui/shadcn/button";
import { PurchaseRequestDetails } from "./PurchaseRequestDetails";

export function MyPurchaseRequestDetailScreen() {
  const id = Number(useParams<{ id: string }>().id);
  const request = useQuery({
    queryKey: ["purchase-requests", "detail", id],
    queryFn: () => api.purchaseRequest(id),
    enabled: Number.isSafeInteger(id) && id > 0,
  });
  const requestCode = request.data ? PURCHASE_TEXT.requestCode(request.data.id) : null;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4">
      <header className="flex flex-wrap items-center gap-2 sm:gap-3">
        <Button asChild variant="outline" size="icon">
          <Link href={requesterStatusPath("purchases")} aria-label={PURCHASE_TEXT.backToList} title={PURCHASE_TEXT.backToList}>
            <ArrowLeft aria-hidden="true" />
          </Link>
        </Button>
        {request.data ? (
          <>
            <h1 className="text-base font-semibold text-primary sm:text-xl" aria-label={`${PURCHASE_TEXT.requestNumber} ${requestCode}`} data-testid="page-title">
              {requestCode}
            </h1>
            <StatusBadge kind="purchase" status={request.data.status} />
          </>
        ) : <h1 className="sr-only">{PURCHASE_TEXT.detailTitle}</h1>}
      </header>
      {request.isLoading ? <LoadingState /> : request.data
        ? <PurchaseRequestDetails request={request.data} />
        : <ErrorState error={request.error} onRetry={request.isError ? () => request.refetch() : undefined} />}
    </div>
  );
}
