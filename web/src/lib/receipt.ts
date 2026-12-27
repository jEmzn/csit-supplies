import type { RequisitionStatus } from "@/api/types";
import { RECEIPT_TEXT } from "@/constants/supply-reviews";

/** Who still has to confirm a pickup once the other side has; undefined when nobody or both did. */
export function receiptWaitingText(status: RequisitionStatus, officerConfirmed = false, requesterConfirmed = false): string | undefined {
  if (status !== "PREPARED" || officerConfirmed === requesterConfirmed) return undefined;
  return officerConfirmed ? RECEIPT_TEXT.waitingRequester : RECEIPT_TEXT.waitingOfficer;
}
