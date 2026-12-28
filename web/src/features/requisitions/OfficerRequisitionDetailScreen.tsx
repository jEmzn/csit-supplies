"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { Check, ClipboardCheck, PackageCheck, Truck } from "lucide-react";
import { useId, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { AcknowledgeRequisitionRequest, FundSource, Material, Requisition } from "@/api/types";
import { FUND_SOURCE_HINT, FUND_SOURCE_LABEL, FUND_SOURCES } from "@/constants/status-labels";
import { FieldError } from "@/components/ui/shadcn/field";
import { TextField } from "@/components/patterns/FormFields";
import { Button } from "@/components/ui/shadcn/button";
import { TableViewport } from "@/components/patterns/TableViewport";
import { MaterialThumbnail } from "@/components/patterns/MaterialThumbnail";
import { CardSection } from "@/components/patterns/PageSections";
import { RequestDetailFallback, RequestDetailHeading } from "@/components/patterns/RequestDetailLayout";
import { Alert } from "@/components/ui/shadcn/alert";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { cn } from "@/lib/cn";
import { OFFICER_REQUISITIONS_PATH, officerDeliveryPath } from "@/lib/nav";
import { filterNumericInput } from "@/lib/number-input";
import { OfficerRequisitionLocationEditor } from "./OfficerRequisitionLocationEditor";
import { RequisitionStatusCard } from "./RequisitionParts";
import { OfficerRequisitionPdfAction } from "./OfficerRequisitionPdfDialog";
import { DeliveryDetailsCard } from "@/features/deliveries/DeliveryParts";
import { DeliveryPhotos } from "@/features/deliveries/DeliveryPhotos";
import { DELIVERIES_TEXT, PREPARED_OR_LATER } from "@/constants/deliveries";
import { REQUISITION_REFRESH_MS } from "./status-counts";

function officerDetailBack(deliveryView: boolean) {
  return {
    href: deliveryView ? officerDeliveryPath() : OFFICER_REQUISITIONS_PATH,
    label: deliveryView ? DELIVERIES_TEXT.backToOfficerDelivery : REQUISITIONS_TEXT.backToOfficerList,
  };
}

interface BodyProps {
  requisition: Requisition;
  materials: Material[] | undefined;
  deliveryView: boolean;
}

/** Inner view (keyed by requisition id). */
export function OfficerRequisitionBody({ requisition: r, materials, deliveryView }: BodyProps) {
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState<"ack" | "prepare" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fundSource, setFundSource] = useState<FundSource | "MIXED" | null>(null);
  const [split, setSplit] = useState<Record<number, string>>({});
  const [fundError, setFundError] = useState<string | null>(null);
  const fundGroup = useId();

  const closeAcknowledge = () => {
    setConfirm(null);
    setFundSource(null);
    setSplit({});
    setFundError(null);
  };

  const matById = new Map((materials ?? []).map((m) => [m.id, m]));
  const prepared = PREPARED_OR_LATER.includes(r.status);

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
    mutationFn: (body: AcknowledgeRequisitionRequest) => api.acknowledgeRequisition(r.id, body),
    onSuccess: (updated) => {
      closeAcknowledge();
      setNotice(null);
      queryClient.setQueryData(["requisitions", "detail", r.id], updated);
      refreshAfter();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.details.some(({ field }) => field.endsWith(".stateBudgetQty"))) {
        setFundError(err.details[0].message);
        void queryClient.invalidateQueries({ queryKey: ["materials"] });
        return;
      }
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

  function confirmIssue() {
    if (!fundSource) {
      setFundError(REQUISITIONS_TEXT.chooseFundSource);
      return;
    }
    const items: AcknowledgeRequisitionRequest["items"] = [];
    for (const item of r.items) {
      const entered = split[item.materialId] ?? "";
      if (fundSource === "MIXED" && (!/^\d+$/.test(entered) || Number(entered) > item.requestedQty)) {
        setFundError(REQUISITIONS_TEXT.invalidFundSplit(item.materialName, item.requestedQty));
        return;
      }
      const stateBudgetQty = fundSource === "MIXED" ? Number(entered)
        : fundSource === "STATE_BUDGET" ? item.requestedQty : 0;
      const amounts = { STATE_BUDGET: stateBudgetQty, REVENUE: item.requestedQty - stateBudgetQty };
      const balances = matById.get(item.materialId)?.fundBalances;
      if (balances) {
        const short = FUND_SOURCES.find((fund) => amounts[fund] > 0 && amounts[fund] > balances[fund]);
        if (short) {
          setFundError(REQUISITIONS_TEXT.insufficientFundStock(item.materialName, FUND_SOURCE_LABEL[short], balances[short]));
          return;
        }
      }
      items.push({
        materialId: item.materialId,
        issuedQty: item.requestedQty,
        ...(fundSource === "MIXED" && { stateBudgetQty }),
      });
    }
    acknowledge.mutate(fundSource === "MIXED" ? { items } : { fundSource, items });
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
      {notice && (
        <Alert variant="destructive" className="shrink-0" data-testid="status-notice">
          {notice}
        </Alert>
      )}

      <RequisitionStatusCard
        requisition={r}
        officerView={deliveryView ? "delivery" : "preparation"}
        heading={<RequestDetailHeading
          title={REQUISITIONS_TEXT.requisitionInfo}
          back={officerDetailBack(deliveryView)}
          actions={!deliveryView && prepared && (
            <div className="flex flex-wrap gap-2">
              {r.delivery && (
                <Button asChild variant="outline" size="sm">
                  <Link href={officerDeliveryPath(r.id)}><Truck aria-hidden />{DELIVERIES_TEXT.viewOfficerDelivery}</Link>
                </Button>
              )}
              <OfficerRequisitionPdfAction id={r.id} number={r.number} />
            </div>
          )}
        />}
        locationEditor={deliveryView ? undefined : <OfficerRequisitionLocationEditor requisition={r} />}
        officerActions={deliveryView ? undefined : {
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
        }}
      />

      {r.delivery && (deliveryView || !prepared) && (
        <DeliveryDetailsCard delivery={r.delivery} status={r.status}>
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
                      {it.stateBudgetIssuedQty !== undefined && it.issuedQty !== null && (
                        <span className="block text-xs font-normal text-muted">
                          {FUND_SOURCE_LABEL.STATE_BUDGET} {it.stateBudgetIssuedQty} · {FUND_SOURCE_LABEL.REVENUE} {it.issuedQty - it.stateBudgetIssuedQty}
                        </span>
                      )}
                    </td>
                    <td data-label={COMMON_TEXT.unit}>{it.unit}</td>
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
        onConfirm={confirmIssue}
        onCancel={closeAcknowledge}
      >
        <fieldset className="mt-3 min-w-0" aria-describedby={fundError ? `${fundGroup}-error` : undefined} data-testid="ack-fund-source">
          <legend className="mb-1.5 text-sm font-medium">{REQUISITIONS_TEXT.fundSource}</legend>
          <div className="grid gap-2">
            {[...FUND_SOURCES, "MIXED" as const].map((fund) => {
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
                    <span className="font-semibold text-primary">{fund === "MIXED" ? REQUISITIONS_TEXT.mixedFunds : FUND_SOURCE_LABEL[fund]}</span>
                    {fund !== "MIXED" && <span className="text-[0.8125rem] leading-snug text-muted">{FUND_SOURCE_HINT[fund]}</span>}
                  </span>
                  <Check aria-hidden className={cn("size-4 shrink-0 text-primary", !selected && "invisible")} />
                </label>
              );
            })}
          </div>
          {fundError && <FieldError id={`${fundGroup}-error`} data-testid="ack-fund-error">{fundError}</FieldError>}
        </fieldset>
        <ul className="mt-3 divide-y divide-line rounded-md border border-line text-sm" data-testid="ack-summary">
          {r.items.map((it) => {
            const balances = matById.get(it.materialId)?.fundBalances;
            const entered = split[it.materialId] ?? "";
            return (
              <li key={it.materialId} className="grid gap-1 px-3 py-2">
                <div className="flex justify-between gap-3">
                  <span>{it.materialName}</span>
                  <span className="whitespace-nowrap font-semibold">{it.requestedQty} {it.unit}</span>
                </div>
                {balances && <span className="text-xs text-muted">
                  {FUND_SOURCE_LABEL.STATE_BUDGET} {balances.STATE_BUDGET} · {FUND_SOURCE_LABEL.REVENUE} {balances.REVENUE}
                </span>}
                {fundSource === "MIXED" && (
                  <div className="grid gap-1">
                    <TextField label={REQUISITIONS_TEXT.splitStateBudgetQuantity(it.materialName)} value={entered} inputMode="numeric"
                      onChange={(event) => {
                        const quantity = filterNumericInput(event.currentTarget);
                        setSplit((current) => ({ ...current, [it.materialId]: quantity }));
                        setFundError(null);
                      }} />
                    {/^\d+$/.test(entered) && Number(entered) <= it.requestedQty && (
                      <span className="text-xs text-muted">{REQUISITIONS_TEXT.splitRevenueQuantity(it.requestedQty - Number(entered))}</span>
                    )}
                  </div>
                )}
              </li>
            );
          })}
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
    </div>
  );
}

/** S-07 รายละเอียดใบเบิกวัสดุ (เจ้าหน้าที่) */
export function OfficerRequisitionDetailScreen() {
  const params = useParams<{ id: string }>();
  const deliveryView = useSearchParams().get("tab") === "delivery";
  const id = Number(params.id);
  const q = useQuery({
    queryKey: ["requisitions", "detail", id],
    queryFn: () => api.requisition(id),
    enabled: Number.isFinite(id),
    refetchInterval: deliveryView ? REQUISITION_REFRESH_MS : false,
  });
  const materials = useQuery({ queryKey: ["materials", "all"], queryFn: api.allMaterials });

  if (q.isLoading || q.isError || !q.data) {
    return (
      <RequestDetailFallback title={REQUISITIONS_TEXT.requisitionInfo} back={officerDetailBack(deliveryView)}>
        {q.isLoading ? <LoadingState /> : <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      </RequestDetailFallback>
    );
  }
  return <OfficerRequisitionBody key={`${q.data.id}-${deliveryView}`} requisition={q.data} materials={materials.data} deliveryView={deliveryView} />;
}
