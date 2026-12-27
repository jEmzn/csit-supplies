import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { errorMessage } from "@/api/client";
import type { Reward } from "@/api/types";
import { useToast } from "@/providers/ToastProvider";

const REFRESH_MS = 30_000;

/** Pending handovers for the officer's menu badge. */
export function usePendingRedemptionCount(enabled: boolean): number | undefined {
  const q = useQuery({
    queryKey: ["redemptions", "pending-count"],
    queryFn: async () => (await api.redemptions("PENDING", 1, 1)).total,
    enabled,
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS,
  });
  return q.data;
}

/** What the officer saw; the API refuses an edit when the reward no longer matches it. */
export const rewardState = ({ name, description, pointCost, stock, isActive }: Reward) => ({ name, description, pointCost, stock, isActive });

/** Runs a change, then reloads everything about points, also after a refusal (409 = stale screen). */
export function usePointsMutation<T, V>(mutationFn: (value: V) => Promise<T>, { onSuccess, onSettled, toastError = true }: {
  onSuccess?: (result: T) => void;
  onSettled?: () => void;
  toastError?: boolean;
} = {}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn,
    onSuccess,
    onError: (err) => { if (toastError) toast.error(errorMessage(err)); },
    onSettled: () => {
      for (const key of ["points", "rewards", "redemptions"]) void queryClient.invalidateQueries({ queryKey: [key] });
      onSettled?.();
    },
  });
}
