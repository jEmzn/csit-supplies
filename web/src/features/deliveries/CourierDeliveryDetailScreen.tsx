"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PackageCheck, Truck, Undo2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, type DeliverRequest } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { Requisition } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { DELIVERIES_TEXT } from "@/constants/deliveries";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { CardSection } from "@/components/patterns/PageSections";
import { RequestDetailFallback, RequestDetailLayout } from "@/components/patterns/RequestDetailLayout";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { cn } from "@/lib/cn";
import { formatThaiDate, todayBangkok } from "@/lib/date";
import { requisitionStatusText } from "@/lib/labels";
import { COURIER_DELIVERIES_PATH } from "@/lib/nav";
import { useToast } from "@/providers/ToastProvider";
import { RequisitionTimeline } from "@/features/requisitions/RequisitionParts";
import { COURIER_AVAILABILITY_KEY, useCourierAvailability } from "./CourierAvailability";
import { DeliverForm } from "./DeliverForm";
import { deliveryInfoItems } from "./DeliveryParts";
import { DeliveryPhotos } from "./DeliveryPhotos";

const back = { href: COURIER_DELIVERIES_PATH, label: DELIVERIES_TEXT.backToQueue };
const PHONE_QUERY = "(max-width: 47.999rem)";

function subscribePhone(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const query = window.matchMedia(PHONE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Phones get the step actions in a sticky bottom bar (one-handed use). */
function useIsPhone() {
  return useSyncExternalStore(
    subscribePhone,
    () => typeof window.matchMedia === "function" && window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}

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
  // an object, so that the same message twice still scrolls the alert into view again
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (notice) noticeRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [notice]);
  const isPhone = useIsPhone();
  const availability = useCourierAvailability();
  // if the status cannot be loaded, leave the button on: the server checks it again (BR-D10)
  const canAccept = availability.data?.available ?? availability.isError;
  const d = r.delivery!;
  const futureDeliveryDate = d.date && d.date > todayBangkok() ? d.date : null;
  const notYetDue = Boolean(futureDeliveryDate);

  const afterChange = (updated: Requisition | null) => {
    if (!updated) {
      void queryClient.invalidateQueries({ queryKey: COURIER_AVAILABILITY_KEY });
      void queryClient.invalidateQueries({ queryKey: ["deliveries"] });
      return;
    }
    // the response is the fresh job: refresh only the lists
    queryClient.setQueryData(["deliveries", "detail", r.id], updated);
    void queryClient.invalidateQueries({ queryKey: ["deliveries"], predicate: (query) => query.queryKey[1] !== "detail" });
  };
  const onError = (err: unknown) => {
    setConfirm(null);
    setNotice({ text: errorMessage(err) });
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
      if (err instanceof ApiError && err.status === 400) setNotice({ text: err.details.map((x) => x.message).join(" · ") || err.message });
      else onError(err);
    },
  });

  const actionSize = isPhone ? "default" : "sm";
  const actions = (r.status === "PREPARED" || r.status === "ASSIGNED") && (
    <>
      {r.status === "PREPARED" && (
        <>
          {availability.data?.available === false && <p id="accept-not-ready" className="text-sm text-muted" data-testid="accept-not-ready">{DELIVERIES_TEXT.acceptNotReady}</p>}
          <Button
            variant="accent"
            size={actionSize}
            className="disabled:bg-line disabled:text-muted disabled:opacity-100"
            onClick={() => setConfirm("accept")}
            disabled={!canAccept}
            aria-describedby={canAccept ? undefined : "accept-not-ready"}
            data-testid="accept-delivery"
          >
            <PackageCheck aria-hidden />{DELIVERIES_TEXT.accept}
          </Button>
        </>
      )}
      {r.status === "ASSIGNED" && (
        <>
          <Button variant="accent" size={actionSize} onClick={() => setConfirm("start")} disabled={notYetDue} data-testid="start-delivery"><Truck aria-hidden />{DELIVERIES_TEXT.start}</Button>
          <Button variant="outline" size={actionSize} onClick={() => setConfirm("release")} data-testid="release-delivery"><Undo2 aria-hidden />{DELIVERIES_TEXT.release}</Button>
          {futureDeliveryDate && <p className="text-sm text-muted md:self-center" data-testid="not-yet-due">{DELIVERIES_TEXT.notYetDue(formatThaiDate(futureDeliveryDate))}</p>}
        </>
      )}
    </>
  );

  return (
    // the deliver form sits below the layout, so the page scrolls instead of fitting the viewport
    <div className={cn("flex min-w-0 flex-1 flex-col gap-3 sm:gap-4", r.status !== "OUT_FOR_DELIVERY" && "lg:min-h-0")} data-testid="delivery-details">
      {notice && <Alert ref={noticeRef} variant="destructive" data-testid="status-notice">{notice.text}</Alert>}

      <RequestDetailLayout
        heading={{ title: REQUISITIONS_TEXT.requisitionInfo, back }}
        status={{ code: r.status, label: requisitionStatusText(r.status, "DELIVERY") }}
        info={[
          { label: COMMON_TEXT.requisitionNumber, value: r.number, testId: "req-number" },
          { label: DELIVERIES_TEXT.requester, value: r.requester.name, testId: "delivery-requester" },
          ...deliveryInfoItems(d, r.status).map((item) => ({ ...item, className: "col-span-full" })),
        ]}
        tracking={
          <>
            <RequisitionTimeline requisition={r} />
            {d.photos.length > 0 && <div className="mt-3"><DeliveryPhotos photos={d.photos} /></div>}
          </>
        }
        trackingAction={!isPhone && actions && <div className="ml-auto flex flex-wrap items-center justify-end gap-2">{actions}</div>}
        itemsLabel={DELIVERIES_TEXT.materialsToDeliver}
      >
        <table className="rtable md:text-sm md:[&_td]:py-2 md:[&_th]:py-2" data-testid="delivery-items">
          <thead>
            <tr>
              <th className="w-px">{COMMON_TEXT.code}</th>
              <th>{COMMON_TEXT.material}</th>
              <th className="num w-px">{DELIVERIES_TEXT.issuedQty}</th>
            </tr>
          </thead>
          <tbody>
            {r.items.map((item) => (
              <tr key={item.materialId}>
                <td className="whitespace-nowrap" data-label={COMMON_TEXT.code}>{item.materialCode ?? COMMON_TEXT.unavailable}</td>
                <td data-label={COMMON_TEXT.material}><span className="font-semibold wrap-break-word">{item.materialName}</span></td>
                <td className="num whitespace-nowrap" data-label={DELIVERIES_TEXT.issuedQty}>{item.issuedQty ?? item.requestedQty} {item.unit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </RequestDetailLayout>

      {r.status === "OUT_FOR_DELIVERY" && (
        <CardSection title={DELIVERIES_TEXT.deliverFormTitle} className="shrink-0 p-3 sm:p-4">
          <DeliverForm method={d.handoverMethod} submitting={deliver.isPending} onSubmit={(body) => deliver.mutate(body)} />
        </CardSection>
      )}

      {isPhone && actions && (
        <div className="sticky -bottom-5 z-10 -mx-(--app-page-gutter) -mb-5 mt-auto sm:-bottom-6 sm:-mb-6 grid gap-2 border-t border-line bg-canvas px-(--app-page-gutter) py-2">
          {actions}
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
      <RequestDetailFallback title={REQUISITIONS_TEXT.requisitionInfo} back={back}>
        {q.isLoading ? <LoadingState /> : <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      </RequestDetailFallback>
    );
  }
  return <CourierDeliveryBody key={q.data.id} requisition={q.data} />;
}
