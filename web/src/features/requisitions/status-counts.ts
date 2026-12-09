import { queryOptions, useQueries } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import type { RequisitionStatus } from "@/api/types";
import { unviewedStatusCount, useViewedStatusCounts } from "@/lib/viewed-status-counts";

export type RequisitionTab = RequisitionStatus | "ALL";
export const REQUISITION_REFRESH_MS = 30_000;

function requisitionCountOptions(status: RequisitionStatus) {
  return queryOptions({
    queryKey: status === "PENDING" ? ["requisitions", "pending-count"] : ["requisitions", "status-count", status],
    queryFn: () => api.requisitions({ status, pageSize: 1 }),
    select: (response) => response.total,
    staleTime: REQUISITION_REFRESH_MS,
  });
}

export function useRequisitionTabCounts(userId: number | undefined, viewedTab: RequisitionTab | null, { poll = true } = {}): Partial<Record<RequisitionTab, number>> {
  const [pending, acknowledged, prepared, cancelled] = useQueries({
    queries: (["PENDING", "ACKNOWLEDGED", "PREPARED", "CANCELLED"] as const).map((status) => ({
      ...requisitionCountOptions(status),
      enabled: userId !== undefined,
      refetchInterval: poll ? REQUISITION_REFRESH_MS : false,
    })),
  });
  const key = userId === undefined ? null : `csit:requisitions:viewed-counts:${userId}`;
  const stored = useViewedStatusCounts(key, {
    PREPARED: viewedTab === "PREPARED" || viewedTab === "ALL" ? prepared.data : undefined,
    CANCELLED: viewedTab === "CANCELLED" || viewedTab === "ALL" ? cancelled.data : undefined,
  });
  const unreadPrepared = unviewedStatusCount(prepared.data, stored.PREPARED);
  const unreadCancelled = unviewedStatusCount(cancelled.data, stored.CANCELLED);
  const allTotal = pending.data !== undefined && acknowledged.data !== undefined
    && prepared.data !== undefined && cancelled.data !== undefined
    ? pending.data + acknowledged.data + (unreadPrepared ?? 0) + (unreadCancelled ?? 0)
    : undefined;

  return {
    PENDING: pending.data,
    ACKNOWLEDGED: acknowledged.data,
    PREPARED: unreadPrepared,
    CANCELLED: unreadCancelled,
    ALL: allTotal || undefined,
  };
}
