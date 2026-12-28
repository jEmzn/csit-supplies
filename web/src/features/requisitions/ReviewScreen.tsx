"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
import { buildFulfillment, formatDeliveryEta, MINUTE_MS, resolveDeliveryRoom, validateFulfillment } from "@/lib/fulfillment";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { FULFILLMENT_METHOD_LABEL, HANDOVER_METHOD_LABEL } from "@/constants/status-labels";
import { Button } from "@/components/ui/shadcn/button";
import { Card } from "@/components/ui/shadcn/card";
import { DetailList, PageBackLink } from "@/components/patterns/PageSections";
import { Alert } from "@/components/ui/shadcn/alert";
import { EmptyState } from "@/components/patterns/AsyncState";
import { RequisitionTypeFields, useRequisitionRooms } from "./RequisitionTypeFields";
import { ReviewMaterialRow } from "./ReviewMaterialRow";
import { FulfillmentFields } from "./FulfillmentFields";
import { RequesterSignatureField } from "./RequesterSignatureField";
import styles from "./review-materials.module.css";

const REVIEW_MATERIALS_KEY = ["materials", "review"] as const;
const STOCK_REFRESH_MS = 10_000;
const DELIVERY_AVAILABILITY_KEY = ["delivery-availability"] as const;
const currentMinute = () => Math.floor(Date.now() / MINUTE_MS);

function MissingReviewValue({ message, testId }: { message: string; testId?: string }) {
  return (
    <span role="img" aria-label={message} title={message} data-testid={testId} className="inline-flex size-6 items-center justify-center rounded-full bg-warning-50 align-middle text-warning-700">
      <TriangleAlert aria-hidden className="size-4" />
    </span>
  );
}

function ReviewStepHeading({ step, title, id }: { step: number; title: string; id?: string }) {
  return (
    <h2 id={id} className="mb-1.5 flex w-full items-center gap-2 rounded-card bg-primary px-2.5 py-1.5 text-base font-bold text-primary-foreground">
      <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-foreground text-xs text-primary">{step}</span>
      {title}
    </h2>
  );
}

