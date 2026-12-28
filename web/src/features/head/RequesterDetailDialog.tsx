"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Modal } from "@/components/patterns/AppDialog";
import { TableViewport } from "@/components/patterns/TableViewport";
import { DASHBOARD_TEXT } from "@/constants/dashboard";
import { formatThaiDate } from "@/lib/date";
import { FUND_SOURCE_LABEL } from "@/constants/status-labels";

const qty = new Intl.NumberFormat("th-TH");
const money = new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Props = {
  requester: { id: number; name: string };
  fiscalYear: number;
  month: number | null;
  period: string;
  onClose: () => void;
};

/** รายละเอียดการเบิกของผู้เบิก 1 คนในช่วงที่เลือก: สรุปรายวัสดุ และใบเบิกวัสดุแต่ละใบ (อ่านอย่างเดียว) */
export function RequesterDetailDialog({ requester, fiscalYear, month, period, onClose }: Props) {
  const q = useQuery({
    queryKey: ["reports", "breakdown", "requester", requester.id, fiscalYear, month],
    queryFn: () => api.requesterBreakdown(requester.id, fiscalYear, month),
  });
  const d = q.data;

  return (
    <Modal open size="xl" title={DASHBOARD_TEXT.requesterDetailTitle(requester.name)} description={period} onClose={onClose} testId="requester-detail">
      {q.isLoading ? (
        <LoadingState />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !d || d.requisitionCount === 0 ? (
        <EmptyState title={DASHBOARD_TEXT.noBreakdown} />
      ) : (
        <div className="grid min-w-0 gap-5">
          <dl className="grid grid-cols-2 gap-3 rounded-md bg-primary-50 px-4 py-3 text-sm sm:grid-cols-5" data-testid="requester-detail-totals">
            <div><dt className="text-muted">{DASHBOARD_TEXT.requisitionCount}</dt><dd className="font-semibold tabular-nums">{qty.format(d.requisitionCount)}</dd></div>
            <div><dt className="text-muted">{DASHBOARD_TEXT.issuedQuantity}</dt><dd className="font-semibold tabular-nums">{qty.format(d.issuedQuantity)}</dd></div>
            <div><dt className="text-muted">{DASHBOARD_TEXT.issuedValue}</dt><dd className="font-semibold tabular-nums">{money.format(d.issuedValue)}</dd></div>
            <div><dt className="text-muted">{FUND_SOURCE_LABEL.STATE_BUDGET}</dt><dd className="font-semibold tabular-nums" data-testid="requester-detail-state">{money.format(d.stateBudgetValue)}</dd></div>
            <div><dt className="text-muted">{FUND_SOURCE_LABEL.REVENUE}</dt><dd className="font-semibold tabular-nums" data-testid="requester-detail-revenue">{money.format(d.revenueValue)}</dd></div>
          </dl>

          <section className="grid gap-2">
            <h3 className="font-semibold">{DASHBOARD_TEXT.materialsIssued}</h3>
            <TableViewport label={DASHBOARD_TEXT.materialsIssued} className="min-h-0 flex-none overscroll-auto">
              <table className="rtable" data-testid="requester-detail-materials">
                <thead>
                  <tr>
                    <th>{DASHBOARD_TEXT.material}</th>
                    <th className="num">{DASHBOARD_TEXT.quantity}</th>
                    <th className="num">{DASHBOARD_TEXT.unitPriceBaht}</th>
                    <th className="num">{DASHBOARD_TEXT.issuedValue}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.materials.map((m) => (
                    <tr key={m.materialId} data-testid="requester-detail-material-row">
                      <td data-label={DASHBOARD_TEXT.material}><span className="font-semibold">{m.name}</span> <span className="text-muted">{m.code}</span></td>
                      <td className="num" data-label={DASHBOARD_TEXT.quantity}>{qty.format(m.issuedQuantity)} {m.unit}</td>
                      <td className="num" data-label={DASHBOARD_TEXT.unitPriceBaht}>{money.format(m.unitPrice)}</td>
                      <td className="num" data-label={DASHBOARD_TEXT.issuedValue}>{money.format(m.issuedValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableViewport>
          </section>

          <section className="grid gap-2">
            <h3 className="font-semibold">{DASHBOARD_TEXT.requisitionsIssued}</h3>
            <ul className="grid gap-3">
              {d.requisitions.map((r) => (
                <li key={r.id} className="rounded-md border border-line px-4 py-3" data-testid="requester-detail-requisition">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{r.number}</span>
                      <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-800" data-testid="requester-detail-fund">
                        {r.fundSource ? FUND_SOURCE_LABEL[r.fundSource] : r.mixedFunds ? DASHBOARD_TEXT.mixedFunds : DASHBOARD_TEXT.noFundSource}
                      </span>
                    </span>
                    <span className="text-sm text-muted">{DASHBOARD_TEXT.issuedOn(formatThaiDate(r.issuedAt))} · {r.location}</span>
                  </div>
                  <ul className="mt-2 grid gap-1 text-sm">
                    {r.items.map((i) => (
                      <li key={i.code} className="flex justify-between gap-4">
                        <span>{i.name} × {qty.format(i.issuedQuantity)} {i.unit}</span>
                        <span className="tabular-nums">{money.format(i.issuedValue)}</span>
                      </li>
                    ))}
                    <li className="flex justify-between gap-4 border-t border-line pt-1 font-semibold">
                      <span>{DASHBOARD_TEXT.total}</span>
                      <span className="tabular-nums">{money.format(r.issuedValue)}</span>
                    </li>
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </Modal>
  );
}
