"use client";

import { COMMON_TEXT } from "@/constants/common";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { ClipboardCheck, PackageCheck } from "lucide-react";
import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import type { Material, Requisition } from "@/api/types";
import { Button } from "@/components/ui/shadcn/button";
import { TableViewport } from "@/components/patterns/TableViewport";
import { MaterialThumbnail } from "@/components/patterns/MaterialThumbnail";
import { CardSection } from "@/components/patterns/PageSections";
import { RequestDetailFallback, RequestDetailHeading } from "@/components/patterns/RequestDetailLayout";
import { Alert } from "@/components/ui/shadcn/alert";
import { ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { ConfirmModal } from "@/components/patterns/AppDialog";
import { OfficerRequisitionLocationEditor } from "./OfficerRequisitionLocationEditor";
import { RequisitionStatusCard } from "./RequisitionParts";
import { OfficerRequisitionPdfAction } from "./OfficerRequisitionPdfDialog";
import { DeliveryDetailsCard } from "@/features/deliveries/DeliveryParts";
import { DeliveryPhotos } from "@/features/deliveries/DeliveryPhotos";
import { DELIVERIES_TEXT, PREPARED_OR_LATER } from "@/constants/deliveries";

const back = { href: "/officer/requisitions", label: REQUISITIONS_TEXT.backToOfficerList };

interface BodyProps {
  requisition: Requisition;
  materials: Material[] | undefined;
}

/** Inner view (keyed by requisition id). */
export function OfficerRequisitionBody({ requisition: r, materials }: BodyProps) {
  const queryClient = useQueryClient();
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
        }}
      />

      {r.delivery && (
        <DeliveryDetailsCard delivery={r.delivery}>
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
