"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal } from "lucide-react";
import { COMMON_TEXT } from "@/constants/common";
import { REQUESTER_STATUS_TEXT as text } from "@/constants/requester-status";
import { PURCHASE_STATUS_LABEL, REQUISITION_STATUS_LABEL } from "@/constants/status-labels";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { requesterStatusPath } from "@/lib/nav";
import { MyRequisitionsScreen } from "@/features/requisitions/MyRequisitionsScreen";
import { MyPurchaseRequestsScreen } from "@/features/purchase/MyPurchaseRequestsScreen";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { RequesterNavigation } from "@/components/layout/RequesterNavigation";
import { SelectField } from "@/components/patterns/FormFields";
import { DatePickerField } from "@/components/patterns/DatePickerField";
import { Input } from "@/components/ui/shadcn/input";
import { Button } from "@/components/ui/shadcn/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/shadcn/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/shadcn/tabs";
import { EMPTY_HISTORY_FILTERS, hasHistoryFilters, type HistoryFilters } from "./requester-history";

const VIEW_TRIGGER = "min-h-10 min-w-0 flex-1 rounded-md border-0 px-1.5 py-1.5 text-center text-sm leading-tight text-balance whitespace-normal data-[state=active]:bg-primary-800 data-[state=active]:text-white";

function HistoryFilterFields({ filters, statuses, statusLabel, update }: {
  filters: HistoryFilters;
  statuses: Record<string, string>;
  statusLabel: string;
  update: (patch: Partial<HistoryFilters>) => void;
}) {
  return (
    <>
      <SelectField label={statusLabel} value={filters.status} onValueChange={(status) => update({ status })} className="text-sm" data-testid="history-status">
        <option value="">{COMMON_TEXT.all}</option>
        {Object.entries(statuses).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
      </SelectField>
      <DatePickerField label={text.month} mode="month" value={filters.month} onValueChange={(month) => update({ month })} />
      {hasHistoryFilters(filters) && <Button variant="ghost" size="sm" onClick={() => update(EMPTY_HISTORY_FILTERS)}>{text.clearFilters}</Button>}
    </>
  );
}

export function RequesterStatusScreen() {
  const router = useRouter();
  const tab = useSearchParams().get("tab") === "purchases" ? "purchases" : "requisitions";
  const [filters, setFilters] = useState({ requisitions: EMPTY_HISTORY_FILTERS, purchases: EMPTY_HISTORY_FILTERS });
  const active = filters[tab];
  const update = (patch: Partial<typeof active>) => setFilters((current) => ({ ...current, [tab]: { ...current[tab], ...patch } }));
  const statuses = tab === "requisitions" ? REQUISITION_STATUS_LABEL : PURCHASE_STATUS_LABEL;
  const statusLabel = tab === "requisitions" ? REQUISITIONS_TEXT.timelineLabel : PURCHASE_TEXT.timelineLabel;

  return (
    <>
      <PageHeader title={COMMON_TEXT.itemStatus} />
      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (value === "requisitions" || value === "purchases") {
            router.replace(requesterStatusPath(value), { scroll: false });
          }
        }}
        className="flex min-w-0 flex-1 flex-col gap-3 max-md:[&_.table-viewport]:min-h-0 max-md:[&_.table-viewport]:flex-none max-md:[&_.table-viewport]:overflow-visible md:grid md:min-h-0 md:grid-cols-[var(--requester-sidebar-width)_minmax(0,1fr)] md:gap-5"
      >
        <div className="flex min-w-0 flex-col gap-3 self-start max-md:w-full">
          <RequesterNavigation />
          <CardSection className="p-3 sm:p-4">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 md:grid-cols-1">
              <label className="relative">
                <span className="sr-only">{text.search}</span>
                <Search aria-hidden className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted" />
                <Input type="search" className="pl-9 text-sm" placeholder={tab === "requisitions" ? text.searchRequisition : text.searchPurchase} value={active.search} onChange={(event) => update({ search: event.target.value })} />
              </label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant={active.status || active.month ? "secondary" : "outline"} size="icon" className="md:hidden" aria-label={text.filters} title={text.filters}>
                    <SlidersHorizontal aria-hidden />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" aria-label={text.filters} className="grid w-60 gap-3 md:hidden">
                  <HistoryFilterFields filters={active} statuses={statuses} statusLabel={statusLabel} update={update} />
                </PopoverContent>
              </Popover>
            </div>
            <div className="mt-3 hidden gap-3 md:grid">
              <HistoryFilterFields filters={active} statuses={statuses} statusLabel={statusLabel} update={update} />
            </div>
          </CardSection>
        </div>
        <CardSection className="flex min-w-0 flex-1 flex-col gap-4 md:min-h-0">
          <TabsList aria-label={COMMON_TEXT.itemStatus} className="mx-0 flex w-full shrink-0 rounded-lg border border-line bg-primary-50 p-1">
            <TabsTrigger value="requisitions" className={VIEW_TRIGGER}>{COMMON_TEXT.myRequisitions}</TabsTrigger>
            <TabsTrigger value="purchases" className={VIEW_TRIGGER}>{COMMON_TEXT.myPurchaseRequests}</TabsTrigger>
          </TabsList>
          <TabsContent value="requisitions" className="flex-1 flex-col data-[state=active]:flex md:min-h-0">
            {tab === "requisitions" && <MyRequisitionsScreen filters={active} />}
          </TabsContent>
          <TabsContent value="purchases" className="flex-1 flex-col data-[state=active]:flex md:min-h-0">
            {tab === "purchases" && <MyPurchaseRequestsScreen filters={active} />}
          </TabsContent>
        </CardSection>
      </Tabs>
    </>
  );
}
