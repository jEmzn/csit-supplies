"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { errorMessage } from "@/api/client";
import type { SaveSupplyReviewRequest } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { REVIEW_COMMENT_MAX, SUPPLY_REVIEW_TEXT } from "@/constants/supply-reviews";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { Modal } from "@/components/patterns/AppDialog";
import { TextAreaField } from "@/components/patterns/FormFields";
import { StarRatingField } from "@/components/patterns/StarRating";

/** Stars + comment form, used for materials and couriers. Closes itself when `onSave` succeeds. */
export function ReviewDialog({ title, subject, ratingLabel, visibility, review, onSave, onClose }: {
  title: string;
  subject: string;
  ratingLabel: string;
  visibility: string;
  review?: { rating: number; comment: string | null } | null;
  onSave: (body: SaveSupplyReviewRequest) => Promise<void>;
  onClose: () => void;
}) {
  const [rating, setRating] = useState<number | null>(review?.rating ?? null);
  const [comment, setComment] = useState(review?.comment ?? "");
  const [ratingError, setRatingError] = useState<string>();

  const save = useMutation({
    mutationFn: (stars: number) => onSave({ rating: stars, comment: comment.trim() || null }),
    onSuccess: onClose,
  });

  return (
    <Modal
      open
      title={title}
      description={subject}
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
          label={ratingLabel}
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
        <p className="text-sm text-muted">{visibility}</p>
      </div>
    </Modal>
  );
}
