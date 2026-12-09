"use client";

import { COMMON_TEXT } from "@/constants/common";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { ClipboardCheck, ClipboardList, Clock3 } from "lucide-react";
import { api } from "@/api/endpoints";
import type { PurchaseRequestStatus } from "@/api/types";
import { purchaseStatusLabel } from "@/lib/labels";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Pagination } from "@/components/patterns/ListPagination";
import { StatusTabsList } from "@/components/patterns/StatusTabsList";
import { Tabs, TabsContent } from "@/components/ui/shadcn/tabs";
import { PurchaseTable } from "./PurchaseTable";

type TabValue = PurchaseRequestStatus | "ALL";
const WORKFLOW_TABS = [
  { value: "PENDING", icon: Clock3, label: purchaseStatusLabel("PENDING") },
  { value: "IN_PROGRESS", icon: ClipboardList, label: purchaseStatusLabel("IN_PROGRESS") },
  { value: "DONE", icon: ClipboardCheck, label: purchaseStatusLabel("DONE") },
] as const;
const COUNTED_STATUSES = [...WORKFLOW_TABS.map(({ value }) => value), "CANCELLED"] as const;
const TAB_VALUES: TabValue[] = [...COUNTED_STATUSES, "ALL"];
const PAGE_SIZE = 20;

/** S-08 รายการคำขอจัดซื้อเพิ่ม (เจ้าหน้าที่) */
export function OfficerPurchaseRequestsScreen() {
  const [tab, setTab] = useState<TabValue>("PENDING");
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["purchase-requests", "officer-list", tab, page],
    queryFn: () => api.purchaseRequests(tab === "ALL" ? undefined : tab, page, PAGE_SIZE),
    placeholderData: (data, previous) => previous?.queryKey[2] === tab ? data : undefined,
  });
  const [pending, inProgress, done, cancelled] = useQueries({
    queries: COUNTED_STATUSES.map((status) => ({
      queryKey: ["purchase-requests", "status-count", status],
      queryFn: async () => (await api.purchaseRequests(status, 1, 1)).total,
    })),
  });
  const counts = {
    PENDING: pending.data,
    IN_PROGRESS: inProgress.data || undefined,
    DONE: done.data || undefined,
    CANCELLED: cancelled.data || undefined,
    ALL: pending.data !== undefined && inProgress.data !== undefined && done.data !== undefined && cancelled.data !== undefined
      ? (pending.data + inProgress.data + done.data + cancelled.data || undefined)
      : undefined,
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PageHeader title={COMMON_TEXT.purchaseRequests} />
      <Tabs
        value={tab}
        onValueChange={(value) => {
          const selected = TAB_VALUES.find((status) => status === value);
          if (selected) {
            setTab(selected);
            setPage(1);
          }
        }}
        className="flex min-h-0 min-w-0 flex-1 flex-col gap-4"
      >
        <StatusTabsList workflow={WORKFLOW_TABS} cancelledLabel={purchaseStatusLabel("CANCELLED")} counts={counts} />
        {TAB_VALUES.map((value) => (
          <TabsContent key={value} value={value} className="min-h-0 min-w-0 flex-1 flex-col data-[state=active]:flex">
            {value === tab && (
              <CardSection className="flex min-h-0 min-w-0 flex-1 flex-col">
                {q.isLoading ? (
                  <LoadingState />
                ) : q.isError ? (
                  <ErrorState error={q.error} onRetry={() => q.refetch()} />
                ) : !q.data?.items.length ? (
                  <EmptyState title={PURCHASE_TEXT.noRequests} description={tab === "ALL" ? undefined : PURCHASE_TEXT.noRequestsForStatus} />
                ) : (
                  <>
                    <PurchaseTable items={q.data.items} detailBase="/officer/purchase-requests" showRequester />
                    <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
                  </>
                )}
              </CardSection>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
