"use client";

import { type ReactNode, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { SUPPLY_REVIEW_TEXT } from "@/constants/supply-reviews";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/patterns/AppDialog";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Pagination } from "@/components/patterns/ListPagination";
import { Stars } from "@/components/patterns/StarRating";

interface ReviewPage<T> { items: T[]; total: number; page: number; pageSize: number }
interface RatingListProps<T> {
  title: string;
  queryKey: readonly unknown[];
  load: (page: number) => Promise<ReviewPage<T>>;
  /** Line above the stars, e.g. who wrote the review and when. */
  heading?: (review: T) => ReactNode;
}

/** "★ 4.5 (2 รีวิว)": opens the list of reviews. */
export function RatingButton<T extends { rating: number; comment: string | null }>({ averageRating, reviewCount, subject, className, testId, ...list }: RatingListProps<T> & {
  averageRating: number;
  reviewCount: number;
  subject: string;
  className?: string;
  testId: string;
}) {
  const [open, setOpen] = useState(false);
  const average = averageRating.toFixed(1);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={SUPPLY_REVIEW_TEXT.openList(subject, average, reviewCount)}
        className={cn("flex min-h-6 w-fit items-center gap-1 text-sm font-normal text-primary-800 underline-offset-2 hover:underline max-md:min-h-11", className)}
        data-testid={testId}
      >
        <Star aria-hidden className="size-4 fill-accent-500 text-accent-500" />
        <span className="font-semibold">{average}</span>
        <span className="text-muted">{SUPPLY_REVIEW_TEXT.count(reviewCount)}</span>
      </button>
      {open && <ReviewListDialog {...list} onClose={() => setOpen(false)} />}
    </>
  );
}

function ReviewListDialog<T extends { rating: number; comment: string | null }>({ title, queryKey, load, heading, onClose }: RatingListProps<T> & { onClose: () => void }) {
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: [...queryKey, page], queryFn: () => load(page), placeholderData: (previous) => previous });
  return (
    <Modal open title={title} onClose={onClose} testId="review-list">
      {q.data ? (
        <>
          <ul className="divide-y divide-line">
            {q.data.items.map((r, i) => (
              <li key={i} className="grid gap-1 py-3 first:pt-0" data-testid="review-row">
                {heading && <div className="flex flex-wrap items-center justify-between gap-x-3">{heading(r)}</div>}
                <Stars value={r.rating} />
                <p className={r.comment ? "text-sm whitespace-pre-wrap wrap-break-word" : "text-sm text-muted"}>
                  {r.comment ?? SUPPLY_REVIEW_TEXT.noComment}
                </p>
              </li>
            ))}
          </ul>
          <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
        </>
      ) : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : <LoadingState />}
    </Modal>
  );
}
