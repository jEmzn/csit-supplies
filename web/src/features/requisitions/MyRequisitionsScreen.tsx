"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import Link from "next/link";
import { api } from "@/api/endpoints";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Button } from "@/components/ui/shadcn/button";
import { Pagination } from "@/components/patterns/ListPagination";
import { RequisitionTable } from "./RequisitionTable";
import { REQUESTER_STATUS_TEXT } from "@/constants/requester-status";
import { useRequesterHistory, type HistoryFilters } from "@/features/status/requester-history";

/** S-04 ใบเบิกวัสดุของฉัน (รายการ) */
export function MyRequisitionsScreen({ filters }: { filters?: HistoryFilters }) {
  const { query, data, setPage, filtered } = useRequesterHistory({
    key: "requisitions",
    load: api.myRequisitions,
    filters,
    getDate: (item) => item.requestedAt,
    getSearchText: (item) => `${item.number} ${item.location}`,
  });

  if (query.isLoading) return <LoadingState />;
  if (query.isError || !data) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  if (data.items.length === 0) {
    if (filtered) return <EmptyState title={REQUESTER_STATUS_TEXT.noMatches} />;
    return (
      <EmptyState
        title={REQUISITIONS_TEXT.noMyRequisitions}
        description={REQUISITIONS_TEXT.noMyRequisitionsDetails}
        action={<Button asChild><Link href="/requisitions/new">{COMMON_TEXT.newRequisition}</Link></Button>}
      />
    );
  }

  return (
    <>
      <RequisitionTable items={data.items} basePath="/requisitions" />
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
    </>
  );
}
