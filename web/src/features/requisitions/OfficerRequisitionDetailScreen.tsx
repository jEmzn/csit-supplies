"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import Link from "next/link";
import { ArrowLeft, ClipboardCheck, PackageCheck } from "lucide-react";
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
import { CardSection } from "@/components/patterns/PageSections";
import { Alert } from "@/components/ui/shadcn/alert";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { OfficerRequisitionLocationEditor } from "./OfficerRequisitionLocationEditor";
import { RequisitionStatusCard } from "./RequisitionParts";
import { OfficerRequisitionPdfAction } from "./OfficerRequisitionPdfDialog";

interface BodyProps {
  requisition: Requisition;
  materials: Material[] | undefined;
}

/** Inner view (keyed by requisition id). */
export function OfficerRequisitionBody({ requisition: r, materials }: BodyProps) {
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState<"ack" | "prepare" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fundSource, setFundSource] = useState<FundSource | null>(null);
  const [fundError, setFundError] = useState<string | null>(null);
  const fundGroup = useId();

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

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 sm:gap-4">
      <header className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-3">
        <BackToRequisitionList />
        <h1 className="text-base font-semibold text-primary sm:text-xl" data-testid="page-title">
          <span className="sr-only">{COMMON_TEXT.requisitionNumber} </span>
          <span data-testid="req-number">{r.number}</span>
        </h1>
        {r.status === "PREPARED" && <OfficerRequisitionPdfAction id={r.id} number={r.number} />}
      </header>

      {notice && (
        <Alert variant="destructive" className="shrink-0" data-testid="status-notice">
          {notice}
        </Alert>
      )}

      <RequisitionStatusCard
        requisition={r}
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
        }}
      />

      <CardSection className="flex min-w-0 grow flex-col gap-0 overflow-hidden p-2 max-md:shrink-0 md:min-h-32 md:p-0">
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
                    <td data-label={COMMON_TEXT.material}>
                      <span className="font-semibold">{it.materialName}</span>
                      <span className="block text-sm text-muted">
                        {it.materialCode}
                        {COMMON_TEXT.detailSuffix(it.model)}
                      </span>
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
        onCancel={() => setConfirm(null)}
      >
        <fieldset className="mt-3 min-w-0" aria-describedby={fundError ? `${fundGroup}-error` : undefined} data-testid="ack-fund-source">
          <legend className="mb-1 text-sm font-semibold">{REQUISITIONS_TEXT.fundSource}</legend>
          {FUND_SOURCES.map((fund) => (
            <label key={fund} className="flex min-h-9 cursor-pointer items-start gap-2 rounded-md px-1 py-1 text-sm hover:bg-primary-50">
              <input
                type="radio"
                name={fundGroup}
                className="mt-0.5 size-4 shrink-0 accent-primary-800"
                value={fund}
                checked={fundSource === fund}
                onChange={() => { setFundSource(fund); setFundError(null); }}
                required
                data-testid={`ack-fund-${fund}`}
              />
              <span>
                {FUND_SOURCE_LABEL[fund]}
                <span className="block text-muted">{FUND_SOURCE_HINT[fund]}</span>
              </span>
            </label>
          ))}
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
        message={REQUISITIONS_TEXT.prepareConfirmationBody(r.number)}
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
  const id = Number(params.id);
  const q = useQuery({ queryKey: ["requisitions", "detail", id], queryFn: () => api.requisition(id), enabled: Number.isFinite(id) });
  const materials = useQuery({ queryKey: ["materials", "all"], queryFn: api.allMaterials });

  if (q.isLoading || q.isError || !q.data) {
    return (
      <div className="space-y-3">
        <BackToRequisitionList />
        {q.isLoading ? <LoadingState /> : <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      </div>
    );
  }
  return <OfficerRequisitionBody key={q.data.id} requisition={q.data} materials={materials.data} />;
}

function BackToRequisitionList() {
  return (
    <Button asChild variant="outline" size="icon">
      <Link href="/officer/requisitions" aria-label={REQUISITIONS_TEXT.backToOfficerList} title={REQUISITIONS_TEXT.backToOfficerList}>
        <ArrowLeft aria-hidden="true" />
      </Link>
    </Button>
  );
}
