"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Clock3, PackageCheck, PackageOpen, Truck } from "lucide-react";
import { api } from "@/api/endpoints";
import type { OfficerDeliveryStatus } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { requisitionStatusLabel } from "@/lib/labels";
import { useDebouncedValue } from "@/lib/hooks";
import { OFFICER_REQUISITIONS_PATH, officerDeliveryPath } from "@/lib/nav";
import { useAuth } from "@/providers/AuthProvider";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { SelectField, TextField } from "@/components/patterns/FormFields";
import { DatePickerField } from "@/components/patterns/DatePickerField";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Pagination } from "@/components/patterns/ListPagination";
import { StatusTabsList } from "@/components/patterns/StatusTabsList";
import { Tabs, TabsContent } from "@/components/ui/shadcn/tabs";
import { RequisitionTable } from "./RequisitionTable";
import { REQUISITION_REFRESH_MS, useRequisitionTabCounts, type RequisitionTab } from "./status-counts";

const PAGE_SIZE = 20;

const PREPARATION_TABS = ([
  { value: "PENDING", icon: Clock3 },
  { value: "ACKNOWLEDGED", icon: PackageOpen },
  { value: "PREPARED", icon: PackageCheck },
] as const).map((item) => ({ ...item, label: requisitionStatusLabel(item.value) }));
const WORKFLOW_TABS = [...PREPARATION_TABS, { value: "DELIVERY", icon: Truck, label: DELIVERIES_TEXT.deliverySummary }] as const;
const TAB_VALUES = [...WORKFLOW_TABS.map(({ value }) => value), "CANCELLED", "ALL"] as const;
const DELIVERY_FILTERS = {
  ALL: COMMON_TEXT.all,
  WAITING: REQUISITIONS_TEXT.deliveryTracking.awaitingDelivery,
  OUT_FOR_DELIVERY: REQUISITIONS_TEXT.deliveryTracking.delivering,
  DELIVERED: REQUISITIONS_TEXT.deliveryTracking.delivered,
} satisfies Record<OfficerDeliveryStatus, string>;

/** S-07 รายการใบเบิกวัสดุ (เจ้าหน้าที่): ตัวกรอง FR-14 + แท็บสถานะ */
export function OfficerRequisitionsScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const deliveryView = useSearchParams().get("tab") === "delivery";
  const [preparationTab, setPreparationTab] = useState<RequisitionTab>("PENDING");
  const tab = deliveryView ? "DELIVERY" : preparationTab;
  const [deliveryStatus, setDeliveryStatus] = useState<OfficerDeliveryStatus>("ALL");
  const [month, setMonth] = useState("");
  const [requester, setRequester] = useState("");
  const [location, setLocation] = useState("");
  const [deliveryLocation, setDeliveryLocation] = useState("");
  const [number, setNumber] = useState("");
  const [page, setPage] = useState(1);

  const text = useDebouncedValue({
    requester: requester.trim(),
    location: location.trim(),
    deliveryLocation: deliveryLocation.trim(),
    number: number.trim(),
  }, 300);

  const q = useQuery({
    queryKey: ["requisitions", "officer-list", tab, { month, ...text, deliveryStatus, page }],
    queryFn: () =>
      api.requisitions({
        status: tab === "ALL" || tab === "DELIVERY" ? undefined : tab,
        deliveryStatus: deliveryView ? deliveryStatus : undefined,
        month: month || undefined,
        requester: text.requester,
        location: deliveryView ? text.deliveryLocation : text.location,
        number: text.number,
        page,
        pageSize: PAGE_SIZE,
      }),
    placeholderData: (previous, query) => query?.queryKey[2] === tab ? previous : undefined,
    refetchInterval: REQUISITION_REFRESH_MS,
  });
  const counts = useRequisitionTabCounts(user?.id, tab !== "DELIVERY" && q.isSuccess && !q.isPlaceholderData ? tab : null);

  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PageHeader title={COMMON_TEXT.officerRequisitions} />
      <Tabs value={tab} onValueChange={(value) => {
        const selected = TAB_VALUES.find((item) => item === value);
        if (!selected || selected === tab) return;
        setPage(1);
        if (selected !== "DELIVERY") setPreparationTab(selected);
        if (selected === "DELIVERY" || deliveryView) {
          router.replace(selected === "DELIVERY" ? officerDeliveryPath() : OFFICER_REQUISITIONS_PATH, { scroll: false });
        }
      }} className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        <StatusTabsList workflow={WORKFLOW_TABS} cancelledLabel={requisitionStatusLabel("CANCELLED")} counts={counts} />
        {TAB_VALUES.map((value) => (
          <TabsContent key={value} value={value} className="min-h-0 min-w-0 flex-1 flex-col data-[state=active]:flex">
            {value === tab && (
              <CardSection className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-2.5 sm:p-3">
                <div className={deliveryView ? "grid shrink-0 gap-2 sm:grid-cols-2 xl:grid-cols-5" : "grid shrink-0 gap-2 sm:grid-cols-2 lg:grid-cols-4"}>
                  <DatePickerField label={REQUISITIONS_TEXT.requestedMonth} mode="month" value={month} onValueChange={reset(setMonth)} data-testid="filter-month" id="filter-month" />
                  <TextField label={REQUISITIONS_TEXT.requesterName} placeholder={REQUISITIONS_TEXT.searchRequesterName} value={requester} onChange={(e) => reset(setRequester)(e.target.value)} data-testid="filter-requester" id="filter-requester" />
                  <TextField
                    label={deliveryView ? DELIVERIES_TEXT.deliveryPlace : COMMON_TEXT.location}
                    placeholder={deliveryView ? DELIVERIES_TEXT.searchDeliveryPlace : REQUISITIONS_TEXT.searchLocation}
                    value={deliveryView ? deliveryLocation : location}
                    onChange={(e) => reset(deliveryView ? setDeliveryLocation : setLocation)(e.target.value)}
                    data-testid="filter-location"
                    id="filter-location"
                  />
                  <TextField label={COMMON_TEXT.requisitionNumber} placeholder={REQUISITIONS_TEXT.searchRequisitionNumber} value={number} onChange={(e) => reset(setNumber)(e.target.value)} data-testid="filter-number" id="filter-number" />
                  {deliveryView && (
                    <SelectField label={DELIVERIES_TEXT.deliveryStatus} value={deliveryStatus} onValueChange={(value) => {
                      const next = (Object.keys(DELIVERY_FILTERS) as OfficerDeliveryStatus[]).find((status) => status === value);
                      if (next) reset(setDeliveryStatus)(next);
                    }}>
                      {Object.entries(DELIVERY_FILTERS).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
                    </SelectField>
                  )}
                </div>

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
                        <RequisitionTable items={q.data.items} basePath={OFFICER_REQUISITIONS_PATH} showRequester officerView={deliveryView ? "delivery" : "preparation"} />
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
