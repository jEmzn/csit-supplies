"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import { requisitionStatusText } from "@/lib/labels";
import { deliveryInfoItems } from "@/features/deliveries/DeliveryParts";
import { DeliveryPhotos } from "@/features/deliveries/DeliveryPhotos";
import { REQUESTER_STATUS_PATH } from "@/lib/nav";
import { Button } from "@/components/ui/shadcn/button";
import { MaterialThumbnail } from "@/components/patterns/MaterialThumbnail";
import { RequestDetailFallback, RequestDetailLayout } from "@/components/patterns/RequestDetailLayout";
import { Alert } from "@/components/ui/shadcn/alert";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { PickupPointsNote } from "@/features/points/PickupPointsNote";
import { RECEIPT_TEXT, SUPPLY_REVIEW_TEXT } from "@/constants/supply-reviews";
import { MY_SUPPLY_REVIEWS_KEY, MySupplyReviewCell } from "@/features/supply-reviews/MySupplyReviewCell";
import { MyCourierReview } from "@/features/courier-reviews/CourierReviews";
import { requisitionInfoItems, RequisitionTimeline } from "./RequisitionParts";

const back = { href: REQUESTER_STATUS_PATH, label: REQUISITIONS_TEXT.backToMyRequisitions };

/** S-04 รายละเอียดใบเบิกวัสดุของฉัน: timeline, ขอ/จ่ายจริง, ปุ่มยกเลิก (เฉพาะ PENDING) */
export function MyRequisitionDetailScreen() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const q = useQuery({ queryKey: ["requisitions", "detail", id], queryFn: () => api.requisition(id), enabled: Number.isFinite(id) });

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

  const confirmReceipt = useMutation({
    mutationFn: () => api.confirmReceipt(id),
    onSuccess: (r) => {
      setReceiptOpen(false);
      setNotice(null);
      queryClient.setQueryData(["requisitions", "detail", id], r);
      void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
      void queryClient.invalidateQueries({ queryKey: ["points"] });
    },
    onError: (err) => {
      setReceiptOpen(false);
      setNotice(errorMessage(err));
      if (err instanceof ApiError && err.status === 409) {
        void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
      }
    },
  });

  const received = q.data?.status === "RECEIVED" || q.data?.status === "DELIVERED";
  const reviews = useQuery({ queryKey: MY_SUPPLY_REVIEWS_KEY, queryFn: api.mySupplyReviews, enabled: received });

  if (q.isError || !q.data) {
    return (
      <RequestDetailFallback title={REQUISITIONS_TEXT.requisitionInfo} back={back}>
        {q.isLoading ? <LoadingState /> : <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      </RequestDetailFallback>
    );
  }
  const r = q.data;
  const imageById = new Map(materials.data?.map((material) => [material.id, material.imageUrl]));
  const requestedTotal = r.items.reduce((total, item) => total + item.requestedQty, 0);
  const issuedTotal = r.items.length > 0 && r.items.every((item) => item.issuedQty !== null)
    ? r.items.reduce((total, item) => total + (item.issuedQty ?? 0), 0)
    : null;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4 lg:min-h-0">
      <RequestDetailLayout
        heading={{
          title: REQUISITIONS_TEXT.requisitionInfo,
          back,
        }}
        status={{ code: r.status, label: requisitionStatusText(r.status, r.fulfillmentMethod) }}
        info={[
          ...requisitionInfoItems(r, { compact: true }),
          { label: REQUISITIONS_TEXT.itemCount, value: r.items.length, testId: "req-item-count" },
          { label: REQUISITIONS_TEXT.requestedQty, value: REQUISITIONS_TEXT.totalUnits(requestedTotal), testId: "req-requested-total" },
          ...(issuedTotal === null ? [] : [{ label: REQUISITIONS_TEXT.issuedQty, value: REQUISITIONS_TEXT.totalUnits(issuedTotal), testId: "req-issued-total" }]),
          ...(r.delivery ? deliveryInfoItems(r.delivery).map((item) => ({ ...item, className: "col-span-full" })) : []),
        ]}
        tracking={
          <>
            <RequisitionTimeline requisition={r} />
            {r.receipt?.pointsResult && <PickupPointsNote result={r.receipt.pointsResult} />}
            {r.delivery && r.delivery.photos.length > 0 && <div className="mt-3"><DeliveryPhotos photos={r.delivery.photos} /></div>}
            {notice && <Alert variant="destructive" className="mt-3" data-testid="cancel-notice">{notice}</Alert>}
          </>
        }
        trackingAction={r.status === "PENDING" ? (
          <Button variant="destructive" size="sm" className="ml-auto" onClick={() => setConfirmOpen(true)} data-testid="cancel-requisition">
            {REQUISITIONS_TEXT.cancelRequisition}
          </Button>
        ) : r.status === "DELIVERED" && r.delivery?.courier ? (
          <MyCourierReview requisitionId={r.id} courierName={r.delivery.courier.name} />
        ) : r.status === "PREPARED" && r.receipt && !r.receipt.requesterConfirmedAt && (
          <Button variant="accent" size="sm" className="ml-auto" onClick={() => setReceiptOpen(true)} data-testid="confirm-receipt">
            {RECEIPT_TEXT.requesterAction}
          </Button>
        )}
        itemsLabel={REQUISITIONS_TEXT.requisitionItems}
      >
        <table className="rtable md:text-sm md:[&_td]:py-2 md:[&_th]:py-2" data-testid="items-table">
          <thead>
            <tr>
              <th className="w-px">{COMMON_TEXT.code}</th>
              <th>{COMMON_TEXT.material}</th>
              <th className="num w-px">{REQUISITIONS_TEXT.requestedQty}</th>
              <th className="num w-px">{REQUISITIONS_TEXT.issuedQty}</th>
              <th className="w-px">{COMMON_TEXT.unit}</th>
              {received && <th className="w-px">{SUPPLY_REVIEW_TEXT.title}</th>}
            </tr>
          </thead>
          <tbody>
            {r.items.map((it) => (
              <tr key={it.materialId} data-testid="item-row">
                <td data-label="">
                  <div className="flex items-center gap-2 text-left md:gap-3">
                    <MaterialThumbnail src={imageById.get(it.materialId)} />
                    <span className="whitespace-nowrap">{it.materialCode ?? COMMON_TEXT.unavailable}</span>
                  </div>
                </td>
                <td data-label={COMMON_TEXT.material}>
                  <span className="font-semibold">{it.materialName}</span>
                  {it.model && <span className="block text-sm text-muted md:ml-2 md:inline"> {it.model}</span>}
                </td>
                <td className="num" data-label={REQUISITIONS_TEXT.requestedQty} data-testid="requested-qty">
                  {it.requestedQty}
                </td>
                <td className="num" data-label={REQUISITIONS_TEXT.issuedQty} data-testid="issued-qty">
                  {it.issuedQty === null ? <span className="text-muted">{REQUISITIONS_TEXT.awaitingAcknowledgment}</span> : it.issuedQty}
                </td>
                <td className="whitespace-nowrap" data-label={COMMON_TEXT.unit}>{it.unit}</td>
                {received && (
                  <td className="whitespace-nowrap" data-label={SUPPLY_REVIEW_TEXT.title}>
                    <MySupplyReviewCell item={it} reviews={reviews} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </RequestDetailLayout>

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
      <ConfirmModal
        open={receiptOpen}
        title={RECEIPT_TEXT.requesterConfirmTitle}
        message={RECEIPT_TEXT.requesterConfirmBody(r.number)}
        confirmLabel={RECEIPT_TEXT.confirm}
        loading={confirmReceipt.isPending}
        onConfirm={() => confirmReceipt.mutate()}
        onCancel={() => setReceiptOpen(false)}
      />
    </div>
  );
}
