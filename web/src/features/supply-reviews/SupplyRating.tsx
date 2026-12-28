"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import type { SupplyReviewSummary } from "@/api/types";
import { SUPPLY_REVIEW_TEXT } from "@/constants/supply-reviews";
import { RatingButton } from "@/features/reviews/RatingButton";
import { formatThaiDate } from "@/lib/date";

/** Average rating per material id (officer only). Materials without reviews are absent. */
export function useSupplyRatings(enabled = true): Map<number, SupplyReviewSummary> {
  const q = useQuery({ queryKey: ["supply-reviews", "summary"], queryFn: api.supplyReviewSummary, enabled });
  return new Map(q.data?.map((s) => [s.materialId, s]));
}

/** Average of one material; opens its reviews with names. Renders nothing without reviews. */
export function SupplyRating({ materialId, materialName, summary }: { materialId: number; materialName: string; summary?: SupplyReviewSummary }) {
  if (!summary) return null;
  return (
    <RatingButton
      averageRating={summary.averageRating}
      reviewCount={summary.reviewCount}
      subject={materialName}
      title={SUPPLY_REVIEW_TEXT.listTitle(materialName)}
      queryKey={["supply-reviews", "material", materialId]}
      load={(page) => api.supplyReviews(materialId, page)}
      heading={(r) => (
        <>
          <span className="font-semibold">{r.reviewer.name}</span>
          <span className="text-sm text-muted">{formatThaiDate(r.updatedAt)}</span>
        </>
      )}
      className="max-md:ml-auto"
      testId="supply-rating"
    />
  );
}
