"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { Material } from "@/api/types";
import { useAuth } from "@/providers/AuthProvider";
import { useDraft } from "@/providers/DraftProvider";
import { useToast } from "@/providers/ToastProvider";
import { buildCreateRequisitionBody, cartTotalQty, OTHER_LOCATION, validateRequisitionDraft } from "@/lib/cart";
import { requisitionTypeLabel } from "@/lib/labels";
import { formatThaiDate } from "@/lib/date";
import { buildFulfillment, validateFulfillment } from "@/lib/fulfillment";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { DELIVERY_SLOT_LABEL, FULFILLMENT_METHOD_LABEL, HANDOVER_METHOD_LABEL } from "@/constants/status-labels";
import { Button } from "@/components/ui/shadcn/button";
import { Card } from "@/components/ui/shadcn/card";
import { TableViewport } from "@/components/patterns/TableViewport";
import { CardSection, DetailList, PageBackLink } from "@/components/patterns/PageSections";
import { Alert } from "@/components/ui/shadcn/alert";
import { EmptyState } from "@/components/patterns/AsyncState";
import { RequisitionTypeFields, useRequisitionRooms } from "./RequisitionTypeFields";
import { ReviewMaterialRow } from "./ReviewMaterialRow";
import { FulfillmentFields } from "./FulfillmentFields";
import { RequesterSignatureField } from "./RequesterSignatureField";

const REVIEW_MATERIALS_KEY = ["materials", "review"] as const;
const STOCK_REFRESH_MS = 10_000;

function MissingReviewValue({ message, testId }: { message: string; testId?: string }) {
  return (
    <span role="img" aria-label={message} title={message} data-testid={testId} className="inline-flex size-6 items-center justify-center rounded-full bg-warning-50 align-middle text-warning-700">
      <TriangleAlert aria-hidden className="size-4" />
    </span>
  );
}

