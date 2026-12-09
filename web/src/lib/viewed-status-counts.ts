import { useEffect, useSyncExternalStore } from "react";

const VIEWED_EVENT = "csit:viewed-status-counts-changed";
const volatileCounts = new Map<string, string>();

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

function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener(VIEWED_EVENT, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(VIEWED_EVENT, refresh);
  };
}

function parseCounts(snapshot: string): Record<string, unknown> {
  try {
    const saved: unknown = JSON.parse(snapshot);
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

export function useViewedStatusCounts(key: string | null, viewedCounts: Record<string, number | undefined>) {
  const snapshot = useSyncExternalStore(subscribe, () => readSavedCounts(key), () => "");
  const viewed = JSON.stringify(viewedCounts);

  useEffect(() => {
    if (!key || viewed === "{}") return;
    const current = parseCounts(readSavedCounts(key));
    const next = JSON.stringify({ ...current, ...parseCounts(viewed) });
    if (next === JSON.stringify(current)) return;
    try {
      window.localStorage.setItem(key, next);
      volatileCounts.delete(key);
    } catch {
      volatileCounts.set(key, next);
    }
    window.dispatchEvent(new Event(VIEWED_EVENT));
  }, [key, viewed]);

  return parseCounts(snapshot);
}

export function unviewedStatusCount(total: number | undefined, viewed: unknown) {
  if (total === undefined) return undefined;
  const baseline = typeof viewed === "number" && Number.isSafeInteger(viewed) && viewed >= 0 && viewed <= total ? viewed : 0;
  return total - baseline || undefined;
}
