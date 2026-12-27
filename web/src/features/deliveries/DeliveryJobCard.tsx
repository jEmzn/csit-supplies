import Link from "next/link";
import { CalendarDays, MapPin, Package, User } from "lucide-react";
import type { DeliveryJob } from "@/api/types";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { HANDOVER_METHOD_LABEL } from "@/constants/status-labels";
import { Pill, StatusBadge } from "@/components/patterns/StatusBadge";
import { formatThaiDateTime } from "@/lib/date";
import { COURIER_DELIVERIES_PATH } from "@/lib/nav";
import { deliveryWhen } from "./DeliveryParts";

/** One delivery job in the courier's lists (mobile-first card). */
export function DeliveryJobCard({ job }: { job: DeliveryJob }) {
  return (
    <li>
      <Link
        href={`${COURIER_DELIVERIES_PATH}/${job.id}`}
        className="grid h-full content-start gap-2 rounded-card border border-line bg-surface p-3 transition-colors hover:border-primary-300 hover:bg-primary-50"
        data-testid="delivery-job"
        data-job-id={job.id}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-primary-700">{job.number}</span>
          <StatusBadge status={job.status} fulfillmentMethod="DELIVERY" />
        </div>
        <p className="flex items-start gap-2 text-sm font-medium"><MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />{job.location}</p>
        <p className="flex items-center gap-2 text-sm"><CalendarDays aria-hidden className="size-4 shrink-0 text-muted" />{deliveryWhen(job)}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <span className="flex items-center gap-1.5"><User aria-hidden className="size-4" /><span className="sr-only">{DELIVERIES_TEXT.requester}</span>{job.requester.name}</span>
          <span className="flex items-center gap-1.5"><Package aria-hidden className="size-4" />{DELIVERIES_TEXT.itemCount(job.itemCount)}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Pill tone={job.handoverMethod === "DROP_OFF" ? "info" : "neutral"}>{HANDOVER_METHOD_LABEL[job.handoverMethod]}</Pill>
          {job.deliveredAt && <Pill tone="success">{DELIVERIES_TEXT.deliveredAt} {formatThaiDateTime(job.deliveredAt)}</Pill>}
        </div>
      </Link>
    </li>
  );
}
