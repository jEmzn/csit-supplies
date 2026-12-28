"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { PackageCheck, Star, Truck } from "lucide-react";
import { api } from "@/api/endpoints";
import type { PointSummary, Redemption, Reward } from "@/api/types";
import { formatPoints, POINTS_TEXT, TRANSACTION_TEXT } from "@/constants/points";
import { COMMON_TEXT } from "@/constants/common";
import { formatThaiDate, formatThaiDateTime } from "@/lib/date";
import { cn } from "@/lib/cn";
import { POINTS_PATH } from "@/lib/nav";
import { useToast } from "@/providers/ToastProvider";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Pagination } from "@/components/patterns/ListPagination";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { Pill, StatusBadge } from "@/components/patterns/StatusBadge";
import { Button } from "@/components/ui/shadcn/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/shadcn/tabs";
import { usePointsMutation } from "./points-queries";

const TABS = [
  { value: "rewards", label: POINTS_TEXT.rewardsTab },
  { value: "redemptions", label: POINTS_TEXT.redemptionsTab },
  { value: "history", label: POINTS_TEXT.historyTab },
] as const;
// same tab style as the requester status screen
const VIEW_TRIGGER = "min-h-10 min-w-0 flex-1 rounded-md border-0 px-1.5 py-1.5 text-center text-sm leading-tight text-balance whitespace-normal data-[state=active]:bg-primary-action data-[state=active]:text-primary-action-foreground";

function SummaryCard({ summary }: { summary: PointSummary }) {
  const { pickup, courierReview } = summary;
  return (
    <CardSection className="shrink-0">
      <div className="grid gap-4 md:grid-cols-[minmax(12rem,auto)_minmax(0,1fr)] md:gap-6">
        <div>
          <p className="text-sm text-muted">{POINTS_TEXT.balance}</p>
          <p className="text-3xl font-bold text-primary-800 tabular-nums" data-testid="points-balance">{POINTS_TEXT.points(summary.balance)}</p>
        </div>
        <section className="border-t border-line pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-6">
          <h2 className="mb-2 text-base font-bold text-primary-800">{POINTS_TEXT.howToEarn}</h2>
          <ul className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
            <li className="flex gap-3">
              <PackageCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-primary-700" />
              <div className="min-w-0">
                <p className="font-semibold">{POINTS_TEXT.earnPickup(pickup.points)}</p>
                <p className="text-sm text-muted">{POINTS_TEXT.earnPickupDetails(pickup.dailyCap, pickup.monthlyCap)}</p>
                <p className="text-sm font-medium" data-testid="pickup-progress">
                  {POINTS_TEXT.earnedThisMonth(pickup.earnedThisMonth, pickup.monthlyCap)}
                  {pickup.earnedToday >= pickup.dailyCap && `${COMMON_TEXT.middleDot}${POINTS_TEXT.earnedToday}`}
                </p>
              </div>
            </li>
            <li className="flex gap-3">
              <Star aria-hidden className="mt-0.5 size-5 shrink-0 text-primary-700" />
              <div className="min-w-0">
                <p className="font-semibold">{POINTS_TEXT.earnReview(summary.reviewPoints)}</p>
                <p className="text-sm text-muted">{POINTS_TEXT.earnReviewDetails}</p>
              </div>
            </li>
            <li className="flex gap-3">
              <Truck aria-hidden className="mt-0.5 size-5 shrink-0 text-primary-700" />
              <div className="min-w-0">
                <p className="font-semibold">{POINTS_TEXT.earnCourierReview(courierReview.points)}</p>
                <p className="text-sm text-muted">{POINTS_TEXT.earnCourierReviewDetails(courierReview.monthlyCap)}</p>
                <p className="text-sm font-medium" data-testid="courier-review-progress">
                  {POINTS_TEXT.earnedThisMonth(courierReview.earnedThisMonth, courierReview.monthlyCap)}
                </p>
              </div>
            </li>
          </ul>
        </section>
      </div>
    </CardSection>
  );
}

