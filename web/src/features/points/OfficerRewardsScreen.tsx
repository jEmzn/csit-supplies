"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { api } from "@/api/endpoints";
import type { Redemption, Reward } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { formatPoints, POINTS_TEXT } from "@/constants/points";
import { formatThaiDateTime } from "@/lib/date";
import { cn } from "@/lib/cn";
import { useToast } from "@/providers/ToastProvider";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Tabs } from "@/components/patterns/FilterTabs";
import { Pagination } from "@/components/patterns/ListPagination";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { Pill, StatusBadge } from "@/components/patterns/StatusBadge";
import { TableViewport } from "@/components/patterns/TableViewport";
import { Button } from "@/components/ui/shadcn/button";
import { RewardFormDialog } from "./RewardFormDialog";
import { rewardState, usePendingRedemptionCount, usePointsMutation } from "./points-queries";

type TabValue = "pending" | "all" | "manage";
type Action = { kind: "hand-over" | "cancel"; redemption: Redemption };

function RedemptionList({ pendingOnly }: { pendingOnly: boolean }) {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<Action | null>(null);
  const q = useQuery({
    queryKey: ["redemptions", pendingOnly ? "pending" : "all", page],
    queryFn: () => api.redemptions(pendingOnly ? "PENDING" : undefined, page),
    placeholderData: (previous) => previous,
    refetchInterval: 30_000,
  });
  const run = usePointsMutation(
    ({ kind, redemption }: Action) => kind === "hand-over" ? api.handOverRedemption(redemption.id) : api.cancelRedemption(redemption.id),
    {
      onSuccess: (r) => {
        toast.success(r.status === "HANDED_OVER" ? POINTS_TEXT.handedOver : POINTS_TEXT.cancelled(r.pointsSpent));
        // the last row of the last page is gone: do not stay on an empty page
        if (pendingOnly && page > 1 && q.data?.items.length === 1) setPage(page - 1);
      },
      onSettled: () => setAction(null),
    },
  );

  if (!q.data) return q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : <LoadingState />;
  if (q.data.total === 0) return <EmptyState title={pendingOnly ? POINTS_TEXT.noPending : POINTS_TEXT.noRedemptions} testId="redemptions-empty" />;
  const chosen = action?.redemption;
  return (
    <>
      <TableViewport label={pendingOnly ? POINTS_TEXT.pendingTab : POINTS_TEXT.allRedemptionsTab}>
        <table className="rtable" data-testid="redemptions-table">
          <thead>
            <tr>
              <th>{COMMON_TEXT.requester}</th>
              <th>{POINTS_TEXT.reward}</th>
              <th className="num">{POINTS_TEXT.pointsUsed}</th>
              <th>{POINTS_TEXT.redeemedOn}</th>
              <th>{pendingOnly ? POINTS_TEXT.actions : COMMON_TEXT.status}</th>
            </tr>
          </thead>
          <tbody>
            {q.data.items.map((r) => (
              <tr key={r.id} data-testid="redemption-row">
                <td data-label={COMMON_TEXT.requester}>{r.requester.name}</td>
                <td data-label={POINTS_TEXT.reward}><span className="font-semibold wrap-break-word">{r.rewardName}</span></td>
                <td className="num" data-label={POINTS_TEXT.pointsUsed}>{formatPoints(r.pointsSpent)}</td>
                <td data-label={POINTS_TEXT.redeemedOn}>{formatThaiDateTime(r.createdAt)}</td>
                {pendingOnly ? (
                  <td data-label={POINTS_TEXT.actions}>
                    <div className="flex flex-wrap justify-end gap-2 md:justify-start">
                      <Button variant="accent" size="sm" aria-label={POINTS_TEXT.handOverLabel(r.rewardName, r.requester.name)} onClick={() => setAction({ kind: "hand-over", redemption: r })} data-testid="redemption-hand-over">{POINTS_TEXT.handOver}</Button>
                      <Button variant="outline" size="sm" aria-label={POINTS_TEXT.cancelLabel(r.rewardName, r.requester.name)} onClick={() => setAction({ kind: "cancel", redemption: r })} data-testid="redemption-cancel">{POINTS_TEXT.cancel}</Button>
                    </div>
                  </td>
                ) : (
                  <td data-label={COMMON_TEXT.status}>
                    <StatusBadge kind="redemption" status={r.status} className="justify-self-end" />
                    {(r.handedOverAt ?? r.cancelledAt) && (
                      <span className="mt-1 block text-sm text-muted">
                        {formatThaiDateTime(r.handedOverAt ?? r.cancelledAt)}{COMMON_TEXT.detailSuffix((r.handedOverBy ?? r.cancelledBy)?.name)}
                      </span>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </TableViewport>
      <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
      <ConfirmModal
        open={action !== null}
        title={action?.kind === "cancel" ? POINTS_TEXT.cancelTitle : POINTS_TEXT.handOverTitle}
        message={chosen && (action.kind === "cancel"
          ? POINTS_TEXT.officerCancelBody(chosen.rewardName, chosen.requester.name, chosen.pointsSpent)
          : POINTS_TEXT.handOverBody(chosen.rewardName, chosen.requester.name))}
        confirmLabel={action?.kind === "cancel" ? POINTS_TEXT.cancel : POINTS_TEXT.handOver}
        tone={action?.kind === "cancel" ? "danger" : "primary"}
        loading={run.isPending}
        onConfirm={() => { if (action) run.mutate(action); }}
        onCancel={() => setAction(null)}
      />
    </>
  );
}

function ManageRewards({ onEdit }: { onEdit: (id: number) => void }) {
  const toast = useToast();
  const q = useQuery({ queryKey: ["rewards"], queryFn: api.rewards });
  const toggle = usePointsMutation((reward: Reward) => {
    const previous = rewardState(reward);
    return api.updateReward(reward.id, { ...previous, isActive: !reward.isActive, previous });
  }, {
    onSuccess: () => toast.success(POINTS_TEXT.saved),
  });

  if (!q.data) return q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : <LoadingState />;
  if (q.data.length === 0) return <EmptyState title={POINTS_TEXT.noRewardsYet} description={POINTS_TEXT.noRewardsYetDetails} testId="rewards-empty" />;
  return (
    <TableViewport label={POINTS_TEXT.manageTab}>
      <table className="rtable" data-testid="rewards-table">
        <thead>
          <tr>
            <th>{POINTS_TEXT.reward}</th>
            <th className="num">{POINTS_TEXT.cost}</th>
            <th className="num">{POINTS_TEXT.stock}</th>
            <th>{COMMON_TEXT.status}</th>
            <th>{POINTS_TEXT.actions}</th>
          </tr>
        </thead>
        <tbody>
          {q.data.map((r) => (
            <tr key={r.id} data-testid="reward-row" className={cn(!r.isActive && "bg-canvas")}>
              <td data-label={POINTS_TEXT.reward}>
                <div className="min-w-0 wrap-break-word">
                  <span className="font-semibold">{r.name}</span>
                  {r.description && <span className="block text-sm text-muted">{r.description}</span>}
                </div>
              </td>
              <td className="num" data-label={POINTS_TEXT.cost}>{formatPoints(r.pointCost)}</td>
              <td className={cn("num", r.stock === 0 && "font-semibold text-danger-700")} data-label={POINTS_TEXT.stock}>{formatPoints(r.stock)}</td>
              <td data-label={COMMON_TEXT.status}><Pill tone={r.isActive ? "success" : "neutral"} className="justify-self-end">{r.isActive ? POINTS_TEXT.isOpen : POINTS_TEXT.isClosed}</Pill></td>
              <td data-label={POINTS_TEXT.actions}>
                <div className="flex flex-wrap justify-end gap-2 md:justify-start">
                  <Button variant="outline" size="sm" aria-label={POINTS_TEXT.editLabel(r.name)} onClick={() => onEdit(r.id)} data-testid="reward-edit">{POINTS_TEXT.edit}</Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={toggle.isPending}
                    aria-label={r.isActive ? POINTS_TEXT.closeLabel(r.name) : POINTS_TEXT.openLabel(r.name)}
                    onClick={() => toggle.mutate(r)}
                    data-testid="reward-toggle"
                  >
                    {r.isActive ? POINTS_TEXT.close : POINTS_TEXT.open}
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableViewport>
  );
}

/** ของขวัญ (เจ้าหน้าที่): รายการรอมอบ ประวัติการแลก และจัดการของขวัญ */
export function OfficerRewardsScreen() {
  const [tab, setTab] = useState<TabValue>("pending");
  const [form, setForm] = useState<{ id?: number } | null>(null);
  const pending = usePendingRedemptionCount(true);
  const rewards = useQuery({ queryKey: ["rewards"], queryFn: api.rewards, enabled: tab === "manage" });

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PageHeader title={POINTS_TEXT.officerTitle} />
      <CardSection className="flex min-h-0 min-w-0 flex-1 flex-col p-2.5 sm:p-3">
        <Tabs
          items={[
            { value: "pending" as const, label: pending ? `${POINTS_TEXT.pendingTab} (${formatPoints(pending)})` : POINTS_TEXT.pendingTab, testId: "tab-pending" },
            { value: "all" as const, label: POINTS_TEXT.allRedemptionsTab, testId: "tab-all" },
            { value: "manage" as const, label: POINTS_TEXT.manageTab, testId: "tab-manage" },
          ]}
          value={tab}
          onChange={setTab}
          label={POINTS_TEXT.officerTitle}
        >
          <div className="mt-2 flex min-h-0 min-w-0 flex-1 flex-col">
            {tab === "manage" ? (
              <>
                {/* its own row: beside three tabs it would cover the active one at 360 px */}
                <Button size="sm" className="mb-2 shrink-0 self-end whitespace-nowrap" onClick={() => setForm({})} data-testid="reward-add">
                  <Plus aria-hidden />{POINTS_TEXT.addReward}
                </Button>
                <ManageRewards onEdit={(id) => setForm({ id })} />
              </>
            ) : <RedemptionList key={tab} pendingOnly={tab === "pending"} />}
          </div>
        </Tabs>
      </CardSection>
      {form && <RewardFormDialog reward={rewards.data?.find((r) => r.id === form.id)} onClose={() => setForm(null)} />}
    </div>
  );
}
