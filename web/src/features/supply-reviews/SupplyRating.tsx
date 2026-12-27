"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { api } from "@/api/endpoints";
import type { SupplyReviewSummary } from "@/api/types";
import { SUPPLY_REVIEW_TEXT } from "@/constants/supply-reviews";
import { formatThaiDate } from "@/lib/date";
import { Modal } from "@/components/patterns/AppDialog";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Pagination } from "@/components/patterns/ListPagination";
import { Stars } from "@/components/patterns/StarRating";

/** Average rating per material id (officer only). Materials without reviews are absent. */
export function useSupplyRatings(enabled = true): Map<number, SupplyReviewSummary> {
  const q = useQuery({ queryKey: ["supply-reviews", "summary"], queryFn: api.supplyReviewSummary, enabled });
  return new Map(q.data?.map((s) => [s.materialId, s]));
}

/** "★ 4.5 (2 รีวิว)": opens the list of reviews with names. Renders nothing without reviews. */
export function SupplyRating({ materialId, materialName, summary }: { materialId: number; materialName: string; summary?: SupplyReviewSummary }) {
  const [open, setOpen] = useState(false);
  if (!summary) return null;
  const average = summary.averageRating.toFixed(1);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={SUPPLY_REVIEW_TEXT.openList(materialName, average, summary.reviewCount)}
        className="flex min-h-6 w-fit items-center gap-1 text-sm font-normal text-primary-800 underline-offset-2 hover:underline max-md:ml-auto max-md:min-h-11"
        data-testid="supply-rating"
      >
        <Star aria-hidden className="size-4 fill-accent-500 text-accent-500" />
        <span className="font-semibold">{average}</span>
        <span className="text-muted">{SUPPLY_REVIEW_TEXT.count(summary.reviewCount)}</span>
      </button>
      {open && <SupplyReviewListDialog materialId={materialId} materialName={materialName} onClose={() => setOpen(false)} />}
    </>
  );
}

function SupplyReviewListDialog({ materialId, materialName, onClose }: { materialId: number; materialName: string; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["supply-reviews", "material", materialId, page],
    queryFn: () => api.supplyReviews(materialId, page),
    placeholderData: (previous) => previous,
  });
  return (
    <Modal open title={SUPPLY_REVIEW_TEXT.listTitle(materialName)} onClose={onClose} testId="review-list">
      {q.data ? (
        <>
          <ul className="divide-y divide-line">
            {q.data.items.map((r) => (
              <li key={r.reviewer.id} className="grid gap-1 py-3 first:pt-0" data-testid="review-row">
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                  <span className="font-semibold">{r.reviewer.name}</span>
                  <span className="text-sm text-muted">{formatThaiDate(r.updatedAt)}</span>
                </div>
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
