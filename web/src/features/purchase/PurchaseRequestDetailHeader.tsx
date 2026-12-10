import type { PurchaseRequest } from "@/api/types";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { PageBackLink } from "@/components/patterns/PageSections";

export function PurchaseRequestDetailHeader({ backHref, request, showStatus = false }: { backHref: string; request?: PurchaseRequest; showStatus?: boolean }) {
  const requestCode = request && PURCHASE_TEXT.requestCode(request.id);
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-2">
      <PageBackLink href={backHref} label={PURCHASE_TEXT.backToList} />
      {request ? (
        <>
          <h1 className="text-base font-semibold text-primary sm:text-xl" aria-label={`${PURCHASE_TEXT.requestNumber} ${requestCode}`} data-testid="page-title">
            {requestCode}
          </h1>
          {showStatus && <StatusBadge kind="purchase" status={request.status} />}
        </>
      ) : <h1 className="sr-only">{PURCHASE_TEXT.detailTitle}</h1>}
    </header>
  );
}
