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
import { useToast } from "@/providers/ToastProvider";
import { REQUESTER_STATUS_PATH } from "@/lib/nav";
import { Button } from "@/components/ui/shadcn/button";
import { TableViewport } from "@/components/patterns/TableViewport";
import { CardSection } from "@/components/patterns/PageSections";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Alert } from "@/components/ui/shadcn/alert";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { RequisitionInfo, RequisitionTimeline } from "./RequisitionParts";

/** S-04 รายละเอียดใบเบิกของฉัน: timeline, ขอ/จ่ายจริง, ปุ่มยกเลิก (เฉพาะ PENDING) */
export function MyRequisitionDetailScreen() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const q = useQuery({ queryKey: ["requisitions", "detail", id], queryFn: () => api.requisition(id), enabled: Number.isFinite(id) });

  const cancel = useMutation({
    mutationFn: () => api.cancelRequisition(id),
    onSuccess: (r) => {
      setConfirmOpen(false);
      setNotice(null);
      queryClient.setQueryData(["requisitions", "detail", id], r);
      void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
      toast.success(REQUISITIONS_TEXT.cancellationSuccess(r.number));
    },
    onError: (err) => {
      setConfirmOpen(false);
      if (err instanceof ApiError && err.status === 409) {
        setNotice(err.message);
        void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
      } else {
        toast.error(errorMessage(err));
      }
    },
  });

  const backLink = (
    <Button asChild variant="outline" size="icon">
      <Link href={REQUESTER_STATUS_PATH} aria-label={REQUISITIONS_TEXT.backToMyRequisitions} title={REQUISITIONS_TEXT.backToMyRequisitions}>
        <ArrowLeft aria-hidden="true" />
      </Link>
    </Button>
  );

  if (q.isError || !q.data) {
    return (
      <div className="space-y-3">
        {backLink}
        {q.isLoading ? <LoadingState /> : <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      </div>
    );
  }
  const r = q.data;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4">
      <header className="flex flex-wrap items-center gap-2 sm:gap-3">
        {backLink}
        <h1 className="text-base font-semibold text-primary sm:text-xl" data-testid="page-title">
          <span className="sr-only">{COMMON_TEXT.requisitionNumber} </span>
          <span data-testid="req-number">{r.number}</span>
        </h1>
        <StatusBadge status={r.status} />
        {r.status === "PENDING" && (
          <Button variant="destructive" size="sm" className="ml-auto" onClick={() => setConfirmOpen(true)} data-testid="cancel-requisition">
            {REQUISITIONS_TEXT.cancelRequisition}
          </Button>
        )}
      </header>

      {notice && (
        <Alert variant="destructive" data-testid="cancel-notice">
          {notice}
        </Alert>
      )}

      <CardSection className="grid gap-3 p-3 sm:p-4">
        <section aria-label={REQUISITIONS_TEXT.requisitionInfo} className="min-w-0">
          <RequisitionInfo requisition={r} compact />
        </section>
        <section className="min-w-0 border-t border-line pt-3">
          <h2 className="mb-3 text-sm font-semibold text-primary">{REQUISITIONS_TEXT.trackStatus}</h2>
          <RequisitionTimeline requisition={r} horizontal />
        </section>
      </CardSection>

      <CardSection className="min-w-0 shrink-0 grow overflow-hidden p-2 md:p-0">
        <TableViewport label={REQUISITIONS_TEXT.requisitionItems} className="min-h-0 overscroll-auto">
          <table className="rtable md:text-sm md:[&_td]:py-2 md:[&_th]:py-2" data-testid="items-table">
            <thead>
              <tr>
                <th className="w-px">{COMMON_TEXT.code}</th>
                <th>{COMMON_TEXT.material}</th>
                <th className="num w-px">{REQUISITIONS_TEXT.requestedQty}</th>
                <th className="num w-px">{REQUISITIONS_TEXT.issuedQty}</th>
                <th className="w-px">{COMMON_TEXT.unit}</th>
              </tr>
            </thead>
            <tbody>
              {r.items.map((it) => (
                <tr key={it.materialId} data-testid="item-row">
                  <td className="whitespace-nowrap" data-label={COMMON_TEXT.code}>{it.materialCode ?? "-"}</td>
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
                </tr>
              ))}
            </tbody>
          </table>
        </TableViewport>
      </CardSection>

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
    </div>
  );
}