/** S-03 ตรวจทานใบเบิกวัสดุก่อนส่ง */
export function ReviewScreen() {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const draft = useDraft();
  const { header, lines, fulfillment: fulfillmentDraft } = draft;
  const fulfillment = { ...fulfillmentDraft, room: resolveDeliveryRoom(fulfillmentDraft.room, header) };
  const isDelivery = fulfillment.method === "DELIVERY";
  const isAdvance = fulfillment.schedule === "ADVANCE";
  const availability = useQuery({
    queryKey: DELIVERY_AVAILABILITY_KEY,
    queryFn: api.deliveryAvailability,
    enabled: lines.length > 0,
    refetchInterval: 10_000,
    retry: false,
  });
  const normalAvailable = !availability.isError && (availability.data?.onlineCount ?? 0) > 0;
  const deliveryUnavailable = isDelivery && !isAdvance && !normalAvailable;
  const rooms = useRequisitionRooms(lines.length > 0 && ((header.type === "ROOM_ACTIVITY" && typeof header.room === "number") || (isDelivery && typeof fulfillment.room === "number")));
  const roomName = (id: unknown) => rooms.data?.find((room) => room.id === id)?.name;
  const location = header.room === OTHER_LOCATION ? header.otherLocation.trim() : roomName(header.room);
  const deliveryRoom = rooms.data?.find((room) => room.id === fulfillment.room);
  const deliveryLocation = deliveryRoom?.name;
  const [nowMinute, setNowMinute] = useState(currentMinute);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMinute(currentMinute()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  let normalEstimate: string = DELIVERIES_TEXT.deliveryTimePending;
  if (fulfillment.room === null) normalEstimate = DELIVERIES_TEXT.chooseRoomForDeliveryTime;
  else if (deliveryRoom?.normalDeliveryMinutes) {
    const minutes = deliveryRoom.normalDeliveryMinutes;
    normalEstimate = formatDeliveryEta(minutes, new Date((nowMinute + minutes) * MINUTE_MS), new Date(nowMinute * MINUTE_MS));
  } else if (rooms.isLoading) normalEstimate = DELIVERIES_TEXT.deliveryTimeLoading;
  else if (rooms.isError) normalEstimate = DELIVERIES_TEXT.deliveryTimeUnavailable;
  const headerFields = useRef<HTMLFieldSetElement>(null);
  const fulfillmentFields = useRef<HTMLFieldSetElement>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [signature, setSignature] = useState<File | null>(null);
  const [revealedMaterial, setRevealedMaterial] = useState<number | null>(null);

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
  const deliveryTimeError = fulfillmentErrors.startTime || fulfillmentErrors.endTime;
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
        if (isDelivery && !isAdvance) void queryClient.invalidateQueries({ queryKey: DELIVERY_AVAILABILITY_KEY });
        setServerErrors([errorMessage(err)]);
      }
    },
  });

  function confirmSubmit() {
    if (!signature || itemsError || hasShortage || deliveryUnavailable || submit.isPending) return;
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
    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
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

      <div className="grid min-w-0 items-start gap-2.5 lg:grid-cols-2">
        <Card role="region" aria-labelledby="review-materials-title" className="min-w-0 gap-2 p-2 sm:p-3">
          {materialsHeading}
          <div role="region" aria-label={REQUISITIONS_TEXT.requestedMaterials}>
            <table role="table" className={styles.table} data-testid="review-table">
              <colgroup className="max-md:hidden">
                <col className="w-28 xl:w-32" />
                <col />
                <col className="w-28" />
                <col className="w-12 xl:w-16" />
                <col className="w-10 xl:w-11" />
              </colgroup>
              <thead role="rowgroup">
                <tr>
                  <th scope="col">{COMMON_TEXT.code}</th>
                  <th scope="col">{COMMON_TEXT.materialName}</th>
                  <th scope="col">{REQUISITIONS_TEXT.requestedQuantity}</th>
                  <th scope="col">{COMMON_TEXT.unit}</th>
                  <th scope="col"><span className="sr-only">{REQUISITIONS_TEXT.removeReviewItem}</span></th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {reviewLines.map(({ line, available, imageUrl }) => (
                  <ReviewMaterialRow
                    key={line.materialId}
                    line={line}
                    available={available}
                    imageUrl={imageUrl}
                    disabled={submit.isPending}
                    removeRevealed={revealedMaterial === line.materialId}
                    onRevealRemove={(revealed) => setRevealedMaterial(revealed ? line.materialId : null)}
                    onQuantityChange={(quantity) => {
                      setServerErrors([]);
                      if (quantity === 0) {
                        setRevealedMaterial(null);
                        draft.remove(line.materialId);
                      } else {
                        draft.setQty(line.materialId, quantity, available);
                      }
                    }}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="min-w-0 px-1 sm:px-2 [&_[data-slot=field]]:gap-0.5 [&_:is([data-slot=input],[data-slot=select-trigger],[data-slot=textarea],button[data-date-picker]):not([aria-invalid=true]):hover]:border-line">
          <div className="min-w-0" data-testid="review-sidebar">
            <section className="min-w-0 pt-1 pb-2">
              <ReviewStepHeading step={1} title={COMMON_TEXT.requisitionType} />
              <fieldset ref={headerFields} disabled={submit.isPending} tabIndex={-1} className="min-w-0" data-testid="requisition-type-fields">
                <RequisitionTypeFields asTabs header={header} errors={submitAttempted ? headerErrors : {}} onChange={draft.setHeader} />
              </fieldset>
            </section>

            <section className="min-w-0 py-2">
              <ReviewStepHeading step={2} title={DELIVERIES_TEXT.fulfillmentTitle} />
              <fieldset ref={fulfillmentFields} disabled={submit.isPending} tabIndex={-1} className="min-w-0">
                <FulfillmentFields value={fulfillmentDraft} room={fulfillment.room} normalEstimate={normalEstimate} normalAvailable={normalAvailable} errors={submitAttempted ? fulfillmentErrors : {}} onChange={draft.setFulfillment} />
              </fieldset>
            </section>

            <section className="min-w-0 py-2">
              <ReviewStepHeading step={3} title={REQUISITIONS_TEXT.requesterSignature} />
              <RequesterSignatureField disabled={submit.isPending} onChange={setSignature} />
            </section>
          </div>

          <section aria-labelledby="review-summary-title" className="min-w-0 py-2">
            <ReviewStepHeading step={4} title={REQUISITIONS_TEXT.reviewSummary} id="review-summary-title" />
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
                        label: DELIVERIES_TEXT.deliverySchedule,
                        value: isAdvance ? DELIVERIES_TEXT.advanceDelivery : DELIVERIES_TEXT.normalDelivery,
                        testId: "review-delivery-schedule",
                      },
                      ...(isAdvance ? [{
                        label: DELIVERIES_TEXT.deliveryDate,
                        value: fulfillment.date && !fulfillmentErrors.date
                          ? formatThaiDate(fulfillment.date)
                          : <MissingReviewValue message={fulfillmentErrors.date ?? DELIVERIES_TEXT.deliveryDateRequired} />,
                        testId: "review-delivery-date",
                      }] : []),
                      {
                        label: isAdvance ? DELIVERIES_TEXT.deliveryTime : DELIVERIES_TEXT.deliveryEstimate,
                        value: isAdvance
                          ? deliveryTimeError
                            ? <MissingReviewValue message={deliveryTimeError} />
                            : DELIVERIES_TEXT.timeRange(fulfillment.startTime, fulfillment.endTime)
                          : normalEstimate,
                        testId: "review-delivery-time",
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
              disabled={!signature || !header.type || Boolean(itemsError) || hasShortage || deliveryUnavailable}
              data-testid="review-submit"
            >
              {REQUISITIONS_TEXT.confirmSubmit}
            </Button>
          </section>
        </div>
      </div>
    </div>
  );
}
