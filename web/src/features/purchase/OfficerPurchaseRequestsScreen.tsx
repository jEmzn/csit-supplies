"use client";

import { COMMON_TEXT } from "@/constants/common";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ClipboardCheck, ClipboardList, Clock3 } from "lucide-react";
import { api } from "@/api/endpoints";
import { purchaseStatusLabel } from "@/lib/labels";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Pagination } from "@/components/patterns/ListPagination";
import { StatusTabsList } from "@/components/patterns/StatusTabsList";
import { Tabs, TabsContent } from "@/components/ui/shadcn/tabs";
import { useAuth } from "@/providers/AuthProvider";
import { PurchaseTable } from "./PurchaseTable";
import { usePurchaseRequestTabCounts, type PurchaseRequestTab } from "./status-counts";

const WORKFLOW_TABS = [
  { value: "PENDING", icon: Clock3, label: purchaseStatusLabel("PENDING") },
  { value: "IN_PROGRESS", icon: ClipboardList, label: purchaseStatusLabel("IN_PROGRESS") },
  { value: "DONE", icon: ClipboardCheck, label: purchaseStatusLabel("DONE") },
] as const;
const TAB_VALUES: PurchaseRequestTab[] = [...WORKFLOW_TABS.map(({ value }) => value), "CANCELLED", "ALL"];
const PAGE_SIZE = 20;

/** S-08 รายการคำขอจัดซื้อเพิ่ม (เจ้าหน้าที่) */
export function OfficerPurchaseRequestsScreen() {
  const { user } = useAuth();
  const [tab, setTab] = useState<PurchaseRequestTab>("PENDING");
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["purchase-requests", "officer-list", tab, page],
    queryFn: () => api.purchaseRequests(tab === "ALL" ? undefined : tab, page, PAGE_SIZE),
    placeholderData: (data, previous) => previous?.queryKey[2] === tab ? data : undefined,
  });
  const counts = usePurchaseRequestTabCounts(user?.id, q.isSuccess && !q.isPlaceholderData ? tab : null);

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
