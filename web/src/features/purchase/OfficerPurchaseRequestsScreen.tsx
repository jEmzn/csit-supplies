"use client";

import { COMMON_TEXT } from "@/constants/common";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ClipboardCheck, ClipboardList, Clock3 } from "lucide-react";
import { api } from "@/api/endpoints";
import { purchaseStatusLabel } from "@/lib/labels";
import { useDebouncedValue } from "@/lib/hooks";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { DatePickerField } from "@/components/patterns/DatePickerField";
import { TextField } from "@/components/patterns/FormFields";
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
  { value: "DONE", icon: ClipboardCheck, label: COMMON_TEXT.purchaseDone },
] as const;
const TAB_VALUES: PurchaseRequestTab[] = [...WORKFLOW_TABS.map(({ value }) => value), "CANCELLED", "ALL"];
const PAGE_SIZE = 20;

/** S-08 รายการคำขอจัดซื้อเพิ่ม (เจ้าหน้าที่) */
export function OfficerPurchaseRequestsScreen() {
  const { user } = useAuth();
  const [tab, setTab] = useState<PurchaseRequestTab>("PENDING");
  const [month, setMonth] = useState("");
  const [requester, setRequester] = useState("");
  const [location, setLocation] = useState("");
  const [material, setMaterial] = useState("");
  const [page, setPage] = useState(1);
  const text = useDebouncedValue({ requester: requester.trim(), location: location.trim(), material: material.trim() }, 300);
  const filtered = Boolean(month || text.requester || text.location || text.material);
  const q = useQuery({
    queryKey: ["purchase-requests", "officer-list", tab, { month, ...text, page }],
    queryFn: () => api.purchaseRequests({
      status: tab === "ALL" ? undefined : tab,
      month: month || undefined,
      ...text,
      page,
      pageSize: PAGE_SIZE,
    }),
    placeholderData: (data, previous) => previous?.queryKey[2] === tab ? data : undefined,
  });
  const counts = usePurchaseRequestTabCounts(user?.id, q.isSuccess && !q.isPlaceholderData ? tab : null);

  const resetPage = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(1);
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PageHeader title={COMMON_TEXT.purchaseRequests} />
      <Tabs
        value={tab}
        onValueChange={(value) => {
          const selected = TAB_VALUES.find((status) => status === value);
          if (selected) resetPage(setTab)(selected);
        }}
        className="flex min-h-0 min-w-0 flex-1 flex-col gap-2"
      >
        <StatusTabsList workflow={WORKFLOW_TABS} cancelledLabel={purchaseStatusLabel("CANCELLED")} counts={counts} />
        {TAB_VALUES.map((value) => (
          <TabsContent key={value} value={value} className="min-h-0 min-w-0 flex-1 flex-col data-[state=active]:flex">
            {value === tab && (
              <CardSection className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-2.5 sm:p-3">
                <div className="grid shrink-0 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <DatePickerField label={PURCHASE_TEXT.requestedMonth} mode="month" value={month} onValueChange={resetPage(setMonth)} data-testid="filter-month" id="filter-month" />
                  <TextField label={PURCHASE_TEXT.requester} placeholder={PURCHASE_TEXT.searchRequester} value={requester} onChange={(e) => resetPage(setRequester)(e.target.value)} id="filter-requester" />
                  <TextField label={PURCHASE_TEXT.location} placeholder={REQUISITIONS_TEXT.searchLocation} value={location} onChange={(e) => resetPage(setLocation)(e.target.value)} id="filter-location" />
                  <TextField label={PURCHASE_TEXT.materialName} placeholder={PURCHASE_TEXT.searchMaterialName} value={material} onChange={(e) => resetPage(setMaterial)(e.target.value)} id="filter-material" />
                </div>

                <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                  {q.isLoading ? (
                    <LoadingState />
                  ) : q.isError ? (
                    <ErrorState error={q.error} onRetry={() => q.refetch()} />
                  ) : !q.data?.items.length ? (
                    <EmptyState title={PURCHASE_TEXT.noRequests} description={filtered || tab === "ALL" ? undefined : PURCHASE_TEXT.noRequestsForStatus} />
                  ) : (
                    <>
                      <PurchaseTable items={q.data.items} detailBase="/officer/purchase-requests" showRequester showLocation />
                      <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
                    </>
                  )}
                </div>
              </CardSection>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
