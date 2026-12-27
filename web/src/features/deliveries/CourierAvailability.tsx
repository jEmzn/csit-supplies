"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { errorMessage } from "@/api/client";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { cn } from "@/lib/cn";
import { useToast } from "@/providers/ToastProvider";
import { CardSection } from "@/components/patterns/PageSections";
import { ErrorState } from "@/components/patterns/AsyncState";

export const COURIER_AVAILABILITY_KEY = ["courier-availability"];

/** BR-D10: whether the signed-in courier takes new jobs. */
export function useCourierAvailability() {
  return useQuery({ queryKey: COURIER_AVAILABILITY_KEY, queryFn: api.courierAvailability, refetchOnWindowFocus: true });
}

/** The courier's own "พร้อมรับงาน / ไม่พร้อมรับงาน" switch. */
export function CourierAvailabilityCard() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const q = useCourierAvailability();
  const change = useMutation({
    mutationFn: api.setCourierAvailability,
    // a refetch already on its way must not overwrite the new value
    onMutate: () => queryClient.cancelQueries({ queryKey: COURIER_AVAILABILITY_KEY }),
    onSuccess: (updated) => {
      queryClient.setQueryData(COURIER_AVAILABILITY_KEY, updated);
      toast.success(updated.available ? DELIVERIES_TEXT.readyToast : DELIVERIES_TEXT.notReadyToast);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (q.isError && !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const available = q.data?.available ?? false;
  return (
    <CardSection className="mb-4 shrink-0">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted">{DELIVERIES_TEXT.availabilityLabel}</p>
          <p className={cn("text-lg font-bold", available ? "text-success-700" : "text-ink")} data-testid="availability-status">
            {q.data ? (available ? DELIVERIES_TEXT.ready : DELIVERIES_TEXT.notReady) : "…"}
          </p>
          <p id="courier-availability-hint" className="text-sm text-muted">
            {q.data && (available ? DELIVERIES_TEXT.readyHint : DELIVERIES_TEXT.notReadyHint)}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={available}
          aria-label={DELIVERIES_TEXT.ready}
          aria-describedby="courier-availability-hint"
          aria-busy={change.isPending || undefined}
          disabled={!q.data || change.isPending}
          onClick={() => change.mutate(!available)}
          className="flex h-11 shrink-0 items-center disabled:cursor-not-allowed disabled:opacity-50"
          data-testid="availability-switch"
        >
          <span aria-hidden className={cn("flex h-8 w-14 items-center rounded-full p-1 transition-colors", available ? "bg-success-700" : "bg-muted")}>
            <span className={cn("size-6 rounded-full bg-white transition-transform", available && "translate-x-6")} />
          </span>
        </button>
      </div>
    </CardSection>
  );
}
