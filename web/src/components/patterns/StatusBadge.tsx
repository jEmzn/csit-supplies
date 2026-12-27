import type { FulfillmentMethod, PurchaseRequestStatus, RedemptionStatus, RequisitionStatus } from "@/api/types";
import { purchaseStatusLabel, requisitionStatusText } from "@/lib/labels";
import { REDEMPTION_STATUS_LABEL } from "@/constants/status-labels";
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
  RECEIVED: "done",
  CANCELLED: "cancel",
};
const PR_TONE: Record<PurchaseRequestStatus, Tone> = {
  PENDING: "pending",
  IN_PROGRESS: "ack",
  DONE: "done",
  CANCELLED: "cancel",
};
const REDEMPTION_TONE: Record<RedemptionStatus, Tone> = { PENDING: "pending", HANDED_OVER: "done", CANCELLED: "cancel" };

type Props =
  | { kind?: "requisition"; status: RequisitionStatus; fulfillmentMethod?: FulfillmentMethod; className?: string }
  | { kind: "purchase"; status: PurchaseRequestStatus; className?: string }
  | { kind: "redemption"; status: RedemptionStatus; className?: string };

/** C-02: status badge. Colours per 01-domain.md: yellow / blue / green / grey. Always shows Thai text, never the enum. */
export function StatusBadge(props: Props) {
  const [tone, label] = props.kind === "purchase"
    ? [PR_TONE[props.status], purchaseStatusLabel(props.status)]
    : props.kind === "redemption"
      ? [REDEMPTION_TONE[props.status], REDEMPTION_STATUS_LABEL[props.status]]
      : [REQ_TONE[props.status], requisitionStatusText(props.status, props.fulfillmentMethod)];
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
    neutral: "bg-primary-50 text-primary-800 border-primary-200",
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
