"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PackageCheck, Truck, Undo2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { api, type DeliverRequest } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { Requisition } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { CardSection, PageBackLink } from "@/components/patterns/PageSections";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { formatThaiDate, todayBangkok } from "@/lib/date";
import { COURIER_DELIVERIES_PATH } from "@/lib/nav";
import { useToast } from "@/providers/ToastProvider";
import { RequisitionTimeline } from "@/features/requisitions/RequisitionParts";
import { DeliverForm } from "./DeliverForm";
import { DeliveryDetailsCard } from "./DeliveryParts";
import { DeliveryPhotos } from "./DeliveryPhotos";

type Action = "accept" | "release" | "start";

const ACTIONS: Record<Action, {
  call: (id: number) => Promise<Requisition>;
  title: string;
  body: (number: string) => string;
  toast: (number: string) => string;
}> = {
  accept: { call: api.acceptDelivery, title: DELIVERIES_TEXT.acceptConfirmTitle, body: DELIVERIES_TEXT.acceptConfirmBody, toast: DELIVERIES_TEXT.acceptedToast },
  release: { call: api.releaseDelivery, title: DELIVERIES_TEXT.releaseConfirmTitle, body: DELIVERIES_TEXT.releaseConfirmBody, toast: DELIVERIES_TEXT.releasedToast },
  start: { call: api.startDelivery, title: DELIVERIES_TEXT.startConfirmTitle, body: DELIVERIES_TEXT.startConfirmBody, toast: DELIVERIES_TEXT.startedToast },
};

/** Inner view: shows the action of the current step (UC-10 swimlane). */
export function CourierDeliveryBody({ requisition: r }: { requisition: Requisition }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const [confirm, setConfirm] = useState<Action | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const d = r.delivery!;
  const notYetDue = d.date > todayBangkok();

  const afterChange = (updated: Requisition | null) => {
    if (!updated) {
      void queryClient.invalidateQueries({ queryKey: ["deliveries"] });
      return;
    }
    // the response is the fresh job: refresh only the lists
    queryClient.setQueryData(["deliveries", "detail", r.id], updated);
    void queryClient.invalidateQueries({ queryKey: ["deliveries"], predicate: (query) => query.queryKey[1] !== "detail" });
  };
  const onError = (err: unknown) => {
    setConfirm(null);
    setNotice(errorMessage(err));
    // 409: someone else took the job / status moved on -> reload; 404: no longer visible to me
    if (err instanceof ApiError && err.status === 404) router.push(COURIER_DELIVERIES_PATH);
    else if (err instanceof ApiError && err.status === 409) afterChange(null);
  };

  const action = useMutation({
    mutationFn: (kind: Action) => ACTIONS[kind].call(r.id),
    onSuccess: (updated, kind) => {
      setConfirm(null);
      setNotice(null);
      toast.success(ACTIONS[kind].toast(r.number));
      afterChange(updated);
      // after releasing, the job is back in the queue and visible to everyone again
      if (kind === "release") router.push(COURIER_DELIVERIES_PATH);
    },
    onError,
  });

  const deliver = useMutation({
    mutationFn: (body: DeliverRequest) => api.confirmDelivery(r.id, body),
    onSuccess: (updated) => {
      setNotice(null);
      toast.success(DELIVERIES_TEXT.deliveredToast(r.number));
      afterChange(updated);
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 400) setNotice(err.details.map((x) => x.message).join(" · ") || err.message);
      else onError(err);
    },
  });

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4">
      <header className="flex shrink-0 flex-wrap items-center gap-2">
        <PageBackLink href={COURIER_DELIVERIES_PATH} label={DELIVERIES_TEXT.backToQueue} />
        <h1 className="text-base font-semibold text-primary sm:text-xl" data-testid="page-title">
          <span className="sr-only">{COMMON_TEXT.requisitionNumber} </span>
          <span data-testid="req-number">{r.number}</span>
        </h1>
        <StatusBadge status={r.status} fulfillmentMethod="DELIVERY" />
      </header>

      {notice && <Alert variant="destructive" data-testid="status-notice">{notice}</Alert>}

      <DeliveryDetailsCard delivery={d}>
        <p className="text-sm"><span className="text-muted">{DELIVERIES_TEXT.requester}: </span><span className="font-medium" data-testid="delivery-requester">{r.requester.name}</span></p>
        <DeliveryPhotos photos={d.photos} />
      </DeliveryDetailsCard>

      <CardSection title={DELIVERIES_TEXT.materialsToDeliver} className="p-3 sm:p-4">
        <ul className="divide-y divide-line text-sm" data-testid="delivery-items">
          {r.items.map((item) => (
            <li key={item.materialId} className="flex justify-between gap-3 py-2">
              <span className="min-w-0 wrap-break-word">{item.materialName}<span className="block text-muted">{item.materialCode}</span></span>
              <span className="whitespace-nowrap font-semibold">{item.issuedQty ?? item.requestedQty} {item.unit}</span>
            </li>
          ))}
        </ul>
      </CardSection>

      <CardSection className="p-3 sm:p-4">
        <RequisitionTimeline requisition={r} />
      </CardSection>

      {r.status === "OUT_FOR_DELIVERY" && (
        <CardSection title={DELIVERIES_TEXT.deliverFormTitle} className="p-3 sm:p-4">
          <DeliverForm preference={d.handoverPreference} submitting={deliver.isPending} onSubmit={(body) => deliver.mutate(body)} />
        </CardSection>
      )}

      {(r.status === "PREPARED" || r.status === "ASSIGNED") && (
        <div className="sticky bottom-0 z-10 -mx-(--app-page-gutter) mt-auto grid gap-2 border-t border-line bg-canvas px-(--app-page-gutter) py-2 md:static md:mx-0 md:flex md:border-0 md:bg-transparent md:p-0">
          {r.status === "PREPARED" && (
            <Button variant="accent" onClick={() => setConfirm("accept")} data-testid="accept-delivery"><PackageCheck aria-hidden />{DELIVERIES_TEXT.accept}</Button>
          )}
          {r.status === "ASSIGNED" && (
            <>
              <Button variant="accent" onClick={() => setConfirm("start")} disabled={notYetDue} data-testid="start-delivery"><Truck aria-hidden />{DELIVERIES_TEXT.start}</Button>
              <Button variant="outline" onClick={() => setConfirm("release")} data-testid="release-delivery"><Undo2 aria-hidden />{DELIVERIES_TEXT.release}</Button>
              {notYetDue && <p className="text-sm text-muted md:self-center" data-testid="not-yet-due">{DELIVERIES_TEXT.notYetDue(formatThaiDate(d.date))}</p>}
            </>
          )}
        </div>
      )}

      {confirm && (
        <ConfirmModal
          open
          title={ACTIONS[confirm].title}
          message={ACTIONS[confirm].body(r.number)}
          tone={confirm === "release" ? "danger" : "primary"}
          loading={action.isPending}
          onConfirm={() => action.mutate(confirm)}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
}

/** UC-10: รายละเอียดงานจัดส่ง (ผู้จัดส่งวัสดุ) */
export function CourierDeliveryDetailScreen() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const q = useQuery({ queryKey: ["deliveries", "detail", id], queryFn: () => api.delivery(id), enabled: Number.isFinite(id) });
  if (q.isLoading || q.isError || !q.data) {
    return (
      <div className="space-y-3">
        <PageBackLink href={COURIER_DELIVERIES_PATH} label={DELIVERIES_TEXT.backToQueue} />
        {q.isLoading ? <LoadingState /> : <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      </div>
    );
  }
  return <CourierDeliveryBody key={q.data.id} requisition={q.data} />;
}
