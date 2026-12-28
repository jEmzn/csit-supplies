import type { FulfillmentMethod, PurchaseRequestStatus, RequisitionStatus } from "@/api/types";
import { purchaseStatusLabel, requisitionStatusText } from "@/lib/labels";
import { cn } from "@/lib/shadcn-utils";

import { Badge } from "@/components/ui/shadcn/badge";

type Tone = "pending" | "ack" | "done" | "cancel";

const TONE: Record<Tone, string> = {
  pending: "bg-st-pending-bg text-st-pending-fg border-st-pending-bd",
  ack: "bg-st-ack-bg text-st-ack-fg border-st-ack-bd",
  done: "bg-st-done-bg text-st-done-fg border-st-done-bd",
  cancel: "bg-st-cancel-bg text-st-cancel-fg border-st-cancel-bd",
};

const REQ_TONE: Record<RequisitionStatus, Tone> = {
  PENDING: "pending",
  ACKNOWLEDGED: "ack",
  PREPARED: "done",
  ASSIGNED: "ack",
  OUT_FOR_DELIVERY: "ack",
  DELIVERED: "done",
  CANCELLED: "cancel",
};
const PR_TONE: Record<PurchaseRequestStatus, Tone> = {
  PENDING: "pending",
  IN_PROGRESS: "ack",
  DONE: "done",
  CANCELLED: "cancel",
};

type Props =
  | { kind?: "requisition"; status: RequisitionStatus; fulfillmentMethod?: FulfillmentMethod; className?: string; label?: string }
  | { kind: "purchase"; status: PurchaseRequestStatus; className?: string };

/** C-02: status badge. Colours per 01-domain.md: yellow / blue / green / grey. Always shows Thai text, never the enum. */
export function StatusBadge(props: Props) {
  const isPurchase = props.kind === "purchase";
  const tone = isPurchase ? PR_TONE[props.status as PurchaseRequestStatus] : REQ_TONE[props.status as RequisitionStatus];
  const label = isPurchase ? purchaseStatusLabel(props.status) : props.label ?? requisitionStatusText(props.status, props.fulfillmentMethod);
  return (
    <Badge
      variant="outline"
      data-testid="status-badge"
      data-status={props.status}
      className={cn(
        "whitespace-normal px-2.5 text-sm leading-snug",
        TONE[tone ?? "cancel"],
        props.className,
      )}
    >
      {label}
    </Badge>
  );
}

export function Pill({ children, tone = "neutral", className, ...rest }: { children: React.ReactNode; tone?: "neutral" | "danger" | "info" | "warn" | "success"; className?: string; "data-testid"?: string }) {
  const map = {
    neutral: "bg-primary-50 text-primary-800 border-line",
    danger: "bg-danger-50 text-danger-700 border-danger-600/40",
    info: "bg-st-ack-bg text-st-ack-fg border-st-ack-bd",
    warn: "bg-st-pending-bg text-st-pending-fg border-st-pending-bd",
    success: "bg-st-done-bg text-st-done-fg border-st-done-bd",
  } as const;
  return (
    <Badge variant="outline" className={cn("whitespace-normal px-2.5 text-sm", map[tone], className)} {...rest}>
      {children}
    </Badge>
  );
}
