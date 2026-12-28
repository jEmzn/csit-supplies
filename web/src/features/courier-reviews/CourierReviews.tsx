"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { COURIER_REVIEW_TEXT, SUPPLY_REVIEW_TEXT } from "@/constants/supply-reviews";
import { Button } from "@/components/ui/shadcn/button";
import { Stars } from "@/components/patterns/StarRating";
import { RatingButton } from "@/features/reviews/RatingButton";
import { ReviewDialog } from "@/features/reviews/ReviewDialog";
import { formatThaiDate } from "@/lib/date";
import { useToast } from "@/providers/ToastProvider";

const reviewKey = (requisitionId: number) => ["courier-reviews", "requisition", requisitionId];
const useCourierReview = (requisitionId: number, enabled = true) =>
  useQuery({ queryKey: reviewKey(requisitionId), queryFn: () => api.courierReview(requisitionId), enabled });

/** Requester: write, or see and edit, the review of a finished delivery. */
export function MyCourierReview({ requisitionId, courierName }: { requisitionId: number; courierName: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const q = useCourierReview(requisitionId);
  if (!q.data) {
    return q.isError
      ? <Button variant="outline" size="sm" className="ml-auto" onClick={() => q.refetch()}>{SUPPLY_REVIEW_TEXT.reload}</Button>
      : null;
  }
  const { review } = q.data;
  return (
    <>
      <span className="ml-auto inline-flex flex-wrap items-center justify-end gap-2">
        {review && <Stars value={review.rating} />}
        <Button variant={review ? "outline" : "accent"} size="sm" onClick={() => setOpen(true)} data-testid="courier-review-open">
          {review ? COURIER_REVIEW_TEXT.edit : COURIER_REVIEW_TEXT.title}
        </Button>
      </span>
      {open && (
        <ReviewDialog
          title={COURIER_REVIEW_TEXT.title}
          subject={courierName}
          ratingLabel={COURIER_REVIEW_TEXT.rating}
          visibility={COURIER_REVIEW_TEXT.visibility}
          review={review}
          onClose={() => setOpen(false)}
          onSave={async (body) => {
            const saved = await api.saveCourierReview(requisitionId, body);
            await queryClient.invalidateQueries({ queryKey: ["courier-reviews"] });
            if (saved.pointsEarned) void queryClient.invalidateQueries({ queryKey: ["points"] });
            toast.success(
              saved.pointsEarned ? COURIER_REVIEW_TEXT.savedWithPoints(saved.pointsEarned)
                : saved.isNew ? COURIER_REVIEW_TEXT.savedAtCap : COURIER_REVIEW_TEXT.saved,
            );
          }}
        />
      )}
    </>
  );
}

/** Officer: the courier's average (opens all reviews) and the review of this delivery. */
export function OfficerCourierReview({ requisitionId, courier, delivered }: { requisitionId: number; courier: { id: number; name: string }; delivered: boolean }) {
  const summaries = useQuery({ queryKey: ["courier-reviews", "summary"], queryFn: api.courierReviewSummary });
  const q = useCourierReview(requisitionId, delivered);
  const summary = summaries.data?.find((s) => s.courierId === courier.id);
  const review = q.data?.review;
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2" data-testid="courier-review">
      <div>
        <dt className="text-muted">{COURIER_REVIEW_TEXT.courierRating}</dt>
        <dd>
          {summary ? (
            <RatingButton
              averageRating={summary.averageRating}
              reviewCount={summary.reviewCount}
              subject={courier.name}
              title={SUPPLY_REVIEW_TEXT.listTitle(courier.name)}
              queryKey={["courier-reviews", "courier", courier.id]}
              load={(page) => api.courierReviews(courier.id, page)}
              heading={(r) => (
                <>
                  <span className="font-semibold">{r.reviewer.name}</span>
                  <span className="text-sm text-muted">
                    <Link href={`/officer/requisitions/${r.requisition.id}`} className="text-primary-700 underline underline-offset-2">{r.requisition.number}</Link>
                    {" "}{formatThaiDate(r.updatedAt)}
                  </span>
                </>
              )}
              testId="courier-rating"
            />
          ) : summaries.isError ? <Button variant="outline" size="sm" onClick={() => summaries.refetch()}>{SUPPLY_REVIEW_TEXT.reload}</Button>
            : summaries.data ? COURIER_REVIEW_TEXT.none : "…"}
        </dd>
      </div>
      {delivered && (
        <div>
          <dt className="text-muted">{COURIER_REVIEW_TEXT.thisDelivery}</dt>
          <dd data-testid="delivery-review">
            {review ? (
              <>
                <Stars value={review.rating} />
                {review.comment && <p className="whitespace-pre-wrap wrap-break-word">{review.comment}</p>}
              </>
            ) : q.isError ? <Button variant="outline" size="sm" onClick={() => q.refetch()}>{SUPPLY_REVIEW_TEXT.reload}</Button>
              : q.data ? COURIER_REVIEW_TEXT.none : "…"}
          </dd>
        </div>
      )}
    </dl>
  );
}

/** Courier: my own average; the list has stars and comments only, never who wrote them. */
export function MyReceivedReviews() {
  const q = useQuery({ queryKey: ["courier-reviews", "received", 1], queryFn: () => api.receivedCourierReviews(1) });
  return (
    <div className="flex flex-wrap items-center gap-x-3 border-b border-line pb-3" data-testid="my-courier-rating">
      <span className="text-sm text-muted">{COURIER_REVIEW_TEXT.myRating}</span>
      {q.data ? (
        q.data.averageRating === null ? <span className="text-sm">{COURIER_REVIEW_TEXT.none}</span> : (
          <RatingButton
            averageRating={q.data.averageRating}
            reviewCount={q.data.total}
            subject={COURIER_REVIEW_TEXT.myRating}
            title={COURIER_REVIEW_TEXT.myList}
            queryKey={["courier-reviews", "received"]}
            load={(page) => api.receivedCourierReviews(page)}
            testId="courier-rating"
          />
        )
      ) : q.isError ? <Button variant="outline" size="sm" onClick={() => q.refetch()}>{SUPPLY_REVIEW_TEXT.reload}</Button> : "…"}
    </div>
  );
}
