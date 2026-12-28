"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { useState } from "react";
import { useParams } from "next/navigation";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { useToast } from "@/providers/ToastProvider";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import { requisitionStatusText } from "@/lib/labels";
import { deliveryInfoItems } from "@/features/deliveries/DeliveryParts";
import { DeliveryPhotos } from "@/features/deliveries/DeliveryPhotos";
import { REQUESTER_STATUS_PATH } from "@/lib/nav";
import { Button } from "@/components/ui/shadcn/button";
import { MaterialThumbnail } from "@/components/patterns/MaterialThumbnail";
import { PageBackLink } from "@/components/patterns/PageSections";
import { cn } from "@/lib/cn";
import styles from "./MyRequisitionDetailScreen.module.css";
import { RequestDetailFallback, RequestDetailLayout } from "@/components/patterns/RequestDetailLayout";
import { Alert } from "@/components/ui/shadcn/alert";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { requisitionInfoItems, RequisitionTimeline } from "./RequisitionParts";
import { REQUISITION_REFRESH_MS } from "./status-counts";

const back = { href: REQUESTER_STATUS_PATH, label: REQUISITIONS_TEXT.backToMyRequisitions };

/** S-04 รายละเอียดใบเบิกวัสดุของฉัน: timeline, ขอ/จ่ายจริง, ปุ่มยกเลิก (เฉพาะ PENDING) */
export function MyRequisitionDetailScreen() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pickupOpen, setPickupOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ["requisitions", "detail", id],
    queryFn: () => api.requisition(id),
    enabled: Number.isFinite(id),
    refetchInterval: ({ state: { data } }) => {
      if (!data?.delivery) return false;
      return data.status === "DELIVERED" || data.status === "CANCELLED" ? false : REQUISITION_REFRESH_MS;
    },
  });

  const materials = useQuery({
    queryKey: ["materials", "all"],
    queryFn: api.allMaterials,
    enabled: Boolean(q.data?.items.length),
  });

  const cancel = useMutation({
    mutationFn: () => api.cancelRequisition(id),
    onSuccess: (r) => {
      setConfirmOpen(false);
      setNotice(null);
      queryClient.setQueryData(["requisitions", "detail", id], r);
      void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
    onError: (err) => {
      setConfirmOpen(false);
      setNotice(errorMessage(err));
      if (err instanceof ApiError && err.status === 409) {
        void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
      }
    },
  });

  const pickup = useMutation({
    mutationFn: () => api.switchRequisitionToPickup(id),
    onSuccess: (updated) => {
      setPickupOpen(false);
      queryClient.setQueryData(["requisitions", "detail", id], updated);
      toast.success(DELIVERIES_TEXT.switchToPickupSuccess);
      void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
    },
    onError: (error) => {
      setPickupOpen(false);
      toast.error(errorMessage(error));
      void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
    },
  });

  const unavailable = q.error instanceof ApiError && [401, 403, 404].includes(q.error.status);
  if (!q.data || unavailable) {
    return (
      <RequestDetailFallback title={REQUISITIONS_TEXT.requisitionInfo} back={back}>
        {q.isLoading ? <LoadingState /> : <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      </RequestDetailFallback>
    );
  }
  const r = q.data;
  const canSwitchToPickup = r.status === "PREPARED" && !!r.delivery && !r.delivery.courier;
  const imageById = new Map(materials.data?.map((material) => [material.id, material.imageUrl]));
  const requestedTotal = r.items.reduce((total, item) => total + item.requestedQty, 0);
  const issuedTotal = r.items.length > 0 && r.items.every((item) => item.issuedQty !== null)
    ? r.items.reduce((total, item) => total + (item.issuedQty ?? 0), 0)
    : null;
  const mobileBackLink = (
    <div className="px-1.5 md:hidden">
      <PageBackLink {...back} />
    </div>
  );
  const cancelAction = r.status === "PENDING" && (
    <Button
      variant="destructive"
      size="sm"
      className="min-h-6 rounded-card px-1.5 py-0.5 text-xs leading-tight whitespace-nowrap sm:px-2"
      onClick={() => setConfirmOpen(true)}
      data-testid="cancel-requisition"
    >
      {REQUISITIONS_TEXT.cancelRequestAction}
    </Button>
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <RequestDetailLayout
        variant="requester-requisition"
        heading={{
          title: REQUISITIONS_TEXT.requisitionInfo,
          back,
        }}
        status={{ code: r.status, label: requisitionStatusText(r.status, r.fulfillmentMethod) }}
        info={[
          ...requisitionInfoItems(r),
          { label: REQUISITIONS_TEXT.itemCount, value: r.items.length, testId: "req-item-count" },
          { label: REQUISITIONS_TEXT.requestedQty, value: REQUISITIONS_TEXT.totalUnits(requestedTotal), testId: "req-requested-total" },
          ...(issuedTotal === null ? [] : [{ label: REQUISITIONS_TEXT.issuedQty, value: REQUISITIONS_TEXT.totalUnits(issuedTotal), testId: "req-issued-total" }]),
          ...(r.delivery ? deliveryInfoItems(r.delivery, r.status) : []),
        ]}
        tracking={
          <>
            {r.delivery ? (
              <RequisitionTimeline requisition={r} requesterView cancelAction={cancelAction} mobileBackLink={mobileBackLink} />
            ) : (
              <>
                {mobileBackLink}
                <div className="px-3 pt-1 sm:px-4 md:pt-3">
                  <RequisitionTimeline requisition={r} requesterView cancelAction={cancelAction} />
                </div>
              </>
            )}
            {canSwitchToPickup && (
              <div className="flex justify-end px-3 pb-2 pt-1 sm:px-4">
                <Button variant="outline" size="sm" data-testid="switch-to-pickup" onClick={() => setPickupOpen(true)}>
                  {DELIVERIES_TEXT.switchToPickup}
                </Button>
              </div>
            )}
            {r.delivery && r.delivery.photos.length > 0 && <div className="mx-3 mt-3 sm:mx-4"><DeliveryPhotos photos={r.delivery.photos} /></div>}
            {notice && <Alert variant="destructive" className="mx-3 mt-3 sm:mx-4" data-testid="cancel-notice">{notice}</Alert>}
          </>
        }
        itemsLabel={REQUISITIONS_TEXT.requisitionItems}
      >
        <table
          className={cn("rtable md:text-sm md:[&_td]:py-2 md:[&_th]:py-2", styles.materials)}
          data-testid="items-table"
        >
          <thead>
            <tr>
              <th className="w-px">{COMMON_TEXT.code}</th>
              <th>{COMMON_TEXT.material}</th>
              <th className="num w-px">{REQUISITIONS_TEXT.disbursedQty}</th>
              <th className="w-px">{COMMON_TEXT.unit}</th>
            </tr>
          </thead>
          <tbody>
            {r.items.map((it) => (
              <tr key={it.materialId} data-testid="item-row">
                <td data-label="" className={styles.code}>
                  <div className="flex items-center gap-2 text-left max-md:flex-col max-md:gap-0.5 max-md:text-xs md:gap-3">
                    <MaterialThumbnail className="max-md:size-8" src={imageById.get(it.materialId)} />
                    <span className="whitespace-nowrap">{it.materialCode ?? COMMON_TEXT.unavailable}</span>
                  </div>
                </td>
                <td className={styles.material} data-label={COMMON_TEXT.material}>
                  <span className="font-semibold">{it.materialName}</span>
                  {it.model && <span className="block text-sm text-muted md:ml-2 md:inline"> {it.model}</span>}
                </td>
                <td className={cn("num", styles.quantity)} data-label={REQUISITIONS_TEXT.disbursedQty} data-testid="issued-qty">
                  {it.issuedQty === null ? <span className="text-muted">{REQUISITIONS_TEXT.awaitingAcknowledgment}</span> : it.issuedQty}
                </td>
                <td className={cn("whitespace-nowrap", styles.unit)} data-label={COMMON_TEXT.unit}>{it.unit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </RequestDetailLayout>

      <ConfirmModal
        open={pickupOpen}
        title={DELIVERIES_TEXT.switchToPickupConfirm}
        message={DELIVERIES_TEXT.switchToPickupDescription}
        confirmLabel={DELIVERIES_TEXT.pickupOfferPickup}
        loading={pickup.isPending}
        onConfirm={() => pickup.mutate()}
        onCancel={() => setPickupOpen(false)}
      />
      <ConfirmModal
        open={confirmOpen}
        title={REQUISITIONS_TEXT.cancelConfirmationTitle}
        message={REQUISITIONS_TEXT.cancelConfirmationBody(r.number)}
        confirmLabel={REQUISITIONS_TEXT.confirmCancellation}
        tone="danger"
        loading={cancel.isPending}
        onConfirm={() => cancel.mutate()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
