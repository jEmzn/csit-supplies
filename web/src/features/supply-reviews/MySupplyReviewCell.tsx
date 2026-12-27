"use client";

import { useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { RequisitionItem, SupplyReview } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { SUPPLY_REVIEW_TEXT } from "@/constants/supply-reviews";
import { Button } from "@/components/ui/shadcn/button";
import { Stars } from "@/components/patterns/StarRating";
import { SupplyReviewDialog } from "./SupplyReviewDialog";

export const MY_SUPPLY_REVIEWS_KEY = ["supply-reviews", "mine"];

/** The requester's own review of one received material: write it, or see and edit it. */
export function MySupplyReviewCell({ item, reviews }: { item: RequisitionItem; reviews: UseQueryResult<SupplyReview[]> }) {
  const [open, setOpen] = useState(false);
  if (!item.issuedQty) return COMMON_TEXT.unavailable;
  if (reviews.isError && !reviews.data) {
    return <Button variant="outline" size="sm" onClick={() => reviews.refetch()}>{SUPPLY_REVIEW_TEXT.reload}</Button>;
  }
  if (!reviews.data) return "…";
  const review = reviews.data.find((r) => r.materialId === item.materialId);

  return (
    <>
      <span className="inline-flex items-center gap-2">
        {review && <Stars value={review.rating} />}
        <Button
          variant={review ? "outline" : "accent"}
          size="sm"
          aria-label={review ? SUPPLY_REVIEW_TEXT.editLabel(item.materialName) : SUPPLY_REVIEW_TEXT.writeLabel(item.materialName)}
          onClick={() => setOpen(true)}
          data-testid="review-open"
        >
          {review ? SUPPLY_REVIEW_TEXT.edit : SUPPLY_REVIEW_TEXT.title}
        </Button>
      </span>
      {open && <SupplyReviewDialog item={item} review={review} onClose={() => setOpen(false)} />}
    </>
  );
}
