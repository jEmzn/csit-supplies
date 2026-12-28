"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ClipboardList, Search, ShoppingCart, SlidersHorizontal } from "lucide-react";
import { COMMON_TEXT } from "@/constants/common";
import { REQUESTER_STATUS_TEXT as text } from "@/constants/requester-status";
import { PURCHASE_STATUS_LABEL, REQUISITION_STATUS_LABEL } from "@/constants/status-labels";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { requesterStatusPath } from "@/lib/nav";
import { MyRequisitionsScreen } from "@/features/requisitions/MyRequisitionsScreen";
import { MyPurchaseRequestsScreen } from "@/features/purchase/MyPurchaseRequestsScreen";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { SelectField } from "@/components/patterns/FormFields";
import { DatePickerField } from "@/components/patterns/DatePickerField";
import { Input } from "@/components/ui/shadcn/input";
import { Button } from "@/components/ui/shadcn/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/shadcn/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/shadcn/tabs";
import { EMPTY_HISTORY_FILTERS, hasHistoryFilters, type HistoryFilters } from "./requester-history";
import styles from "./RequesterStatusScreen.module.css";

const VIEWS = [
  { value: "requisitions", label: COMMON_TEXT.myRequisitions, Icon: ClipboardList, Screen: MyRequisitionsScreen },
  { value: "purchases", label: COMMON_TEXT.myPurchaseRequests, Icon: ShoppingCart, Screen: MyPurchaseRequestsScreen },
] as const;
const VIEW_TRIGGER = [
  "min-w-0 flex-1 px-2 text-sm leading-snug whitespace-normal focus-visible:outline-offset-[-3px] data-[state=active]:border-primary",
  "md:flex md:flex-none md:items-center md:gap-2 md:rounded-md md:border-0 md:px-3 md:text-left",
  "md:data-[state=active]:bg-primary-action md:data-[state=active]:text-primary-action-foreground",
].join(" ");
const DESKTOP_QUERY = "(min-width: 48rem)";

function subscribeToDesktop(change: () => void) {
  const query = window.matchMedia?.(DESKTOP_QUERY);
  query?.addEventListener("change", change);
  return () => query?.removeEventListener("change", change);
}

function HistoryFilterFields({ filters, statuses, statusLabel, update }: {
  filters: HistoryFilters;
  statuses: Record<string, string>;
  statusLabel: string;
  update: (patch: Partial<HistoryFilters>) => void;
}) {
  return (
    <>
      <SelectField label={statusLabel} hideLabel value={filters.status} onValueChange={(status) => update({ status })} className="text-sm" data-testid="history-status">
        <option value="">{COMMON_TEXT.all}</option>
        {Object.entries(statuses).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
      </SelectField>
      <DatePickerField label={text.month} hideLabel mode="month" value={filters.month} onValueChange={(month) => update({ month })} />
      {hasHistoryFilters(filters) && <Button variant="ghost" onClick={() => update(EMPTY_HISTORY_FILTERS)}>{text.clearFilters}</Button>}
    </>
  );
}

export function RequesterStatusScreen() {
  const router = useRouter();
  const tab = useSearchParams().get("tab") === "purchases" ? "purchases" : "requisitions";
  const isDesktop = useSyncExternalStore(subscribeToDesktop, () => window.matchMedia?.(DESKTOP_QUERY).matches ?? false, () => false);
  const [filters, setFilters] = useState({ requisitions: EMPTY_HISTORY_FILTERS, purchases: EMPTY_HISTORY_FILTERS });
  const active = filters[tab];
  const update = (patch: Partial<typeof active>) => setFilters((current) => ({ ...current, [tab]: { ...current[tab], ...patch } }));
  const statuses = tab === "requisitions" ? REQUISITION_STATUS_LABEL : PURCHASE_STATUS_LABEL;
  const statusLabel = tab === "requisitions" ? REQUISITIONS_TEXT.timelineLabel : PURCHASE_TEXT.timelineLabel;
  const filterFields = <HistoryFilterFields filters={active} statuses={statuses} statusLabel={statusLabel} update={update} />;

  return (
    <>
      <PageHeader title={COMMON_TEXT.itemStatus} />
      <Tabs
        value={tab}
        orientation={isDesktop ? "vertical" : "horizontal"}
        onValueChange={(value) => {
          if (value === "requisitions" || value === "purchases") {
            router.replace(requesterStatusPath(value), { scroll: false });
          }
        }}
        className="flex min-w-0 flex-1 flex-col md:grid md:min-h-0 md:grid-cols-[var(--requester-sidebar-width)_minmax(0,1fr)]"
      >
        <TabsList aria-label={COMMON_TEXT.itemStatus} className="mx-0 w-full shrink-0 border-line bg-surface p-0 max-md:sticky max-md:top-0 max-md:z-10 max-md:gap-0 md:flex-col md:border-r md:border-b-0 md:p-3">
          {VIEWS.map(({ value, label, Icon }) => (
            <TabsTrigger key={value} value={value} className={VIEW_TRIGGER}>
              <Icon aria-hidden className="hidden size-4 shrink-0 md:block" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {VIEWS.map(({ value, Screen }) => (
          <TabsContent key={value} value={value} className={styles.panel}>
            {tab === value && (
              <>
                <CardSection className="flex min-w-0 shrink-0 flex-row flex-wrap items-end gap-2 rounded-md p-3 sm:p-4 md:gap-3">
                  <label className="relative min-w-0 flex-1 md:min-w-52">
                    <span className="sr-only">{text.search}</span>
                    <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                    <Input type="search" className="pl-9" placeholder={tab === "requisitions" ? text.searchRequisition : text.searchPurchase} value={active.search} onChange={(event) => update({ search: event.target.value })} />
                  </label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant={active.status || active.month ? "secondary" : "outline"} size="icon" className="md:hidden" aria-label={text.filters} title={text.filters}>
                        <SlidersHorizontal aria-hidden />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="end" aria-label={text.filters} className="grid w-60 gap-3 md:hidden">
                      {filterFields}
                    </PopoverContent>
                  </Popover>
                  <div className="hidden flex-wrap items-end gap-3 md:flex md:[&_[data-slot=field]]:min-w-36">
                    {filterFields}
                  </div>
                </CardSection>
                <CardSection className="flex min-w-0 flex-col gap-0 overflow-hidden rounded-md p-0 sm:p-0 md:min-h-0 [&>nav]:mb-4 [&>nav]:px-3">
                  <Screen filters={active} />
                </CardSection>
              </>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}