/** S-03 ตรวจทานใบเบิกวัสดุก่อนส่ง */
export function ReviewScreen() {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const draft = useDraft();
  const { header, lines, fulfillment } = draft;
  const isDelivery = fulfillment.method === "DELIVERY";
  const rooms = useRequisitionRooms(lines.length > 0 && ((header.type === "ROOM_ACTIVITY" && typeof header.room === "number") || (isDelivery && typeof fulfillment.room === "number")));
  const roomName = (id: unknown) => rooms.data?.find((room) => room.id === id)?.name;
  const location = header.room === OTHER_LOCATION ? header.otherLocation.trim() : roomName(header.room);
  const deliveryLocation = fulfillment.room === OTHER_LOCATION ? fulfillment.otherLocation.trim() : roomName(fulfillment.room);
  const headerFields = useRef<HTMLFieldSetElement>(null);
  const fulfillmentFields = useRef<HTMLFieldSetElement>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [signature, setSignature] = useState<File | null>(null);

  const [serverErrors, setServerErrors] = useState<string[]>([]);

  const stock = useQuery({
    queryKey: REVIEW_MATERIALS_KEY,
    queryFn: api.allMaterials,
    enabled: lines.length > 0,
    staleTime: 0,
    refetchInterval: STOCK_REFRESH_MS,
    refetchOnWindowFocus: true,
  });
  const materialById = new Map(stock.data?.map((material) => [material.id, material]));
  const reviewLines = lines.map((line) => {
    const material = materialById.get(line.materialId);
    return {
      line,
      available: Math.max(0, stock.data ? material?.available ?? 0 : line.available),
      imageUrl: material ? material.imageUrl : line.imageUrl,
    };
  });

  const { items: itemsError, ...headerErrors } = validateRequisitionDraft(header, lines);
  const fulfillmentErrors = validateFulfillment(fulfillment);
  const hasShortage = reviewLines.some(({ line, available }) => line.qty > available);

  const submit = useMutation({
    mutationFn: (file: File) => api.createRequisition({ ...buildCreateRequisitionBody(header, lines), ...buildFulfillment(fulfillment) }, file),
    onSuccess: (req) => {
      draft.clear();
      toast.success(REQUISITIONS_TEXT.submissionSuccess(req.number));
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
      void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
      router.push(`/requisitions/${req.id}`);
    },
    onError: async (err) => {
      setServerErrors([]);
      if (err instanceof ApiError && err.status === 409 && err.code === "INSUFFICIENT_AVAILABLE" && err.items.length > 0) {
        await queryClient.cancelQueries({ queryKey: REVIEW_MATERIALS_KEY });
        const availableById = new Map(err.items.map((item) => [item.materialId, item.available]));
        queryClient.setQueryData<Material[]>(REVIEW_MATERIALS_KEY, (previous) => previous?.map((material) => {
          const available = availableById.get(material.id);
          return available === undefined ? material : { ...material, available };
        }));
        draft.refresh(err.items);
        void queryClient.invalidateQueries({ queryKey: ["materials"], refetchType: "none" });
      } else if (err instanceof ApiError && err.status === 400) {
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

  function confirmSubmit() {
    if (!signature || itemsError || hasShortage || submit.isPending) return;
    setSubmitAttempted(true);
    if (Object.keys(headerErrors).length > 0) {
      headerFields.current?.focus();
      return;
    }
    if (Object.keys(fulfillmentErrors).length > 0) {
      fulfillmentFields.current?.focus();
      return;
    }
    submit.mutate(signature);
  }

  const materialsHeading = (
    <div className="flex shrink-0 items-center gap-2">
      <PageBackLink href="/requisitions/new" label={REQUISITIONS_TEXT.returnToMaterials} testId="review-edit" />
      <h1 id="review-materials-title" className="text-base font-semibold text-primary sm:text-lg" data-testid="page-title">{COMMON_TEXT.materialList}</h1>
      {lines.length > 0 && <span className="text-sm text-muted">{lines.length}{COMMON_TEXT.itemCountSuffix}</span>}
    </div>
  );

  if (lines.length === 0) {
    return (
      <Card role="region" aria-labelledby="review-materials-title" className="min-w-0 gap-2 p-2 sm:p-3">
        {materialsHeading}
        <EmptyState
          title={REQUISITIONS_TEXT.emptyReview}
          description={REQUISITIONS_TEXT.emptyReviewDetails}
          testId="review-empty"
        />
      </Card>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2.5 md:min-h-0">
      {itemsError && (
        <Alert variant="destructive" data-testid="review-local-errors">
          {REQUISITIONS_TEXT.incompleteDraft(itemsError)}{" "}
          <Link href="/requisitions/new" className="font-semibold underline">
            {REQUISITIONS_TEXT.returnToEdit}
          </Link>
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

      <div className="grid min-w-0 gap-2.5 md:min-h-0 md:flex-1 md:grid-cols-[minmax(0,1fr)_clamp(16rem,27%,21rem)] md:grid-rows-[minmax(0,1fr)]">
        <Card role="region" aria-labelledby="review-materials-title" className="min-w-0 gap-2 p-2 sm:p-3 md:min-h-0">
          {materialsHeading}
          <TableViewport label={REQUISITIONS_TEXT.requestedMaterials} className="min-h-0 overscroll-auto max-md:flex-none max-md:overflow-visible">
            <table className="rtable md:[&_td]:align-middle" data-testid="review-table">
              <thead>
                <tr>
                  <th>{COMMON_TEXT.code}</th>
                  <th>{COMMON_TEXT.materialName}</th>
                  <th className="num">{REQUISITIONS_TEXT.requestedQuantity}</th>
                  <th>{COMMON_TEXT.unit}</th>
                  <th scope="col" className="w-12"><span className="sr-only">{REQUISITIONS_TEXT.removeReviewItem}</span></th>
                </tr>
              </thead>
              <tbody>
                {reviewLines.map(({ line, available, imageUrl }) => (
                  <ReviewMaterialRow
                    key={line.materialId}
                    line={line}
                    available={available}
                    imageUrl={imageUrl}
                    disabled={submit.isPending}
                    onQuantityChange={(quantity) => {
                      setServerErrors([]);
                      if (quantity === 0) draft.remove(line.materialId);
                      else draft.setQty(line.materialId, quantity, available);
                    }}
                  />
                ))}
              </tbody>
            </table>
          </TableViewport>
        </Card>

        <div className="min-w-0 space-y-2.5 md:min-h-0 md:overflow-y-auto md:p-0.5" data-testid="review-sidebar">
          <CardSection title={COMMON_TEXT.requisitionType} className="min-w-0 p-3 sm:p-3 [&_[data-slot=card-header]]:mb-2">
            <fieldset ref={headerFields} disabled={submit.isPending} tabIndex={-1} className="min-w-0" data-testid="requisition-type-fields">
              <RequisitionTypeFields asCards header={header} errors={submitAttempted ? headerErrors : {}} onChange={draft.setHeader} />
            </fieldset>
          </CardSection>

          <CardSection title={DELIVERIES_TEXT.fulfillmentTitle} className="min-w-0 p-3 sm:p-3 [&_[data-slot=card-header]]:mb-2">
            <fieldset ref={fulfillmentFields} disabled={submit.isPending} tabIndex={-1} className="min-w-0">
              <FulfillmentFields value={fulfillment} header={header} errors={submitAttempted ? fulfillmentErrors : {}} onChange={draft.setFulfillment} />
            </fieldset>
          </CardSection>

          <CardSection title={REQUISITIONS_TEXT.requesterSignature} className="min-w-0 p-3 sm:p-3 [&_[data-slot=card-header]]:mb-2">
            <RequesterSignatureField disabled={submit.isPending} onChange={setSignature} />
          </CardSection>

          <CardSection title={REQUISITIONS_TEXT.reviewSummary} className="min-w-0 p-3 sm:p-3 [&_[data-slot=card-header]]:mb-2">
            <DetailList
              className="gap-2 sm:grid-cols-1 [&>div]:grid [&>div]:grid-cols-[auto_minmax(0,1fr)] [&>div]:gap-3 [&_dd]:text-end [&_dd]:text-sm [&_dd]:wrap-break-word"
              items={[
                {
                  label: REQUISITIONS_TEXT.requesterName,
                  value: user?.name?.trim() || <MissingReviewValue message={REQUISITIONS_TEXT.missingRequester} />,
                  testId: "review-requester",
                },
                {
                  label: COMMON_TEXT.requisitionType,
                  value: header.type ? requisitionTypeLabel(header.type) : <MissingReviewValue message={REQUISITIONS_TEXT.typeRequired} />,
                  testId: "review-type",
                },
                ...(header.type === "ROOM_ACTIVITY"
                  ? [{
                      label: REQUISITIONS_TEXT.roomToUse,
                      value: location || <MissingReviewValue message={header.room === OTHER_LOCATION ? REQUISITIONS_TEXT.locationRequired : REQUISITIONS_TEXT.roomRequired} />,
                      testId: "review-location",
                    }]
                  : []),
                { label: DELIVERIES_TEXT.fulfillmentMethod, value: FULFILLMENT_METHOD_LABEL[fulfillment.method], testId: "review-fulfillment" },
                ...(isDelivery
                  ? [
                      {
                        label: DELIVERIES_TEXT.deliveryPlace,
                        value: deliveryLocation || <MissingReviewValue message={DELIVERIES_TEXT.deliveryPlaceRequired} />,
                        testId: "review-delivery-location",
                      },
                      {
                        label: DELIVERIES_TEXT.deliveryDate,
                        value: fulfillment.date
                          ? `${formatThaiDate(fulfillment.date)} (${DELIVERY_SLOT_LABEL[fulfillment.slot]})`
                          : <MissingReviewValue message={DELIVERIES_TEXT.deliveryDateRequired} />,
                        testId: "review-delivery-date",
                      },
                      {
                        label: DELIVERIES_TEXT.handoverMethod,
                        value: HANDOVER_METHOD_LABEL[fulfillment.handoverMethod],
                        testId: "review-delivery-handover",
                      },
                    ]
                  : []),
                { label: REQUISITIONS_TEXT.itemCount, value: lines.length, testId: "review-item-count" },
                { label: REQUISITIONS_TEXT.totalQuantity, value: REQUISITIONS_TEXT.totalUnits(cartTotalQty(lines)), testId: "review-total-quantity" },
                {
                  label: REQUISITIONS_TEXT.requesterSignature,
                  value: signature ? REQUISITIONS_TEXT.requesterSignatureReady : (
                    <MissingReviewValue message={REQUISITIONS_TEXT.requesterSignatureRequired} testId="review-signature-warning" />
                  ),
                },
              ]}
            />
            <Button
              variant="accent"
              className="mt-2 w-full"
              onClick={confirmSubmit}
              loading={submit.isPending}
              disabled={!signature || !header.type || Boolean(itemsError) || hasShortage}
              data-testid="review-submit"
            >
              {REQUISITIONS_TEXT.confirmSubmit}
            </Button>
          </CardSection>
        </div>
      </div>
    </div>
  );
}
