"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import { useDraft } from "@/providers/DraftProvider";
import { useToast } from "@/providers/ToastProvider";
import { buildCreateRequisitionBody, OTHER_LOCATION, parseQty, validateRequisitionDraft } from "@/lib/cart";
import { requisitionTypeLabel } from "@/lib/labels";
import { Button } from "@/components/ui/shadcn/button";
import { TableViewport } from "@/components/patterns/TableViewport";
import { CardSection, DetailList } from "@/components/patterns/PageSections";
import { Alert } from "@/components/ui/shadcn/alert";
import { EmptyState } from "@/components/patterns/AsyncState";
import { cn } from "@/lib/cn";

/** S-03 ตรวจทานใบเบิกก่อนส่ง */
export function ReviewScreen() {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const draft = useDraft();
  const { header, lines } = draft;

  // materialId -> latest available, from a 409 response
  const [conflicts, setConflicts] = useState<Record<number, number>>({});
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);

  const rooms = useQuery({ queryKey: ["rooms"], queryFn: api.rooms, staleTime: 5 * 60_000 });

  const headerErrors = validateRequisitionDraft(header, lines);
  const hasLocalErrors = Object.keys(headerErrors).length > 0;

  const submit = useMutation({
    mutationFn: () => api.createRequisition(buildCreateRequisitionBody(header, lines)),
    onSuccess: (req) => {
      draft.clear();
      toast.success(REQUISITIONS_TEXT.submissionSuccess(req.number));
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
      void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
      router.push(`/requisitions/${req.id}`);
    },
    onError: (err) => {
      setServerErrors([]);
      setConflictMessage(null);
      if (err instanceof ApiError && err.status === 409 && err.code === "INSUFFICIENT_AVAILABLE") {
        const map: Record<number, number> = {};
        for (const it of err.items) map[it.materialId] = it.available;
        setConflicts(map);
        setConflictMessage(err.message);
        draft.refresh(err.items.map((i) => ({ materialId: i.materialId, available: i.available })));
        void queryClient.invalidateQueries({ queryKey: ["materials"] });
      } else if (err instanceof ApiError && err.status === 400) {
        setConflicts({});
        const msgs = err.details.map((d) => {
          const m = /^items\[(\d+)\]/.exec(d.field);
          const line = m ? lines[Number(m[1])] : undefined;
          return line ? `${line.name}: ${d.message}` : d.message;
        });
        setServerErrors(msgs.length ? msgs : [err.message]);
      } else {
        setServerErrors([errorMessage(err)]);
      }
    },
  });

  const reviewHeading = (
    <header className="flex shrink-0 items-center gap-2 sm:gap-3">
      <Button asChild variant="outline" size="icon">
        <Link href="/requisitions/new" aria-label={REQUISITIONS_TEXT.returnToMaterials} title={REQUISITIONS_TEXT.returnToMaterials} data-testid="review-edit">
          <ArrowLeft aria-hidden="true" />
        </Link>
      </Button>
      <h1 className="text-base font-semibold text-primary sm:text-xl" data-testid="page-title">{REQUISITIONS_TEXT.reviewTitle}</h1>
    </header>
  );

  if (lines.length === 0) {
    return (
      <div className="flex flex-1 flex-col gap-3 sm:gap-4">
        {reviewHeading}
        <EmptyState
          title={REQUISITIONS_TEXT.emptyReview}
          description={REQUISITIONS_TEXT.emptyReviewDetails}
          testId="review-empty"
        />
      </div>
    );
  }

  const roomName = typeof header.room === "number" ? rooms.data?.find((r) => r.id === header.room)?.name ?? COMMON_TEXT.roomFallback(header.room) : null;
  const locationLabel = header.type === "OFFICIAL" ? REQUISITIONS_TEXT.officialTask : header.room === OTHER_LOCATION ? REQUISITIONS_TEXT.otherActivityLocation : REQUISITIONS_TEXT.roomToUse;
  const locationValue =
    header.type === "OFFICIAL" ? header.officialTask : header.room === OTHER_LOCATION ? header.otherLocation : roomName;

  const blockedByConflict = lines.some((l) => conflicts[l.materialId] !== undefined && l.qty > conflicts[l.materialId]);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4 md:min-h-0">
      {reviewHeading}

      <div className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4 md:min-h-0">
        {hasLocalErrors && (
          <Alert variant="destructive" data-testid="review-local-errors">
            {REQUISITIONS_TEXT.incompleteDraft(Object.values(headerErrors).join(COMMON_TEXT.middleDot))}{" "}
            <Link href="/requisitions/new" className="font-semibold underline">
              {REQUISITIONS_TEXT.returnToEdit}
            </Link>
          </Alert>
        )}

        {conflictMessage && (
          <Alert variant="destructive" data-testid="review-conflict">
            {conflictMessage}{REQUISITIONS_TEXT.conflictInstructions}
          </Alert>
        )}

        {serverErrors.length > 0 && (
          <Alert variant="destructive" data-testid="review-errors">
            <ul className="list-inside list-disc">
              {serverErrors.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </Alert>
        )}

        <CardSection title={REQUISITIONS_TEXT.requisitionDetails} className="p-3 sm:p-4">
          <DetailList
            className="grid-cols-2 gap-x-4 gap-y-2 text-sm [&_dd]:wrap-break-word"
            items={[
              { label: COMMON_TEXT.requisitionType, value: header.type ? requisitionTypeLabel(header.type) : COMMON_TEXT.unavailable, testId: "review-type" },
              { label: locationLabel, value: locationValue || "-", testId: "review-location" },
            ]}
          />
        </CardSection>

        <CardSection title={REQUISITIONS_TEXT.materialListWithCount(lines.length)} className="flex min-w-0 flex-col gap-0 p-3 sm:p-4 md:min-h-0 md:flex-1">
          <TableViewport label={REQUISITIONS_TEXT.requestedMaterials} className="overscroll-auto max-md:min-h-0 max-md:flex-none max-md:overflow-visible md:max-h-[65dvh]">
            <table className="rtable" data-testid="review-table">
              <thead>
                <tr>
                  <th>{COMMON_TEXT.code}</th>
                  <th>{COMMON_TEXT.material}</th>
                  <th className="num">{REQUISITIONS_TEXT.requestedQuantity}</th>
                  <th>{COMMON_TEXT.unit}</th>
                  <th>{COMMON_TEXT.status}</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => {
                  const latest = conflicts[l.materialId];
                  const isConflict = latest !== undefined && l.qty > latest;
                  return (
                    <tr key={l.materialId} data-testid="review-row" data-material-id={l.materialId} data-conflict={isConflict ? "true" : "false"} className={cn(isConflict && "!border-danger-600 bg-danger-50")}>
                      <td data-label={COMMON_TEXT.code}>{l.code}</td>
                      <td data-label={COMMON_TEXT.material}>
                        <span className="font-semibold">{l.name}</span>
                        {l.model && <span className="block text-sm text-muted">{l.model}</span>}
                      </td>
                      <td className="num" data-label={REQUISITIONS_TEXT.requestedQuantity}>
                        {isConflict ? (
                          <input
                            type="number"
                            min={0}
                            step={1}
                            defaultValue={l.qty}
                            aria-label={REQUISITIONS_TEXT.adjustQuantity(l.name)}
                            data-testid={`review-qty-${l.materialId}`}
                            className="min-h-10 w-20 rounded-md border border-danger-600 bg-surface px-2 text-center"
                            onChange={(e) => {
                              const n = parseQty(e.target.value);
                              if (n !== null) {
                                const r = draft.setQty(l.materialId, n, Math.max(latest, 0));
                                if (r.ok) setConflicts((c) => ({ ...c }));
                              }
                            }}
                          />
                        ) : (
                          l.qty
                        )}
                      </td>
                      <td data-label={COMMON_TEXT.unit}>{l.unit}</td>
                      <td data-label={COMMON_TEXT.status} className={cn(latest === undefined && "max-md:hidden")}>
                        {latest !== undefined ? (
                          <div className="flex flex-col items-end gap-1 sm:items-start">
                            <span className={cn("text-sm font-semibold", isConflict ? "text-danger-700" : "text-success-700")} data-testid="conflict-note">
                              {isConflict ? REQUISITIONS_TEXT.latestAvailable(latest, l.unit) : REQUISITIONS_TEXT.quantityAdjusted}
                            </span>
                            <Button variant="ghost" size="sm" onClick={() => draft.remove(l.materialId)} data-testid={`review-remove-${l.materialId}`}>
                              {REQUISITIONS_TEXT.removeLine}
                            </Button>
                          </div>
                        ) : (
                          <span className="text-sm text-muted">{COMMON_TEXT.unavailable}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableViewport>
        </CardSection>

        <div className="flex shrink-0 justify-end">
          <Button
            variant="accent"
            className="w-full md:w-auto"
            onClick={() => submit.mutate()}
            loading={submit.isPending}
            disabled={hasLocalErrors || blockedByConflict}
            data-testid="review-submit"
          >
            {REQUISITIONS_TEXT.confirmSubmit}
          </Button>
        </div>
      </div>
    </div>
  );
}
