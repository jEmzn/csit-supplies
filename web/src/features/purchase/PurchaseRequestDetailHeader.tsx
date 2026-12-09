import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import type { PurchaseRequest } from "@/api/types";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Button } from "@/components/ui/shadcn/button";

export function PurchaseRequestDetailHeader({ backHref, request, action }: { backHref: string; request?: PurchaseRequest; action?: ReactNode }) {
  const requestCode = request && PURCHASE_TEXT.requestCode(request.id);
  return (
    <header className="flex flex-wrap items-center gap-2 sm:gap-3">
      <Button asChild variant="outline" size="icon">
        <Link href={backHref} aria-label={PURCHASE_TEXT.backToList} title={PURCHASE_TEXT.backToList}>
          <ArrowLeft aria-hidden="true" />
        </Link>
      </Button>
      {request ? (
        <>
          <h1 className="text-base font-semibold text-primary sm:text-xl" aria-label={`${PURCHASE_TEXT.requestNumber} ${requestCode}`} data-testid="page-title">
            {requestCode}
          </h1>
          <StatusBadge kind="purchase" status={request.status} />
          {action}
        </>
      ) : <h1 className="sr-only">{PURCHASE_TEXT.detailTitle}</h1>}
    </header>
  );
}
