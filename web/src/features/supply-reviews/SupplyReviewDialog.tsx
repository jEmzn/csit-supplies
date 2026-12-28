"use client";

import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import type { RequisitionItem, SupplyReview } from "@/api/types";
import { POINTS_TEXT } from "@/constants/points";
import { SUPPLY_REVIEW_TEXT } from "@/constants/supply-reviews";
import { ReviewDialog } from "@/features/reviews/ReviewDialog";
import { useToast } from "@/providers/ToastProvider";

export function SupplyReviewDialog({ item, review, onClose }: { item: RequisitionItem; review?: SupplyReview; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return (
    <ReviewDialog
      title={SUPPLY_REVIEW_TEXT.title}
      subject={item.materialName}
      ratingLabel={SUPPLY_REVIEW_TEXT.rating}
      visibility={SUPPLY_REVIEW_TEXT.visibility}
      review={review}
      onClose={onClose}
      onSave={async (body) => {
        const saved = await api.saveSupplyReview(item.materialId, body);
        await queryClient.invalidateQueries({ queryKey: ["supply-reviews"] });
        if (saved.pointsEarned) void queryClient.invalidateQueries({ queryKey: ["points"] });
        toast.success(saved.pointsEarned ? POINTS_TEXT.reviewSaved(saved.pointsEarned) : SUPPLY_REVIEW_TEXT.saved);
      }}
    />
  );
}
