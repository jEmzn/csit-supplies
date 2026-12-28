import type { UseQueryResult } from "@tanstack/react-query";
import type { RequisitionItem, SupplyReview } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { SUPPLY_REVIEW_TEXT } from "@/constants/supply-reviews";
import { Button } from "@/components/ui/shadcn/button";
import { Stars } from "@/components/patterns/StarRating";

/** Officer: what the requester of this requisition thinks of one received material. */
export function RequesterSupplyReviewCell({ item, reviews }: { item: RequisitionItem; reviews: UseQueryResult<SupplyReview[]> }) {
  if (!item.issuedQty) return COMMON_TEXT.unavailable;
  if (!reviews.data) {
    return reviews.isError
      ? <Button variant="outline" size="sm" onClick={() => reviews.refetch()}>{SUPPLY_REVIEW_TEXT.reload}</Button>
      : "…";
  }
  const review = reviews.data.find((r) => r.materialId === item.materialId);
  if (!review) return <span className="whitespace-nowrap text-muted">{SUPPLY_REVIEW_TEXT.none}</span>;
  return (
    <div className="min-w-0">
      <Stars value={review.rating} />
      {review.comment && <p className="text-sm whitespace-pre-wrap wrap-break-word md:max-w-64">{review.comment}</p>}
    </div>
  );
}
