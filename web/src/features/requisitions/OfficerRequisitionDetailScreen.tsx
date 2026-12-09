"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { Material, Requisition } from "@/api/types";
import { useToast } from "@/providers/ToastProvider";
import { validateIssuedQty } from "@/lib/validation";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/shadcn/button";
import { TableViewport } from "@/components/patterns/TableViewport";
import { CardSection } from "@/components/patterns/PageSections";
import { Alert } from "@/components/ui/shadcn/alert";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { Pill, StatusBadge } from "@/components/patterns/StatusBadge";
import { RequisitionStatusCard } from "./RequisitionParts";

interface BodyProps {
  requisition: Requisition;
  materials: Material[] | undefined;
}

/** Inner view (keyed by requisition id). */
export function OfficerRequisitionBody({ requisition: r, materials }: BodyProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [issued, setIssued] = useState<Record<number, string>>(() =>
    Object.fromEntries(r.items.map((it) => [it.materialId, String(it.requestedQty)])),
  );
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [confirm, setConfirm] = useState<"ack" | "prepare" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    mutationFn: () =>
      api.acknowledgeRequisition(r.id, {
        items: r.items.map((it) => ({ materialId: it.materialId, issuedQty: Number(issued[it.materialId]) })),
      }),
    onSuccess: (updated) => {
      setConfirm(null);
      setNotice(null);
      queryClient.setQueryData(["requisitions", "detail", r.id], updated);
      refreshAfter();
      toast.success(REQUISITIONS_TEXT.acknowledgmentSuccess(updated.number));
    },
    onError: (err) => {
      if (onConflict(err)) return;
      setConfirm(null);
      if (err instanceof ApiError && err.status === 400) {
        const next: Record<number, string> = {};
        for (const d of err.details) {
          const m = /^items\[(\d+)\]/.exec(d.field);
          const item = m ? r.items[Number(m[1])] : undefined;
          if (item) next[item.materialId] = d.message;
        }
        setRowErrors(next);
        if (Object.keys(next).length === 0) setNotice(err.message);
      } else {
        toast.error(errorMessage(err));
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
      toast.success(REQUISITIONS_TEXT.preparationSuccess(updated.number));
    },
    onError: (err) => {
      if (!onConflict(err)) {
        setConfirm(null);
        toast.error(errorMessage(err));
      }
    },
  });

  function requestAcknowledge() {
    const errs: Record<number, string> = {};
    for (const it of r.items) {
      const e = validateIssuedQty(issued[it.materialId] ?? "", it.requestedQty);
      if (e) errs[it.materialId] = e;
    }
    setRowErrors(errs);
    if (Object.keys(errs).length === 0) setConfirm("ack");
  }

  const editable = r.status === "PENDING";
  const anyShort = r.items.some((it) => editable && Number(issued[it.materialId]) < it.requestedQty);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 sm:gap-4">
      <header className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-3">
        <BackToRequisitionList />
        <h1 className="text-base font-semibold text-primary sm:text-xl" data-testid="page-title">
          <span className="sr-only">{COMMON_TEXT.requisitionNumber} </span>
          <span data-testid="req-number">{r.number}</span>
        </h1>
        <StatusBadge status={r.status} />
      </header>

      {notice && (
        <Alert variant="destructive" className="shrink-0" data-testid="status-notice">
          {notice}
        </Alert>
      )}

      <RequisitionStatusCard
        requisition={r}
        officerActions={{
          acknowledge: editable && (
            <Button variant="accent" size="sm" className="max-w-full px-2 text-center leading-tight whitespace-normal" onClick={requestAcknowledge} data-testid="acknowledge">
              {REQUISITIONS_TEXT.acknowledge}
            </Button>
          ),
          prepare: r.status === "ACKNOWLEDGED" && (
            <Button variant="accent" size="sm" className="max-w-full px-2 text-center leading-tight whitespace-normal" onClick={() => setConfirm("prepare")} data-testid="prepare">
              {REQUISITIONS_TEXT.prepared}
            </Button>
          ),
        }}
      />

      <CardSection className="flex min-w-0 grow flex-col gap-0 overflow-hidden p-2 max-md:shrink-0 md:min-h-32 md:p-0">
        {editable && (
          <p className="shrink-0 px-2 py-2 text-sm text-muted md:border-b md:border-line md:px-3">
            {REQUISITIONS_TEXT.issueInstructions}
          </p>
        )}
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
                const value = issued[it.materialId] ?? "";
                const short = editable && value !== "" && Number(value) < it.requestedQty;
                const err = rowErrors[it.materialId];
                return (
                  <tr key={it.materialId} data-testid="item-row" data-material-id={it.materialId} data-short={short ? "true" : "false"} className={cn(short && "bg-accent-100/60")}>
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
                      {editable ? (
                        <div className="flex flex-col items-end gap-1">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={it.requestedQty}
                            step={1}
                            value={value}
                            onChange={(e) => {
                              setIssued((s) => ({ ...s, [it.materialId]: e.target.value }));
                              setRowErrors((x) => {
                                const { [it.materialId]: _removed, ...rest } = x;
                                void _removed;
                                return rest;
                              });
                            }}
                            aria-label={REQUISITIONS_TEXT.issuedQtyLabel(it.materialName)}
                            aria-invalid={err ? true : undefined}
                            data-testid={`issued-qty-${it.materialId}`}
                            className={cn("min-h-10 w-24 rounded-md border bg-surface px-2 text-center", err ? "border-danger-600" : "border-line")}
                          />
                          {short && <Pill tone="warn">{REQUISITIONS_TEXT.partialIssue}</Pill>}
                          {err && (
                            <span role="alert" className="text-sm font-medium text-danger-600" data-testid="issued-qty-error">
                              {err}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span data-testid="issued-qty">{it.issuedQty ?? COMMON_TEXT.unavailable}</span>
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
        onConfirm={() => acknowledge.mutate()}
        onCancel={() => setConfirm(null)}
      >
        <ul className="mt-3 divide-y divide-line rounded-md border border-line text-sm" data-testid="ack-summary">
          {r.items.map((it) => (
            <li key={it.materialId} className="flex justify-between gap-3 px-3 py-2">
              <span>{it.materialName}</span>
              <span className="whitespace-nowrap font-semibold">
                {issued[it.materialId]}{COMMON_TEXT.slashSeparator}{it.requestedQty} {it.unit}
              </span>
            </li>
          ))}
        </ul>
        {anyShort && <p className="mt-2 text-sm text-st-pending-fg">{REQUISITIONS_TEXT.partialIssueNotice}</p>}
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