function RewardsTab({ balance }: { balance: number }) {
  const toast = useToast();
  const [chosen, setChosen] = useState<Reward | null>(null);
  const q = useQuery({ queryKey: ["rewards"], queryFn: api.rewards });
  const redeem = usePointsMutation((reward: Reward) => api.redeemReward(reward.id, reward.pointCost), {
    onSuccess: (r) => toast.success(POINTS_TEXT.redeemed(r.rewardName)),
    onSettled: () => setChosen(null),
  });

  if (!q.data) return q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : <LoadingState />;
  if (q.data.length === 0) return <EmptyState title={POINTS_TEXT.noRewards} testId="rewards-empty" />;
  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {q.data.map((reward) => {
          const soldOut = reward.stock === 0;
          const missing = reward.pointCost - balance;
          return (
            <li key={reward.id} className={cn("flex min-w-0 flex-col gap-2 rounded-lg border border-line p-3", soldOut && "bg-canvas")} data-testid="reward-card">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 font-semibold wrap-break-word">{reward.name}</p>
                {soldOut
                  ? <Pill tone="danger" className="shrink-0 text-xs">{POINTS_TEXT.soldOut}</Pill>
                  : <span className="shrink-0 text-sm text-muted">{POINTS_TEXT.left(reward.stock)}</span>}
              </div>
              {reward.description && <p className="text-sm text-muted wrap-break-word">{reward.description}</p>}
              <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-2">
                <div>
                  <p className="text-lg font-bold text-primary-800 tabular-nums">{POINTS_TEXT.points(reward.pointCost)}</p>
                  {!soldOut && missing > 0 && <p className="text-sm text-muted" data-testid="reward-missing">{POINTS_TEXT.missing(missing)}</p>}
                </div>
                <Button
                  variant="accent"
                  disabled={soldOut || missing > 0}
                  aria-label={POINTS_TEXT.redeemLabel(reward.name)}
                  onClick={() => setChosen(reward)}
                  data-testid="reward-redeem"
                >
                  {POINTS_TEXT.redeem}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      <ConfirmModal
        open={chosen !== null}
        title={POINTS_TEXT.redeemTitle}
        message={chosen && POINTS_TEXT.redeemBody(chosen.name, chosen.pointCost, balance - chosen.pointCost)}
        confirmLabel={POINTS_TEXT.redeemConfirm}
        loading={redeem.isPending}
        onConfirm={() => { if (chosen) redeem.mutate(chosen); }}
        onCancel={() => setChosen(null)}
      >
        <p className="mt-2 text-sm text-muted">{POINTS_TEXT.redeemHint}</p>
      </ConfirmModal>
    </>
  );
}

function RedemptionsTab() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState<Redemption | null>(null);
  const q = useQuery({ queryKey: ["redemptions", "mine", page], queryFn: () => api.myRedemptions(page), placeholderData: (previous) => previous });
  const cancel = usePointsMutation((id: number) => api.cancelRedemption(id), {
    onSuccess: (r) => toast.success(POINTS_TEXT.cancelled(r.pointsSpent)),
    onSettled: () => setChosen(null),
  });

  if (!q.data) return q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : <LoadingState />;
  if (q.data.total === 0) return <EmptyState title={POINTS_TEXT.noRedemptions} testId="redemptions-empty" />;
  return (
    <>
      <table className="rtable" data-testid="my-redemptions">
        <thead>
          <tr>
            <th>{POINTS_TEXT.reward}</th>
            <th className="num">{POINTS_TEXT.pointsUsed}</th>
            <th>{POINTS_TEXT.redeemedOn}</th>
            <th>{COMMON_TEXT.status}</th>
            <th>{POINTS_TEXT.actions}</th>
          </tr>
        </thead>
        <tbody>
          {q.data.items.map((r) => (
            <tr key={r.id} data-testid="redemption-row">
              <td data-label={POINTS_TEXT.reward}><span className="font-semibold wrap-break-word">{r.rewardName}</span></td>
              <td className="num" data-label={POINTS_TEXT.pointsUsed}>{formatPoints(r.pointsSpent)}</td>
              <td data-label={POINTS_TEXT.redeemedOn}>{formatThaiDate(r.createdAt)}</td>
              <td data-label={COMMON_TEXT.status}><StatusBadge kind="redemption" status={r.status} className="justify-self-end" /></td>
              <td data-label={POINTS_TEXT.actions}>
                {r.status === "PENDING"
                  ? <Button variant="outline" size="sm" aria-label={POINTS_TEXT.cancelLabel(r.rewardName)} onClick={() => setChosen(r)} data-testid="redemption-cancel">{POINTS_TEXT.cancel}</Button>
                  : COMMON_TEXT.unavailable}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
      <ConfirmModal
        open={chosen !== null}
        title={POINTS_TEXT.cancelTitle}
        message={chosen && POINTS_TEXT.cancelBody(chosen.rewardName, chosen.pointsSpent)}
        confirmLabel={POINTS_TEXT.cancel}
        tone="danger"
        loading={cancel.isPending}
        onConfirm={() => { if (chosen) cancel.mutate(chosen.id); }}
        onCancel={() => setChosen(null)}
      />
    </>
  );
}

function HistoryTab() {
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["points", "transactions", page], queryFn: () => api.myPointTransactions(page), placeholderData: (previous) => previous });
  if (!q.data) return q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : <LoadingState />;
  if (q.data.total === 0) return <EmptyState title={POINTS_TEXT.noHistory} description={POINTS_TEXT.noHistoryDetails} testId="points-history-empty" />;
  return (
    <>
      <table className="rtable" data-testid="points-history">
        <thead>
          <tr>
            <th>{POINTS_TEXT.date}</th>
            <th>{POINTS_TEXT.activity}</th>
            <th className="num">{POINTS_TEXT.pointsColumn}</th>
          </tr>
        </thead>
        <tbody>
          {q.data.items.map((t) => (
            <tr key={t.id} data-testid="points-row">
              <td data-label={POINTS_TEXT.date}>{formatThaiDateTime(t.createdAt)}</td>
              <td data-label={POINTS_TEXT.activity}>
                <span className="wrap-break-word">{TRANSACTION_TEXT[t.type](t)}</span>
                {t.requisition && (
                  <>
                    {" "}
                    <Link href={`/requisitions/${t.requisition.id}`} className="whitespace-nowrap text-primary-700 underline underline-offset-2">{t.requisition.number}</Link>
                  </>
                )}
              </td>
              <td className={cn("num font-semibold", t.amount > 0 && "text-success-700")} data-label={POINTS_TEXT.pointsColumn}>{POINTS_TEXT.signedPoints(t.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
    </>
  );
}

/** แต้มสะสมของผู้เบิก: ยอด วิธีได้แต้ม ของขวัญ การแลก และประวัติ */
export function PointsScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const tab = TABS.find((t) => t.value === params.get("tab"))?.value ?? "rewards";
  const summary = useQuery({ queryKey: ["points", "me"], queryFn: api.myPoints });

  return (
    <>
      <PageHeader title={POINTS_TEXT.menu} />
      {!summary.data ? (
        summary.isError ? <ErrorState error={summary.error} onRetry={() => summary.refetch()} /> : <LoadingState />
      ) : (
        <div className="flex min-w-0 flex-col gap-3 sm:gap-4">
          <SummaryCard summary={summary.data} />
          <Tabs value={tab} onValueChange={(value) => router.replace(value === "rewards" ? POINTS_PATH : `${POINTS_PATH}?tab=${value}`, { scroll: false })}>
            <CardSection className="flex min-w-0 flex-col gap-4">
              <TabsList aria-label={POINTS_TEXT.menu} className="mx-0 flex w-full shrink-0 rounded-lg border border-line bg-primary-50 p-1">
                {TABS.map((t) => <TabsTrigger key={t.value} value={t.value} className={VIEW_TRIGGER} data-testid={`tab-${t.value}`}>{t.label}</TabsTrigger>)}
              </TabsList>
              <TabsContent value="rewards">{tab === "rewards" && <RewardsTab balance={summary.data.balance} />}</TabsContent>
              <TabsContent value="redemptions">{tab === "redemptions" && <RedemptionsTab />}</TabsContent>
              <TabsContent value="history">{tab === "history" && <HistoryTab />}</TabsContent>
            </CardSection>
          </Tabs>
        </div>
      )}
    </>
  );
}
