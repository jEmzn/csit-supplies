"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, type DeliveryScope } from "@/api/endpoints";
import type { DeliveryDue, DeliveryJob } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/shadcn/tabs";
import { MyReceivedReviews } from "@/features/courier-reviews/CourierReviews";
import { CourierAvailabilityCard } from "./CourierAvailability";
import { DeliveryJobCard } from "./DeliveryJobCard";

const REFRESH_MS = 30_000;
// same card and tab style as the requester status screen
const VIEW_CARD = "flex min-w-0 shrink-0 grow flex-col gap-4";
const VIEW_TRIGGER = "min-h-10 min-w-0 flex-1 rounded-md border-0 px-1.5 py-1.5 text-center text-sm leading-tight text-balance whitespace-normal data-[state=active]:bg-primary-action data-[state=active]:text-primary-action-foreground";
const DUE_GROUPS: { due: DeliveryDue; title: string }[] = [
  { due: "OVERDUE", title: DELIVERIES_TEXT.dueOverdue },
  { due: "TODAY", title: DELIVERIES_TEXT.dueToday },
  { due: "UPCOMING", title: DELIVERIES_TEXT.dueUpcoming },
];

/** Jobs grouped "เลยกำหนด / ถึงกำหนดวันนี้ / ล่วงหน้า" (the API already sorts by date + slot). */
export function groupByDue(jobs: DeliveryJob[]) {
  return DUE_GROUPS.map((group) => ({ ...group, jobs: jobs.filter((job) => job.due === group.due) })).filter((group) => group.jobs.length > 0);
}

export function useDeliveries(scope: DeliveryScope) {
  return useQuery({
    queryKey: ["deliveries", scope],
    queryFn: () => api.deliveries(scope),
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  });
}

function JobList({ scope }: { scope: Exclude<DeliveryScope, "history"> }) {
  const q = useDeliveries(scope);
  if (q.isLoading) return <LoadingState />;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.data.items.length === 0) {
    return scope === "queue"
      ? <EmptyState title={DELIVERIES_TEXT.emptyQueue} description={DELIVERIES_TEXT.emptyQueueDetails} testId="deliveries-empty" />
      : <EmptyState title={DELIVERIES_TEXT.emptyMine} description={DELIVERIES_TEXT.emptyMineDetails} testId="deliveries-empty" />;
  }
  return (
    <div className="grid gap-4">
      {groupByDue(q.data.items).map((group) => (
        <section key={group.due} aria-label={group.title} data-testid={`due-${group.due}`}>
          <h2 className="mb-2 text-sm font-semibold text-primary">{group.title} ({group.jobs.length})</h2>
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {group.jobs.map((job) => <DeliveryJobCard key={job.id} job={job} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** UC-10: คิวงานจัดส่ง + งานของฉัน (ผู้จัดส่งวัสดุ) */
export function CourierDeliveriesScreen() {
  const [tab, setTab] = useState<"queue" | "mine">("queue");
  const queue = useDeliveries("queue");
  const mine = useDeliveries("mine");
  const count = (n?: number) => (n ? ` (${n})` : "");
  return (
    <>
      <PageHeader title={DELIVERIES_TEXT.queueTitle} />
      <CourierAvailabilityCard />
      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (value === "queue" || value === "mine") setTab(value);
        }}
        className="flex min-w-0 flex-1 flex-col"
      >
        <CardSection className={VIEW_CARD}>
          <TabsList aria-label={DELIVERIES_TEXT.tabsLabel} className="mx-0 flex w-full shrink-0 rounded-lg border border-line bg-primary-50 p-1">
            <TabsTrigger value="queue" className={VIEW_TRIGGER} data-testid="tab-queue">{`${DELIVERIES_TEXT.tabQueue}${count(queue.data?.total)}`}</TabsTrigger>
            <TabsTrigger value="mine" className={VIEW_TRIGGER} data-testid="tab-mine">{`${DELIVERIES_TEXT.tabMine}${count(mine.data?.total)}`}</TabsTrigger>
          </TabsList>
          <TabsContent value="queue">{tab === "queue" && <JobList scope="queue" />}</TabsContent>
          <TabsContent value="mine">{tab === "mine" && <JobList scope="mine" />}</TabsContent>
        </CardSection>
      </Tabs>
    </>
  );
}

/** UC-10: ดูประวัติงานจัดส่ง */
export function CourierHistoryScreen() {
  const q = useDeliveries("history");
  return (
    <>
      <PageHeader title={DELIVERIES_TEXT.historyTitle} />
      <CardSection className={VIEW_CARD}>
        <MyReceivedReviews />
        {q.isLoading ? <LoadingState /> : q.isError || !q.data ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
          <EmptyState title={DELIVERIES_TEXT.emptyHistory} testId="deliveries-empty" />
        ) : (
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3" data-testid="delivery-history">
            {q.data.items.map((job) => <DeliveryJobCard key={job.id} job={job} />)}
          </ul>
        )}
      </CardSection>
    </>
  );
}
