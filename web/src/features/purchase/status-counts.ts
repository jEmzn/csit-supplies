import { useQueries } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import type { PurchaseRequestStatus } from "@/api/types";
import { unviewedStatusCount, useViewedStatusCounts } from "@/lib/viewed-status-counts";

export type PurchaseRequestTab = PurchaseRequestStatus | "ALL";

const COUNT_REFRESH_MS = 30_000;
const statuses = ["PENDING", "IN_PROGRESS", "DONE", "CANCELLED"] as const satisfies readonly PurchaseRequestStatus[];

export function usePurchaseRequestTabCounts(userId: number | undefined, viewedTab: PurchaseRequestTab | null, { poll = false } = {}) {
  const [pending, inProgress, done, cancelled] = useQueries({
    queries: statuses.map((status) => ({
      queryKey: ["purchase-requests", "status-count", status],
      queryFn: async () => (await api.purchaseRequests({ status, pageSize: 1 })).total,
      enabled: userId !== undefined,
      staleTime: COUNT_REFRESH_MS,
      refetchInterval: poll ? COUNT_REFRESH_MS : false,
    })),
  });
  const key = userId === undefined ? null : `csit:purchase-requests:viewed-counts:${userId}`;
  const stored = useViewedStatusCounts(key, { DONE: viewedTab === "DONE" || viewedTab === "ALL" ? done.data : undefined });
  const unreadDone = unviewedStatusCount(done.data, stored.DONE);
  return {
    PENDING: pending.data,
    IN_PROGRESS: inProgress.data || undefined,
    DONE: unreadDone,
    CANCELLED: cancelled.data || undefined,
    ALL: pending.data !== undefined && inProgress.data !== undefined && done.data !== undefined
      ? (pending.data + inProgress.data + (unreadDone ?? 0) || undefined)
      : undefined,
  };
}
