"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import type { ReactNode } from "react";
import type { Requisition } from "@/api/types";
import { formatThaiDateTime } from "@/lib/date";
import { requisitionStatusLabel, requisitionTypeLabel } from "@/lib/labels";
import { cn } from "@/lib/cn";
import { HorizontalStatusTimeline } from "@/components/patterns/HorizontalStatusTimeline";
import { DetailList } from "@/components/patterns/PageSections";
import { StatusBadge } from "@/components/patterns/StatusBadge";

/** Summary block shared by requester and officer detail screens. */
export function RequisitionInfo({ requisition: r, compact = false }: { requisition: Requisition; compact?: boolean }) {
  const locationLabel = r.type === "OFFICIAL" ? REQUISITIONS_TEXT.officialDuty : r.room ? REQUISITIONS_TEXT.room : REQUISITIONS_TEXT.otherLocation;
  return (
    <DetailList
      className={compact ? "grid-cols-2 gap-x-4 gap-y-2 text-sm xl:grid-cols-4 [&_dd]:wrap-break-word" : undefined}
      items={[
        ...(!compact ? [
          { label: COMMON_TEXT.requisitionNumber, value: <span data-testid="req-number">{r.number}</span> },
          { label: COMMON_TEXT.status, value: <StatusBadge status={r.status} /> },
        ] : []),
        { label: COMMON_TEXT.requester, value: r.requester.name, testId: "req-requester" },
        { label: REQUISITIONS_TEXT.requestedOn, value: formatThaiDateTime(r.requestedAt), testId: "req-requested-at" },
        { label: COMMON_TEXT.requisitionType, value: requisitionTypeLabel(r.type), testId: "req-type" },
        { label: locationLabel, value: r.location, testId: "req-location" },
      ]}
    />
  );
}

interface Step {
  key: string;
  title: string;
  at: string | null | undefined;
  by?: string | null;
  tone: "done" | "todo" | "cancel";
}

/** Status timeline: ส่งใบเบิก -> รับทราบ -> จัดเตรียมเสร็จสิ้น (or ยกเลิก). */
export function RequisitionTimeline({ requisition: r, horizontal = false }: { requisition: Requisition; horizontal?: boolean }) {
  const steps: Step[] = [
    { key: "submitted", title: REQUISITIONS_TEXT.submitEvent, at: r.requestedAt, by: r.requester.name, tone: "done" },
  ];
  if (r.status === "CANCELLED") {
    steps.push({ key: "cancelled", title: REQUISITIONS_TEXT.cancelRequisition, at: r.cancelledAt, by: r.requester.name, tone: "cancel" });
  } else {
    steps.push({ key: "ack", title: REQUISITIONS_TEXT.acknowledgmentEvent, at: r.acknowledgedAt, by: r.acknowledgedBy?.name, tone: r.acknowledgedAt ? "done" : "todo" });
    steps.push({ key: "prepared", title: requisitionStatusLabel("PREPARED"), at: r.preparedAt, by: r.preparedBy?.name, tone: r.preparedAt ? "done" : "todo" });
  }
  const timelineSteps = steps.map((step) => ({
    ...step,
    detail: step.at
      ? `${formatThaiDateTime(step.at)}${COMMON_TEXT.detailSuffix(step.by)}`
      : REQUISITIONS_TEXT.upcomingEvent,
  }));

  if (horizontal) return <HorizontalStatusTimeline label={REQUISITIONS_TEXT.timelineLabel} steps={timelineSteps} />;

  return (
    <ol className="relative ml-3 border-l-2 border-line" data-testid="timeline" aria-label={REQUISITIONS_TEXT.timelineLabel}>
      {timelineSteps.map((s) => (
        <li key={s.key} className="relative pb-5 pl-6 last:pb-0" data-testid={`timeline-${s.key}`} data-tone={s.tone}>
          <span
            aria-hidden
            className={cn(
              "absolute top-1 -left-[9px] size-4 rounded-full border-2 border-surface ring-2",
              s.tone === "done" && "bg-success-700 ring-success-700",
              s.tone === "todo" && "bg-surface ring-line",
              s.tone === "cancel" && "bg-st-cancel-fg ring-st-cancel-fg",
            )}
          />
          <p className={cn("font-semibold", s.tone === "todo" ? "text-muted" : "text-ink")}>{s.title}</p>
          <p className="text-sm text-muted">{s.detail}</p>
        </li>
      ))}
    </ol>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-base font-bold text-primary-800">{title}</h3>
      {children}
    </div>
  );
}
