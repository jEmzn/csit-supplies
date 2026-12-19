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
import { DELIVERY_SLOT_LABEL, FULFILLMENT_METHOD_LABEL, HANDOVER_PREFERENCE_LABEL } from "@/constants/status-labels";
import { Button } from "@/components/ui/shadcn/button";
import { TableViewport } from "@/components/patterns/TableViewport";
import { CardSection, DetailList, PageBackLink } from "@/components/patterns/PageSections";
import { Alert } from "@/components/ui/shadcn/alert";
import { EmptyState } from "@/components/patterns/AsyncState";
import { RequisitionTypeFields, useRequisitionRooms } from "./RequisitionTypeFields";
import { ReviewMaterialRow } from "./ReviewMaterialRow";
import { FulfillmentFields } from "./FulfillmentFields";

const REVIEW_MATERIALS_KEY = ["materials", "review"] as const;
const STOCK_REFRESH_MS = 10_000;

function MissingReviewValue({ message }: { message: string }) {
  return (
    <span role="img" aria-label={message} title={message} className="inline-flex size-6 items-center justify-center rounded-full bg-warning-50 align-middle text-warning-700">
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
  const rooms = useRequisitionRooms(header.type === "ROOM_ACTIVITY" && typeof header.room === "number" && lines.length > 0);
  const location = header.room === OTHER_LOCATION ? header.otherLocation.trim() : rooms.data?.find((room) => room.id === header.room)?.name;
  // delivery goes to the usage place (locked to the requisition type / location above)
  const deliveryLocation = header.type === "ROOM_ACTIVITY" ? location : undefined;
  const headerFields = useRef<HTMLFieldSetElement>(null);
  const fulfillmentFields = useRef<HTMLFieldSetElement>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);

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
  const fulfillmentErrors = validateFulfillment(fulfillment, header);
  const hasShortage = reviewLines.some(({ line, available }) => line.qty > available);

  const submit = useMutation({
    mutationFn: () => api.createRequisition({ ...buildCreateRequisitionBody(header, lines), ...buildFulfillment(fulfillment) }),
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

  /** OFFICIAL has no usage place to deliver to, so choosing it falls back to "มารับเอง". */
  function changeHeader(patch: Partial<typeof header>) {
    draft.setHeader(patch);
    if (patch.type === "OFFICIAL" && isDelivery) draft.setFulfillment({ ...fulfillment, method: "PICKUP" });
  }

  function confirmSubmit() {
    setSubmitAttempted(true);
    if (Object.keys(headerErrors).length > 0) {
      headerFields.current?.focus();
      return;
    }
    if (Object.keys(fulfillmentErrors).length > 0) {
      fulfillmentFields.current?.focus();
      return;
    }
    submit.mutate();
  }

  const reviewHeading = (
    <header className="flex shrink-0 items-center gap-2">
      <PageBackLink href="/requisitions/new" label={REQUISITIONS_TEXT.returnToMaterials} testId="review-edit" />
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

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4 md:min-h-0">
      {reviewHeading}

      <div className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4 md:min-h-0">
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

        <div className="grid min-w-0 gap-3 sm:gap-4 md:min-h-0 md:flex-1 md:grid-cols-[minmax(0,1fr)_clamp(16rem,27%,21rem)] md:grid-rows-[minmax(0,1fr)]">
          <CardSection title={REQUISITIONS_TEXT.materialListWithCount(lines.length)} className="flex min-w-0 flex-col gap-0 p-3 sm:p-4 md:min-h-0">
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
          </CardSection>

          <div className="contents md:flex md:min-h-0 md:min-w-0 md:flex-col md:gap-3" data-testid="review-sidebar">
            <div className="grid min-w-0 gap-3 md:min-h-0 md:overflow-y-auto md:p-0.5">
              <CardSection title={COMMON_TEXT.requisitionType} className="min-w-0 p-3 sm:p-4">
                <fieldset ref={headerFields} disabled={submit.isPending} tabIndex={-1} className="min-w-0" data-testid="requisition-type-fields">
                  <RequisitionTypeFields asCards header={header} errors={submitAttempted ? headerErrors : {}} onChange={changeHeader} />
                </fieldset>
              </CardSection>

              <CardSection title={DELIVERIES_TEXT.fulfillmentTitle} className="min-w-0 p-3 sm:p-4">
                <fieldset ref={fulfillmentFields} disabled={submit.isPending} tabIndex={-1} className="min-w-0">
                  <FulfillmentFields value={fulfillment} header={header} usageLocation={deliveryLocation} errors={submitAttempted ? fulfillmentErrors : {}} onChange={draft.setFulfillment} />
                </fieldset>
              </CardSection>

              <CardSection title={REQUISITIONS_TEXT.reviewSummary} className="min-w-0 p-3">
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
                            value: deliveryLocation || <MissingReviewValue message={DELIVERIES_TEXT.deliveryPlaceNotChosen} />,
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
                            label: DELIVERIES_TEXT.handoverPreference,
                            value: HANDOVER_PREFERENCE_LABEL[fulfillment.handoverPreference],
                            testId: "review-delivery-handover",
                          },
                        ]
                      : []),
                    { label: REQUISITIONS_TEXT.itemCount, value: lines.length, testId: "review-item-count" },
                    { label: REQUISITIONS_TEXT.totalQuantity, value: REQUISITIONS_TEXT.totalUnits(cartTotalQty(lines)), testId: "review-total-quantity" },
                  ]}
                />
              </CardSection>
            </div>

            <div className="shrink-0 max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-(--app-page-gutter) max-md:border-t max-md:border-line max-md:bg-canvas max-md:px-(--app-page-gutter) max-md:py-2 md:mt-auto">
              <Button
                variant="accent"
                className="w-full"
                onClick={confirmSubmit}
                loading={submit.isPending}
                disabled={!header.type || Boolean(itemsError) || hasShortage}
                data-testid="review-submit"
              >
                {REQUISITIONS_TEXT.confirmSubmit}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
