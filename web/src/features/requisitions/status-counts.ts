import { queryOptions, useQueries } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { api } from "@/api/endpoints";
import type { RequisitionStatus } from "@/api/types";

export type RequisitionTab = RequisitionStatus | "ALL";
type TerminalStatus = "PREPARED" | "CANCELLED";
type ViewedCounts = Partial<Record<TerminalStatus, number>>;

export const REQUISITION_REFRESH_MS = 30_000;
const VIEWED_EVENT = "csit:requisitions:viewed-counts-changed";
const volatileCounts = new Map<string, string>();

export function requisitionCountOptions(status: RequisitionStatus) {
  return queryOptions({
    queryKey: status === "PENDING" ? ["requisitions", "pending-count"] : ["requisitions", "status-count", status],
    queryFn: () => api.requisitions({ status, pageSize: 1 }),
    select: (response) => response.total,
    refetchInterval: REQUISITION_REFRESH_MS,
  });
}

function readSavedCounts(key: string | null): string {
  if (!key || typeof window === "undefined") return "";
  const inMemory = volatileCounts.get(key);
  if (inMemory !== undefined) return inMemory;
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function subscribeToViewedCounts(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener(VIEWED_EVENT, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(VIEWED_EVENT, refresh);
  };
}

function parseViewedCounts(snapshot: string): ViewedCounts {
  try {
    const saved = JSON.parse(snapshot || "null");
    return {
      PREPARED: Number.isSafeInteger(saved?.PREPARED) && saved.PREPARED >= 0 ? saved.PREPARED : undefined,
      CANCELLED: Number.isSafeInteger(saved?.CANCELLED) && saved.CANCELLED >= 0 ? saved.CANCELLED : undefined,
    };
  } catch {
    return {};
  }
}

function unread(total: number | undefined, viewed: number | undefined) {
  if (total === undefined) return undefined;
  // Terminal totals grow as requisitions enter the status. A smaller total means the dataset was reset.
  const baseline = viewed !== undefined && viewed <= total ? viewed : 0;
  return total > baseline ? total - baseline : undefined;
}

export function useRequisitionTabCounts(userId: number | undefined, viewedTab: RequisitionTab | null): Partial<Record<RequisitionTab, number>> {
  const [pending, acknowledged, prepared, cancelled] = useQueries({
    queries: (["PENDING", "ACKNOWLEDGED", "PREPARED", "CANCELLED"] as const).map((status) => ({
      ...requisitionCountOptions(status),
      enabled: userId !== undefined,
    })),
  });
  const key = userId === undefined ? null : `csit:requisitions:viewed-counts:${userId}`;
  const snapshot = useSyncExternalStore(subscribeToViewedCounts, () => readSavedCounts(key), () => "");
  const stored = parseViewedCounts(snapshot);
  const viewingPrepared = viewedTab === "PREPARED" || viewedTab === "ALL";
  const viewingCancelled = viewedTab === "CANCELLED" || viewedTab === "ALL";
  const viewedPrepared = viewingPrepared ? prepared.data : undefined;
  const viewedCancelled = viewingCancelled ? cancelled.data : undefined;

  useEffect(() => {
    if (!key || (viewedPrepared === undefined && viewedCancelled === undefined)) return;
    const current = parseViewedCounts(readSavedCounts(key));
    const next = {
      PREPARED: viewedPrepared ?? current.PREPARED,
      CANCELLED: viewedCancelled ?? current.CANCELLED,
    };
    if (next.PREPARED === current.PREPARED && next.CANCELLED === current.CANCELLED) return;
    const counts = JSON.stringify(next);
    try {
      window.localStorage.setItem(key, counts);
      volatileCounts.delete(key);
    } catch {
      volatileCounts.set(key, counts);
    }
    window.dispatchEvent(new Event(VIEWED_EVENT));
  }, [key, viewedPrepared, viewedCancelled]);

  const unreadPrepared = viewingPrepared ? undefined : unread(prepared.data, stored.PREPARED);
  const unreadCancelled = viewingCancelled ? undefined : unread(cancelled.data, stored.CANCELLED);
  const allTotal = pending.data !== undefined && acknowledged.data !== undefined
    && (viewingPrepared || prepared.data !== undefined) && (viewingCancelled || cancelled.data !== undefined)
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
