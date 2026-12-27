"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock3, PackageCheck, PackageOpen } from "lucide-react";
import { api } from "@/api/endpoints";
import { requisitionStatusLabel } from "@/lib/labels";
import { useDebouncedValue } from "@/lib/hooks";
import { useAuth } from "@/providers/AuthProvider";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { TextField } from "@/components/patterns/FormFields";
import { DatePickerField } from "@/components/patterns/DatePickerField";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Pagination } from "@/components/patterns/ListPagination";
import { StatusTabsList } from "@/components/patterns/StatusTabsList";
import { Button } from "@/components/ui/shadcn/button";
import { RECEIPT_TEXT } from "@/constants/supply-reviews";
import { Tabs, TabsContent } from "@/components/ui/shadcn/tabs";
import { RequisitionTable } from "./RequisitionTable";
import { REQUISITION_REFRESH_MS, useRequisitionTabCounts, type RequisitionTab } from "./status-counts";

const PAGE_SIZE = 20;

const PREPARATION_TABS = ([
  { value: "PENDING", icon: Clock3 },
  { value: "ACKNOWLEDGED", icon: PackageOpen },
  { value: "PREPARED", icon: PackageCheck },
] as const).map((item) => ({ ...item, label: requisitionStatusLabel(item.value) }));
const TAB_VALUES: RequisitionTab[] = [...PREPARATION_TABS.map(({ value }) => value), "CANCELLED", "ALL"];

/** S-07 รายการใบเบิกวัสดุ (เจ้าหน้าที่): ตัวกรอง FR-14 + แท็บสถานะ */
export function OfficerRequisitionsScreen() {
  const { user } = useAuth();
  const [tab, setTab] = useState<RequisitionTab>("PENDING");
  const [month, setMonth] = useState("");
  const [requester, setRequester] = useState("");
  const [location, setLocation] = useState("");
  const [number, setNumber] = useState("");
  const [awaitingReceipt, setAwaitingReceipt] = useState(false);
  const [page, setPage] = useState(1);

  const text = useDebouncedValue({ requester: requester.trim(), location: location.trim(), number: number.trim() }, 300);

  // "จัดเตรียมเสร็จสิ้น" tab only: pickups that both sides have not confirmed yet
  const onlyAwaiting = tab === "PREPARED" && awaitingReceipt;

  const q = useQuery({
    queryKey: ["requisitions", "officer-list", { tab, month, ...text, page, onlyAwaiting }],
    queryFn: () =>
      api.requisitions({
        status: tab === "ALL" ? undefined : tab,
        month: month || undefined,
        requester: text.requester,
        location: text.location,
        number: text.number,
        awaitingReceipt: onlyAwaiting || undefined,
        page,
        pageSize: PAGE_SIZE,
      }),
    placeholderData: (p) => p,
    refetchInterval: REQUISITION_REFRESH_MS,
  });
  const counts = useRequisitionTabCounts(user?.id, q.isSuccess && !q.isPlaceholderData && !onlyAwaiting ? tab : null);

  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PageHeader title={COMMON_TEXT.officerRequisitions} />
      <Tabs value={tab} onValueChange={(value) => {
        const selected = TAB_VALUES.find((status) => status === value);
        if (selected) reset(setTab)(selected);
      }} className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        <StatusTabsList workflow={PREPARATION_TABS} cancelledLabel={requisitionStatusLabel("CANCELLED")} counts={counts} />
        {TAB_VALUES.map((value) => (
          <TabsContent key={value} value={value} className="min-h-0 min-w-0 flex-1 flex-col data-[state=active]:flex">
            {value === tab && (
              <CardSection className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-2.5 sm:p-3">
                <div className="grid shrink-0 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <DatePickerField label={REQUISITIONS_TEXT.requestedMonth} mode="month" value={month} onValueChange={reset(setMonth)} data-testid="filter-month" id="filter-month" />
                  <TextField label={REQUISITIONS_TEXT.requesterName} placeholder={REQUISITIONS_TEXT.searchRequesterName} value={requester} onChange={(e) => reset(setRequester)(e.target.value)} data-testid="filter-requester" id="filter-requester" />
                  <TextField label={COMMON_TEXT.location} placeholder={REQUISITIONS_TEXT.searchLocation} value={location} onChange={(e) => reset(setLocation)(e.target.value)} data-testid="filter-location" id="filter-location" />
                  <TextField label={COMMON_TEXT.requisitionNumber} placeholder={REQUISITIONS_TEXT.searchRequisitionNumber} value={number} onChange={(e) => reset(setNumber)(e.target.value)} data-testid="filter-number" id="filter-number" />
                </div>
                {tab === "PREPARED" && (
                  <Button
                    size="sm"
                    variant={awaitingReceipt ? "default" : "outline"}
                    aria-pressed={awaitingReceipt}
                    className="shrink-0 self-start"
                    onClick={() => reset(setAwaitingReceipt)(!awaitingReceipt)}
                    data-testid="filter-awaiting-receipt"
                  >
                    <PackageCheck aria-hidden />{RECEIPT_TEXT.awaitingFilter}
                  </Button>
                )}

                <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="requisition-list">
                  {q.isLoading ? (
                    <LoadingState />
                  ) : q.isError ? (
                    <ErrorState error={q.error} onRetry={() => q.refetch()} />
                  ) : q.data && q.data.items.length === 0 ? (
                    <EmptyState title={REQUISITIONS_TEXT.noRequisitions} description={REQUISITIONS_TEXT.noRequisitionsDetails} />
                  ) : (
                    q.data && (
                      <>
                        <RequisitionTable items={q.data.items} basePath="/officer/requisitions" showRequester />
                        <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
                      </>
                    )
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
