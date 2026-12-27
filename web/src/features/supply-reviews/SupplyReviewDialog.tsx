"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { errorMessage } from "@/api/client";
import type { RequisitionItem, SupplyReview } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { POINTS_TEXT } from "@/constants/points";
import { REVIEW_COMMENT_MAX, SUPPLY_REVIEW_TEXT } from "@/constants/supply-reviews";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { Modal } from "@/components/patterns/AppDialog";
import { TextAreaField } from "@/components/patterns/FormFields";
import { StarRatingField } from "@/components/patterns/StarRating";
import { useToast } from "@/providers/ToastProvider";

export function SupplyReviewDialog({ item, review, onClose }: { item: RequisitionItem; review?: SupplyReview; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [rating, setRating] = useState<number | null>(review?.rating ?? null);
  const [comment, setComment] = useState(review?.comment ?? "");
  const [ratingError, setRatingError] = useState<string>();

  const save = useMutation({
    mutationFn: (stars: number) => api.saveSupplyReview(item.materialId, { rating: stars, comment: comment.trim() || null }),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ["supply-reviews"] });
      if (saved.pointsEarned) void queryClient.invalidateQueries({ queryKey: ["points"] });
      toast.success(saved.pointsEarned ? POINTS_TEXT.reviewSaved(saved.pointsEarned) : SUPPLY_REVIEW_TEXT.saved);
      onClose();
    },
  });

  return (
    <Modal
      open
      title={SUPPLY_REVIEW_TEXT.title}
      description={item.materialName}
      onClose={onClose}
      busy={save.isPending}
      size="sm"
      testId="review-modal"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>{COMMON_TEXT.back}</Button>
          <Button
            loading={save.isPending}
            onClick={() => {
              if (rating === null) setRatingError(SUPPLY_REVIEW_TEXT.ratingRequired);
              else save.mutate(rating);
            }}
            data-testid="review-save"
          >
            {SUPPLY_REVIEW_TEXT.save}
          </Button>
        </>
      }
    >
      <div className="mt-3 grid gap-4">
        {save.isError && <Alert variant="destructive" data-testid="review-error">{errorMessage(save.error)}</Alert>}
        <StarRatingField
          label={SUPPLY_REVIEW_TEXT.rating}
          value={rating}
          onChange={(stars) => { setRating(stars); setRatingError(undefined); }}
          error={ratingError}
        />
        <TextAreaField
          label={SUPPLY_REVIEW_TEXT.comment}
          hint={SUPPLY_REVIEW_TEXT.commentHint(comment.length)}
          maxLength={REVIEW_COMMENT_MAX}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          data-testid="review-comment"
        />
        <p className="text-sm text-muted">{SUPPLY_REVIEW_TEXT.visibility}</p>
      </div>
    </Modal>
  );
}
