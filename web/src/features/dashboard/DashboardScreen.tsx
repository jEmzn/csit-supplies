"use client";

import { useQuery } from "@tanstack/react-query";
import { ClipboardList, PackageOpen, PackageSearch, ShoppingCart, type LucideIcon } from "lucide-react";
import { api } from "@/api/endpoints";
import type { DashboardSummary } from "@/api/types";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Pill } from "@/components/patterns/StatusBadge";
import { DASHBOARD_TEXT } from "@/constants/dashboard";
import { formatRelativeThai, formatThaiDateTime, THAI_MONTHS_SHORT, toBuddhistYear } from "@/lib/date";
import { cn } from "@/lib/cn";
import { BudgetCard } from "./BudgetCard";
import { LeadersCard } from "./LeadersCard";

const REFRESH_MS = 60_000;
const formatNumber = new Intl.NumberFormat("th-TH");

/** S-11 ภาพรวม (หัวหน้าภาควิชา, อ่านอย่างเดียว): งานที่ค้าง วัสดุใกล้หมด และแนวโน้มการจ่ายวัสดุ */
export function DashboardScreen() {
  const q = useQuery({ queryKey: ["dashboard"], queryFn: () => api.dashboard(), refetchInterval: REFRESH_MS });

  return (
    <>
      <PageHeader title={DASHBOARD_TEXT.title} />
      {q.isLoading ? (
        <LoadingState />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.data ? (
        <div className="grid gap-4" data-testid="dashboard">
          <p className="text-sm text-muted">{DASHBOARD_TEXT.updatedAt(formatThaiDateTime(q.data.generatedAt))}</p>
          <StatCards counts={q.data.counts} />
          <BudgetCard budget={q.data.budget} />
          <LeadersCard leaders={q.data.leaders} fiscalYear={q.data.budget.fiscalYear} />
          <div className="grid gap-4 lg:grid-cols-2">
            <LowStockCard items={q.data.lowStock} />
            <PendingCard items={q.data.pendingRequisitions} />
            <TrendCard rows={q.data.monthlyTrend} />
            <TopMaterialsCard items={q.data.topMaterialsThisMonth} />
          </div>
        </div>
      ) : null}
    </>
  );
}

function StatCards({ counts }: { counts: DashboardSummary["counts"] }) {
  const stats: Array<{ label: string; value: number; icon: LucideIcon; iconColor: string; testId: string; note?: string }> = [
    { label: DASHBOARD_TEXT.pendingRequisitions, value: counts.pendingRequisitions, icon: ClipboardList, iconColor: "bg-st-pending-bg text-st-pending-fg", testId: "stat-pending" },
    { label: DASHBOARD_TEXT.preparingRequisitions, value: counts.preparingRequisitions, icon: PackageOpen, iconColor: "bg-st-ack-bg text-st-ack-fg", testId: "stat-preparing" },
    { label: DASHBOARD_TEXT.openPurchaseRequests, value: counts.openPurchaseRequests, icon: ShoppingCart, iconColor: "bg-accent-100 text-primary-900", testId: "stat-purchases" },
    {
      label: DASHBOARD_TEXT.lowStockMaterials,
      value: counts.lowStockMaterials,
      icon: PackageSearch,
      iconColor: "bg-warning-50 text-warning-700",
      testId: "stat-low-stock",
      note: counts.outOfStockMaterials > 0 ? DASHBOARD_TEXT.outOfStock(counts.outOfStockMaterials) : undefined,
    },
  ];

  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map(({ label, value, icon: Icon, iconColor, testId, note }) => (
        <li key={testId}>
          <div className="flex h-full items-center gap-3 rounded-card border border-line bg-surface p-3 shadow-card sm:p-4" data-testid={testId}>
            <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-md", iconColor)}>
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm leading-snug font-medium text-muted">{label}</span>
              <span className="mt-1 block text-2xl leading-none font-semibold text-ink tabular-nums" data-testid={`${testId}-value`}>
                {formatNumber.format(value)}
              </span>
              {note && <span className="mt-1 block text-xs font-medium text-danger-700">{note}</span>}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function LowStockCard({ items }: { items: DashboardSummary["lowStock"] }) {
  return (
    <CardSection title={DASHBOARD_TEXT.lowStockTitle} className="min-w-0">
      <p className="-mt-2 mb-3 text-sm text-muted">{DASHBOARD_TEXT.lowStockRule}</p>
      {items.length === 0 ? (
        <EmptyState title={DASHBOARD_TEXT.noLowStock} testId="low-stock-empty" />
      ) : (
        <ul className="max-h-80 divide-y divide-line overflow-y-auto" data-testid="low-stock-list">
          {items.map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-2" data-testid="low-stock-row" data-code={m.code}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold wrap-break-word">{m.name}</p>
                <p className="text-sm text-muted">
                  {m.code} · {DASHBOARD_TEXT.reorderPoint} {formatNumber.format(m.reorderPoint)} {m.unit}
                </p>
              </div>
              <span className={cn("shrink-0 text-right font-semibold tabular-nums", m.balance <= 0 ? "text-danger-700" : "text-warning-700")}>
                {m.balance <= 0 ? <Pill tone="danger">{DASHBOARD_TEXT.outOfStockLabel}</Pill> : `${formatNumber.format(m.balance)} ${m.unit}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </CardSection>
  );
}

function PendingCard({ items }: { items: DashboardSummary["pendingRequisitions"] }) {
  return (
    <CardSection title={DASHBOARD_TEXT.pendingTitle} className="min-w-0">
      <p className="-mt-2 mb-3 text-sm text-muted">{DASHBOARD_TEXT.pendingHint}</p>
      {items.length === 0 ? (
        <EmptyState title={DASHBOARD_TEXT.noPending} testId="pending-empty" />
      ) : (
        <ul className="divide-y divide-line" data-testid="pending-list">
          {items.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2" data-testid="pending-row">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{r.number}</p>
                <p className="text-sm wrap-break-word text-muted">
                  {r.requesterName}{r.location ? ` · ${r.location}` : ""} · {DASHBOARD_TEXT.itemCount(r.itemCount)}
                </p>
              </div>
              <time dateTime={r.requestedAt} title={formatThaiDateTime(r.requestedAt)} className="shrink-0 text-sm text-muted">
                {formatRelativeThai(r.requestedAt)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </CardSection>
  );
}

function TrendCard({ rows }: { rows: DashboardSummary["monthlyTrend"] }) {
  const max = Math.max(1, ...rows.map((r) => r.issuedQuantity));
  return (
    <CardSection title={DASHBOARD_TEXT.trendTitle} className="min-w-0">
      <p className="-mt-2 mb-3 text-sm text-muted">{DASHBOARD_TEXT.trendHint}</p>
      <ul className="grid gap-2" data-testid="trend-list">
        {rows.map((r) => {
          const month = `${THAI_MONTHS_SHORT[r.month - 1]} ${String(toBuddhistYear(r.year)).slice(-2)}`;
          return (
            <li
              key={`${r.year}-${r.month}`}
              className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 text-sm"
              aria-label={DASHBOARD_TEXT.trendRowLabel(month, r.requisitionCount, r.issuedQuantity)}
              data-testid="trend-row"
            >
              <span className="text-muted" aria-hidden>{month}</span>
              <span className="h-3 overflow-hidden rounded-full bg-primary-50" aria-hidden>
                <span className="block h-full rounded-full bg-primary-600" style={{ width: `${(r.issuedQuantity / max) * 100}%` }} />
              </span>
              <span className="text-right tabular-nums" aria-hidden>{DASHBOARD_TEXT.trendRow(r.requisitionCount, r.issuedQuantity)}</span>
            </li>
          );
        })}
      </ul>
    </CardSection>
  );
}

function TopMaterialsCard({ items }: { items: DashboardSummary["topMaterialsThisMonth"] }) {
  return (
    <CardSection title={DASHBOARD_TEXT.topTitle} className="min-w-0">
      {items.length === 0 ? (
        <EmptyState title={DASHBOARD_TEXT.noTop} testId="top-empty" />
      ) : (
        <ol className="divide-y divide-line" data-testid="top-list">
          {items.map((m, index) => (
            <li key={m.materialId} className="flex items-center gap-3 py-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary-800">{index + 1}</span>
              <span className="min-w-0 flex-1 wrap-break-word">{m.name}</span>
              <span className="shrink-0 font-semibold tabular-nums">{formatNumber.format(m.issuedQuantity)} {m.unit}</span>
            </li>
          ))}
        </ol>
      )}
    </CardSection>
  );
}
