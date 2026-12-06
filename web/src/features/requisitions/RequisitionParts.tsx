"use client";

import type { ReactNode } from "react";
import type { Requisition } from "@/api/types";
import { formatThaiDateTime } from "@/lib/date";
import { requisitionTypeLabel } from "@/lib/labels";
import { cn } from "@/lib/cn";
import { DetailList } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";

/** Summary block shared by requester and officer detail screens. */
export function RequisitionInfo({ requisition: r }: { requisition: Requisition }) {
  const locationLabel = r.type === "OFFICIAL" ? "งานราชการ" : r.room ? "ห้อง" : "สถานที่อื่น";
  return (
    <DetailList
      items={[
        { label: "เลขที่ใบเบิก", value: <span data-testid="req-number">{r.number}</span> },
        { label: "สถานะ", value: <StatusBadge status={r.status} /> },
        { label: "ผู้เบิก", value: r.requester.name, testId: "req-requester" },
        { label: "วันที่ขอเบิก", value: formatThaiDateTime(r.requestedAt), testId: "req-requested-at" },
        { label: "ประเภทการเบิก", value: requisitionTypeLabel(r.type), testId: "req-type" },
        { label: locationLabel, value: r.location, testId: "req-location" },
        { label: "วัตถุประสงค์", value: r.purpose || "-", testId: "req-purpose" },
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
export function RequisitionTimeline({ requisition: r }: { requisition: Requisition }) {
  const steps: Step[] = [
    { key: "submitted", title: "ส่งใบเบิก", at: r.requestedAt, by: r.requester.name, tone: "done" },
  ];
  if (r.status === "CANCELLED") {
    steps.push({ key: "cancelled", title: "ยกเลิกใบเบิก", at: r.cancelledAt, by: r.requester.name, tone: "cancel" });
  } else {
    steps.push({ key: "ack", title: "เจ้าหน้าที่รับทราบ", at: r.acknowledgedAt, by: r.acknowledgedBy?.name, tone: r.acknowledgedAt ? "done" : "todo" });
    steps.push({ key: "prepared", title: "จัดเตรียมเสร็จสิ้น (มารับของได้)", at: r.preparedAt, by: r.preparedBy?.name, tone: r.preparedAt ? "done" : "todo" });
  }
  return (
    <ol className="relative ml-3 border-l-2 border-line" data-testid="timeline" aria-label="สถานะใบเบิก">
      {steps.map((s) => (
        <li key={s.key} className="relative pb-5 pl-6 last:pb-0" data-testid={`timeline-${s.key}`} data-tone={s.tone}>
          <span
            aria-hidden
            className={cn(
              "absolute -left-[9px] top-1 h-4 w-4 rounded-full border-2 border-surface ring-2",
              s.tone === "done" && "bg-success-700 ring-success-700",
              s.tone === "todo" && "bg-surface ring-line",
              s.tone === "cancel" && "bg-st-cancel-fg ring-st-cancel-fg",
            )}
          />
          <p className={cn("font-semibold", s.tone === "todo" ? "text-muted" : "text-ink")}>{s.title}</p>
          <p className="text-sm text-muted">
            {s.at ? (
              <>
                {formatThaiDateTime(s.at)}
                {s.by ? ` · ${s.by}` : ""}
              </>
            ) : (
              "รอดำเนินการ"
            )}
          </p>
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
