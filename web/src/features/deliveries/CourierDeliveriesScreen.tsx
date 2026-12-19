"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, type DeliveryScope } from "@/api/endpoints";
import type { DeliveryDue, DeliveryJob } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Tabs } from "@/components/patterns/FilterTabs";
import { PageHeader } from "@/components/patterns/PageSections";
import { DeliveryJobCard } from "./DeliveryJobCard";

const REFRESH_MS = 30_000;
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
    <div className="grid gap-4 py-3">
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
    <div className="flex min-w-0 flex-1 flex-col">
      <PageHeader title={DELIVERIES_TEXT.queueTitle} />
      <Tabs
        label={DELIVERIES_TEXT.tabsLabel}
        value={tab}
        onChange={setTab}
        items={[
          { value: "queue", label: `${DELIVERIES_TEXT.tabQueue}${count(queue.data?.total)}`, testId: "tab-queue" },
          { value: "mine", label: `${DELIVERIES_TEXT.tabMine}${count(mine.data?.total)}`, testId: "tab-mine" },
        ]}
      >
        <JobList scope={tab} />
      </Tabs>
    </div>
  );
}

/** UC-10: ดูประวัติงานจัดส่ง */
export function CourierHistoryScreen() {
  const q = useDeliveries("history");
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <PageHeader title={DELIVERIES_TEXT.historyTitle} />
      {q.isLoading ? <LoadingState /> : q.isError || !q.data ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
        <EmptyState title={DELIVERIES_TEXT.emptyHistory} testId="deliveries-empty" />
      ) : (
        <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3" data-testid="delivery-history">
          {q.data.items.map((job) => <DeliveryJobCard key={job.id} job={job} />)}
        </ul>
      )}
    </div>
  );
}
