"use client";

import Link from "next/link";
import { MapPin, Tags, UserRound, type LucideIcon } from "lucide-react";
import type { DashboardSummary } from "@/api/types";
import { CardSection } from "@/components/patterns/PageSections";
import { DASHBOARD_TEXT } from "@/constants/dashboard";
import { fiscalYearLabel, formatBaht } from "@/lib/fiscal-year";

type Leaders = DashboardSummary["leaders"];
type Leader = NonNullable<Leaders["requester"]>;

/** ผู้บริหารดูได้ทันทีว่า ใคร / หมวดวัสดุไหน / ห้องไหน เบิกมากที่สุดในปีงบนี้ (ตามมูลค่า) */
export function LeadersCard({ leaders, fiscalYear }: { leaders: Leaders; fiscalYear: number }) {
  const items: Array<{ label: string; icon: LucideIcon; leader: Leader | null; testId: string }> = [
    { label: DASHBOARD_TEXT.topRequester, icon: UserRound, leader: leaders.requester, testId: "leader-requester" },
    { label: DASHBOARD_TEXT.topCategory, icon: Tags, leader: leaders.category, testId: "leader-category" },
    { label: DASHBOARD_TEXT.topLocation, icon: MapPin, leader: leaders.location, testId: "leader-location" },
  ];
  return (
    <CardSection
      title={DASHBOARD_TEXT.leadersTitle(fiscalYearLabel(fiscalYear))}
      className="min-w-0"
      actions={
        <Link href="/head/breakdown" className="text-sm font-medium text-primary-700 underline underline-offset-4" data-testid="leaders-more">
          {DASHBOARD_TEXT.seeBreakdown}
        </Link>
      }
    >
      <p className="-mt-2 mb-3 text-sm text-muted">{DASHBOARD_TEXT.leadersHint}</p>
      {!leaders.requester ? (
        <p className="text-sm text-muted">{DASHBOARD_TEXT.noLeaders}</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-3" data-testid="leaders">
          {items.map(({ label, icon: Icon, leader, testId }) => {
            const share = leader && leaders.totalIssuedValue > 0 ? Math.round((leader.issuedValue / leaders.totalIssuedValue) * 100) : 0;
            return (
              <li key={testId} className="grid content-start gap-1 rounded-md border border-line p-3" data-testid={testId}>
                <span className="flex items-center gap-2 text-sm text-muted">
                  <Icon aria-hidden className="size-4" />
                  {label}
                </span>
                <span className="font-semibold leading-snug">{leader?.name ?? "-"}</span>
                {leader && (
                  <>
                    <span className="tabular-nums">{formatBaht(leader.issuedValue)}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-primary-50" aria-hidden>
                      <span className="block h-full rounded-full bg-primary-600" style={{ width: `${share}%` }} />
                    </span>
                    <span className="text-xs text-muted">
                      {DASHBOARD_TEXT.leaderShare(share)} · {DASHBOARD_TEXT.leaderDetail(leader.requisitionCount, leader.issuedQuantity)}
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </CardSection>
  );
}
