"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { Check, CircleCheckBig, ClipboardCheck, PackageCheck } from "lucide-react";
import { useId, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { FundSource, Material, Requisition } from "@/api/types";
import { FUND_SOURCE_HINT, FUND_SOURCE_LABEL, FUND_SOURCES } from "@/constants/status-labels";
import { FieldError } from "@/components/ui/shadcn/field";
import { Button } from "@/components/ui/shadcn/button";
import { TableViewport } from "@/components/patterns/TableViewport";
import { MaterialThumbnail } from "@/components/patterns/MaterialThumbnail";
import { CardSection } from "@/components/patterns/PageSections";
import { RequestDetailFallback, RequestDetailHeading } from "@/components/patterns/RequestDetailLayout";
import { Alert } from "@/components/ui/shadcn/alert";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { cn } from "@/lib/cn";
import { OfficerRequisitionLocationEditor } from "./OfficerRequisitionLocationEditor";
import { RequisitionStatusCard } from "./RequisitionParts";
import { OfficerRequisitionPdfAction } from "./OfficerRequisitionPdfDialog";
import { DeliveryDetailsCard } from "@/features/deliveries/DeliveryParts";
import { DeliveryPhotos } from "@/features/deliveries/DeliveryPhotos";
import { OfficerCourierReview } from "@/features/courier-reviews/CourierReviews";
import { RequesterSupplyReviewCell } from "@/features/supply-reviews/RequesterSupplyReviewCell";
import { RECEIPT_TEXT, SUPPLY_REVIEW_TEXT } from "@/constants/supply-reviews";
import { DELIVERIES_TEXT, PREPARED_OR_LATER } from "@/constants/deliveries";

const back = { href: "/officer/requisitions", label: REQUISITIONS_TEXT.backToOfficerList };

interface BodyProps {
  requisition: Requisition;
  materials: Material[] | undefined;
}

/** Inner view (keyed by requisition id). */
export function OfficerRequisitionBody({ requisition: r, materials }: BodyProps) {
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState<"ack" | "prepare" | "receipt" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fundSource, setFundSource] = useState<FundSource | null>(null);
  const [fundError, setFundError] = useState<string | null>(null);
  const fundGroup = useId();
  const received = r.status === "RECEIVED" || r.status === "DELIVERED";
  const reviews = useQuery({
    queryKey: ["supply-reviews", "requisition", r.id],
    queryFn: () => api.requisitionSupplyReviews(r.id),
    enabled: received,
  });

  const closeAcknowledge = () => {
    setConfirm(null);
    setFundSource(null);
    setFundError(null);
  };

  const matById = new Map((materials ?? []).map((m) => [m.id, m]));

  const refreshAfter = () => {
    void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
    void queryClient.invalidateQueries({ queryKey: ["materials"] });
  };

  const onConflict = (err: unknown) => {
    setConfirm(null);
    if (err instanceof ApiError && err.status === 409) {
      setNotice(err.message);
      refreshAfter();
      return true;
    }
    return false;
  };

  const acknowledge = useMutation({
    mutationFn: (fund: FundSource) =>
      api.acknowledgeRequisition(r.id, {
        fundSource: fund,
        items: r.items.map((it) => ({ materialId: it.materialId, issuedQty: it.requestedQty })),
      }),
    onSuccess: (updated) => {
      setConfirm(null);
      setNotice(null);
      queryClient.setQueryData(["requisitions", "detail", r.id], updated);
      refreshAfter();
    },
    onError: (err) => {
      if (onConflict(err)) return;
      if (err instanceof ApiError && err.status === 400) {
        setNotice(err.details[0]?.message ?? err.message);
      } else {
        setNotice(errorMessage(err));
      }
    },
  });

  const prepare = useMutation({
    mutationFn: () => api.prepareRequisition(r.id),
    onSuccess: (updated) => {
      setConfirm(null);
      setNotice(null);
      queryClient.setQueryData(["requisitions", "detail", r.id], updated);
      refreshAfter();
    },
    onError: (err) => {
      if (!onConflict(err)) setNotice(errorMessage(err));
    },
  });

  const confirmReceipt = useMutation({
    mutationFn: () => api.confirmReceipt(r.id),
    onSuccess: (updated) => {
      setConfirm(null);
      setNotice(null);
      queryClient.setQueryData(["requisitions", "detail", r.id], updated);
      void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
    },
    onError: (err) => {
      if (!onConflict(err)) setNotice(errorMessage(err));
    },
  });

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
      {notice && (
        <Alert variant="destructive" className="shrink-0" data-testid="status-notice">
          {notice}
        </Alert>
      )}

      <RequisitionStatusCard
        requisition={r}
        heading={<RequestDetailHeading
          title={REQUISITIONS_TEXT.requisitionInfo}
          back={back}
          actions={PREPARED_OR_LATER.includes(r.status) && <OfficerRequisitionPdfAction id={r.id} number={r.number} />}
        />}
        locationEditor={<OfficerRequisitionLocationEditor requisition={r} />}
        officerActions={{
          acknowledge: r.status === "PENDING" && (
            <Button variant="accent" size="sm" className="max-w-full px-2 text-center leading-tight whitespace-normal" onClick={() => setConfirm("ack")} data-testid="acknowledge">
              <ClipboardCheck aria-hidden />
              {REQUISITIONS_TEXT.acknowledge}
            </Button>
          ),
          prepare: r.status === "ACKNOWLEDGED" && (
            <Button variant="accent" size="sm" className="max-w-full px-2 text-center leading-tight whitespace-normal" onClick={() => setConfirm("prepare")} data-testid="prepare">
              <PackageCheck aria-hidden />
              {REQUISITIONS_TEXT.prepared}
            </Button>
          ),
          receive: r.status === "PREPARED" && r.receipt && !r.receipt.officerConfirmedAt && (
            <Button variant="accent" size="sm" className="max-w-full px-2 text-center leading-tight whitespace-normal" onClick={() => setConfirm("receipt")} data-testid="confirm-receipt">
              <CircleCheckBig aria-hidden className="max-md:hidden" />
              {RECEIPT_TEXT.officerAction}
            </Button>
          ),
        }}
      />

      {r.delivery && (
        <DeliveryDetailsCard delivery={r.delivery}>
          {r.status === "DELIVERED" && <OfficerCourierReview requisitionId={r.id} />}
          <DeliveryPhotos photos={r.delivery.photos} />
        </DeliveryDetailsCard>
      )}

      <CardSection className="flex min-w-0 grow flex-col gap-0 overflow-hidden p-2 max-md:shrink-0 sm:p-3 md:min-h-32">
        <TableViewport label={REQUISITIONS_TEXT.issueListLabel} className="min-h-0 max-md:overflow-visible">
          <table className="rtable md:text-sm md:[&_td]:py-2 md:[&_th]:py-2" data-testid="items-table">
            <thead>
              <tr>
                <th>{COMMON_TEXT.material}</th>
                <th className="num">{REQUISITIONS_TEXT.currentBalance}</th>
                <th className="num">{REQUISITIONS_TEXT.requestedQty}</th>
                <th className="num">{REQUISITIONS_TEXT.issuedQty}</th>
                <th>{COMMON_TEXT.unit}</th>
                {received && <th>{SUPPLY_REVIEW_TEXT.title}</th>}
              </tr>
            </thead>
            <tbody>
              {r.items.map((it) => {
                const m = matById.get(it.materialId);
                const issuedQty = r.status === "PENDING" ? it.requestedQty : it.issuedQty;
                return (
                  <tr key={it.materialId} data-testid="item-row" data-material-id={it.materialId}>
                    <td data-label="">
                      <div className="flex items-center gap-2 text-left md:gap-3">
                        <MaterialThumbnail src={m?.imageUrl} />
                        <div className="min-w-0 wrap-break-word">
                          <span className="font-semibold">{it.materialName}</span>
                          <span className="block text-sm text-muted">
                            {it.materialCode}
                            {COMMON_TEXT.detailSuffix(it.model)}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="num" data-label={REQUISITIONS_TEXT.currentBalance} data-testid="current-balance">
                      {m ? m.balance : COMMON_TEXT.unavailable}
                    </td>
                    <td className="num" data-label={REQUISITIONS_TEXT.requestedQty} data-testid="requested-qty">
                      {it.requestedQty}
                    </td>
                    <td className="num" data-label={REQUISITIONS_TEXT.issuedQty}>
                      <span data-testid="issued-qty">{issuedQty ?? COMMON_TEXT.unavailable}</span>
                    </td>
                    <td data-label={COMMON_TEXT.unit}>{it.unit}</td>
                    {received && (
                      <td data-label={SUPPLY_REVIEW_TEXT.title} data-testid="requester-review">
                        <RequesterSupplyReviewCell item={it} reviews={reviews} />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableViewport>
      </CardSection>

      <ConfirmModal
        open={confirm === "ack"}
        title={REQUISITIONS_TEXT.acknowledgeConfirmationTitle}
        message={REQUISITIONS_TEXT.acknowledgeConfirmationBody(r.number)}
        confirmLabel={REQUISITIONS_TEXT.confirmAcknowledgment}
        loading={acknowledge.isPending}
        onConfirm={() => {
          if (!fundSource) {
            setFundError(REQUISITIONS_TEXT.chooseFundSource);
            return;
          }
          acknowledge.mutate(fundSource);
        }}
        onCancel={closeAcknowledge}
      >
        <fieldset className="mt-3 min-w-0" aria-describedby={fundError ? `${fundGroup}-error` : undefined} data-testid="ack-fund-source">
          <legend className="mb-1.5 text-sm font-medium">{REQUISITIONS_TEXT.fundSource}</legend>
          <div className="grid gap-2">
            {FUND_SOURCES.map((fund) => {
              const selected = fundSource === fund;
              return (
                <label
                  key={fund}
                  className={cn(
                    "relative flex cursor-pointer items-start gap-2 rounded-md border p-2 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-500",
                    selected ? "border-primary-500 bg-primary-50" : "border-line bg-surface hover:border-primary-300",
                  )}
                  data-testid={`ack-fund-${fund}`}
                >
                  <input
                    type="radio"
                    name={fundGroup}
                    className="sr-only"
                    value={fund}
                    checked={selected}
                    onChange={() => { setFundSource(fund); setFundError(null); }}
                    required
                  />
                  <span className="grid min-w-0 flex-1 gap-0.5 px-1">
                    <span className="font-semibold text-primary">{FUND_SOURCE_LABEL[fund]}</span>
                    <span className="text-[0.8125rem] leading-snug text-muted">{FUND_SOURCE_HINT[fund]}</span>
                  </span>
                  <Check aria-hidden className={cn("size-4 shrink-0 text-primary", !selected && "invisible")} />
                </label>
              );
            })}
          </div>
          {fundError && <FieldError id={`${fundGroup}-error`} data-testid="ack-fund-error">{fundError}</FieldError>}
        </fieldset>
        <ul className="mt-3 divide-y divide-line rounded-md border border-line text-sm" data-testid="ack-summary">
          {r.items.map((it) => (
            <li key={it.materialId} className="flex justify-between gap-3 px-3 py-2">
              <span>{it.materialName}</span>
              <span className="whitespace-nowrap font-semibold">
                {it.requestedQty} {it.unit}
              </span>
            </li>
          ))}
        </ul>
      </ConfirmModal>

      <ConfirmModal
        open={confirm === "prepare"}
        title={REQUISITIONS_TEXT.prepareConfirmationTitle}
        message={r.fulfillmentMethod === "DELIVERY" ? DELIVERIES_TEXT.prepareForDeliveryBody(r.number) : REQUISITIONS_TEXT.prepareConfirmationBody(r.number)}
        confirmLabel={REQUISITIONS_TEXT.confirmPreparation}
        loading={prepare.isPending}
        onConfirm={() => prepare.mutate()}
        onCancel={() => setConfirm(null)}
      />

      <ConfirmModal
        open={confirm === "receipt"}
        title={RECEIPT_TEXT.officerConfirmTitle}
        message={RECEIPT_TEXT.officerConfirmBody(r.number, r.requester.name)}
        confirmLabel={RECEIPT_TEXT.confirm}
        loading={confirmReceipt.isPending}
        onConfirm={() => confirmReceipt.mutate()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}

/** S-07 รายละเอียดใบเบิกวัสดุ (เจ้าหน้าที่) */
export function OfficerRequisitionDetailScreen() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const q = useQuery({ queryKey: ["requisitions", "detail", id], queryFn: () => api.requisition(id), enabled: Number.isFinite(id) });
  const materials = useQuery({ queryKey: ["materials", "all"], queryFn: api.allMaterials });

  if (q.isLoading || q.isError || !q.data) {
    return (
      <RequestDetailFallback title={REQUISITIONS_TEXT.requisitionInfo} back={back}>
        {q.isLoading ? <LoadingState /> : <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      </RequestDetailFallback>
    );
  }
  return <OfficerRequisitionBody key={q.data.id} requisition={q.data} materials={materials.data} />;
}
