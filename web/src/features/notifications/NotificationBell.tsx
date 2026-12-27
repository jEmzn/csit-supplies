"use client";

import { LAYOUT_TEXT } from "@/constants/layout";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import type { Notification } from "@/api/types";
import { formatRelativeThai } from "@/lib/date";
import { notificationTypeLabel } from "@/lib/labels";
import { notificationHref } from "@/lib/nav";
import { cn } from "@/lib/cn";
import { useToast } from "@/providers/ToastProvider";

export const NOTIFICATION_POLL_MS = 30_000;
export const NOTIFICATIONS_KEY = ["notifications"] as const;

function notificationReference(item: Notification): string {
  return item.refType === "PURCHASE_REQUEST"
    ? PURCHASE_TEXT.requestCode(item.refId)
    : item.message.match(/\bREQ-\d{6}-\d+\b/)?.[0] ?? `#${item.refId}`;
}

function notificationKeywords(item: Notification): string {
  // points and rewards: the message itself is the news (how many points, which reward)
  if (item.type === "PICKUP_POINTS" || item.refType === "REDEMPTION") return item.message;
  const code = notificationReference(item);
  const newRequestBy = item.message.match(/^(?:ใบเบิกวัสดุใหม่ REQ-\d{6}-\d+ |คำขอจัดซื้อเพิ่มใหม่)จาก\s+([^:]+):/)?.[1];
  const cancelledBy = item.message.match(/^(.+?) ยกเลิกใบเบิกวัสดุ REQ-/)?.[1];
  const purchaseCode = item.type === "REQUISITION_AUTO_CREATED" ? item.message.match(/\bPR-\d+\b/)?.[0] : undefined;
  const keyword = (newRequestBy ?? cancelledBy ?? purchaseCode)?.trim();
  return keyword ? `${code} · ${keyword}` : code;
}

/** C-01: bell with unread badge, polling every 30s and on every route change. */
export function NotificationBell() {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const seenIds = useRef<Set<number> | null>(null);

  const { data, refetch } = useQuery({
    queryKey: NOTIFICATIONS_KEY,
    queryFn: api.notifications,
    refetchInterval: NOTIFICATION_POLL_MS,
    refetchIntervalInBackground: false,
    staleTime: 0,
  });
  const { mutateAsync: markRead } = useMutation({
    mutationFn: (id: number) => api.markNotificationRead(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  });

  const onSelect = useCallback(async (n: Notification) => {
    setOpen(false);
    if (!n.isRead) {
      try {
        await markRead(n.id);
      } catch {
        /* navigating matters more than the read flag */
      }
    }
    router.push(notificationHref(n));
  }, [markRead, router]);

  // refetch on every page change
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    void refetch();
  }, [pathname, refetch]);

  // when a brand-new notification arrives, refresh the data it might affect
  useEffect(() => {
    if (!data) return;
    const previousIds = seenIds.current;
    seenIds.current = new Set(data.items.map((n) => n.id));
    if (!previousIds) return;
    const arrived = data.items.filter((n) => !previousIds.has(n.id));
    if (arrived.length === 0) return;
    for (const key of ["requisitions", "purchase-requests", "materials", "stock-receipts", "points", "rewards", "redemptions"]) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
    const newRequests = arrived.filter((n) => !n.isRead && (n.type === "NEW_REQUISITION" || n.type === "NEW_PURCHASE_REQUEST"));
    for (const item of newRequests.slice(0, 2).reverse()) {
      toast.incoming(`${notificationTypeLabel(item.type)} ${notificationReference(item)}`, () => void onSelect(item));
    }
  }, [data, onSelect, queryClient, toast]);

  // close on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const unread = data?.unreadCount ?? 0;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={unread > 0 ? LAYOUT_TEXT.unreadNotifications(unread) : LAYOUT_TEXT.notifications}
        data-testid="notification-bell"
        className="relative flex h-11 w-11 items-center justify-center rounded-md text-brand-bar-foreground hover:bg-brand-bar-foreground/10"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {unread > 0 && (
          <span
            data-testid="notification-badge"
            className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-bar-badge px-1 text-xs font-bold text-primary-900"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          data-testid="notification-panel"
          className="fixed inset-x-2 top-(--app-header-height) z-50 max-h-[70vh] overflow-y-auto rounded-lg border border-line bg-surface text-ink shadow-pop sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96"
        >
          <div className="border-b border-line px-4 py-3 font-bold text-primary-800">{LAYOUT_TEXT.notifications}</div>
          {!data || data.items.length === 0 ? (
            <p className="px-4 py-8 text-center text-muted" data-testid="notification-empty">
              {LAYOUT_TEXT.noNotifications}
            </p>
          ) : (
            <ul>
              {data.items.map((n) => (
                <li key={n.id} className="border-b border-line last:border-b-0">
                  <button
                    type="button"
                    onClick={() => onSelect(n)}
                    data-testid="notification-item"
                    data-read={n.isRead ? "true" : "false"}
                    className={cn("flex w-full gap-3 px-4 py-3 text-left hover:bg-primary-50", !n.isRead && "bg-accent-100/50")}
                  >
                    <span
                      aria-hidden
                      className={cn("mt-2 h-2.5 w-2.5 shrink-0 rounded-full", n.isRead ? "bg-transparent" : "bg-accent-600")}
                    />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-primary", n.isRead ? "font-medium" : "font-bold")}>{notificationTypeLabel(n.type)}</span>
                      <span className={cn("block text-sm", n.type !== "PICKUP_POINTS" && n.refType !== "REDEMPTION" && "truncate")}>{notificationKeywords(n)}</span>
                      <span className="block text-xs text-muted">{formatRelativeThai(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
