"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import type { PickupOffer } from "@/api/types";
import { errorMessage } from "@/api/client";
import { Modal } from "@/components/patterns/AppDialog";
import { Button } from "@/components/ui/shadcn/button";
import { DELIVERIES_TEXT as text } from "@/constants/deliveries";
import { useToast } from "@/providers/ToastProvider";

export function RequesterPickupOffers({ userId }: { userId: number }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const offerKey = ["requisitions", "pickup-offers", userId];
  const offers = useQuery({
    queryKey: offerKey,
    queryFn: api.pickupOffers,
    refetchInterval: 15_000,
    retry: false,
  });
  const decision = useMutation({
    mutationFn: async ({ id, pickup }: { id: number; pickup: boolean }) => {
      if (pickup) return api.switchRequisitionToPickup(id);
      await api.dismissPickupOffer(id);
      return null;
    },
    onSuccess: (updated, { id }) => {
      queryClient.setQueryData<PickupOffer[]>(offerKey, (previous) => previous?.filter((offer) => offer.id !== id));
      if (updated) {
        queryClient.setQueryData(["requisitions", "detail", updated.id], updated);
        toast.success(text.switchToPickupSuccess);
      }
    },
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["requisitions"] }),
  });
  const offer = offers.data?.[0];
  if (!offer) return null;

  return (
    <Modal open role="alertdialog" title={text.pickupOfferTitle} description={text.pickupOfferDescription(offer.number)}
      onClose={() => undefined} dismissible={false} busy={decision.isPending} size="sm" testId="pickup-offer"
      footer={
        <>
          <Button variant="outline" disabled={decision.isPending} onClick={() => decision.mutate({ id: offer.id, pickup: false })}>
            {text.waitForDelivery}
          </Button>
          <Button disabled={decision.isPending} onClick={() => decision.mutate({ id: offer.id, pickup: true })}>
            {text.pickupOfferPickup}
          </Button>
        </>
      }
    />
  );
}
