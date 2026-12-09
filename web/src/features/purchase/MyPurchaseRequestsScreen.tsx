"use client";

import { COMMON_TEXT } from "@/constants/common";
import { PURCHASE_TEXT } from "@/constants/purchase";
import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { api } from "@/api/endpoints";
import { purchaseRequestFormPath } from "@/lib/nav";
import { Button } from "@/components/ui/shadcn/button";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Pagination } from "@/components/patterns/ListPagination";
import { PurchaseTable } from "./PurchaseTable";
import { purchaseMaterials } from "./purchase-materials";
import { REQUESTER_STATUS_TEXT } from "@/constants/requester-status";
import { useRequesterHistory, type HistoryFilters } from "@/features/status/requester-history";

/** S-06 คำขอจัดซื้อเพิ่มของฉัน */
export function MyPurchaseRequestsScreen({ filters }: { filters?: HistoryFilters }) {
  const { query, data, setPage, filtered } = useRequesterHistory({
    key: "purchase-requests",
    load: api.myPurchaseRequests,
    filters,
    getDate: (item) => item.createdAt,
    getSearchText: (item) => [
      PURCHASE_TEXT.requestCode(item.id),
      ...purchaseMaterials(item).map((line) => line.materialName),
    ].join(" "),
  });
  if (query.isLoading) return <LoadingState />;
  if (query.isError || !data) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  if (data.items.length === 0) {
    if (filtered) return <EmptyState title={REQUESTER_STATUS_TEXT.noMatches} />;
    return (
      <EmptyState
        title={PURCHASE_TEXT.noMyPurchaseRequests}
        action={(
          <Button asChild>
            <Link href={purchaseRequestFormPath()}>
              <ShoppingCart aria-hidden />
              {COMMON_TEXT.requestPurchase}
            </Link>
          </Button>
        )}
      />
    );
  }

  return (
    <>
      <PurchaseTable items={data.items} detailBase="/purchase-requests" showRequestNumber />
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
    </>
  );
}
