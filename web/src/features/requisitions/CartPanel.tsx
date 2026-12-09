"use client";

import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { COMMON_TEXT } from "@/constants/common";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { cartTotalQty, OTHER_LOCATION, type CartLine, type RequisitionDraftHeader } from "@/lib/cart";
import { requisitionTypeLabel } from "@/lib/labels";
import { Button } from "@/components/ui/shadcn/button";
import { cn } from "@/lib/cn";

interface RowProps {
  line: CartLine;
  onRemove: (materialId: number) => void;
}

function CartRow({ line, onRemove }: RowProps) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-2 py-2.5" data-testid="cart-line" data-material-id={line.materialId}>
      <div className="min-w-0">
        <p className="leading-snug break-words">{line.name}</p>
        <p className="text-xs text-muted">{line.code}</p>
      </div>
      <p className="max-w-20 text-right text-sm leading-snug tabular-nums" data-testid={`cart-qty-${line.materialId}`}>
        {line.qty} {line.unit}
      </p>
      <Button
        variant="ghost"
        size="icon"
        className="-my-2 -mr-2 text-danger-700 hover:bg-danger-50 hover:text-danger-700"
        onClick={() => onRemove(line.materialId)}
        aria-label={REQUISITIONS_TEXT.removeFromCart(line.name)}
        data-testid={`cart-remove-${line.materialId}`}
      >
        <Trash2 aria-hidden />
      </Button>
    </li>
  );
}

interface PanelProps {
  lines: CartLine[];
  header: RequisitionDraftHeader;
  onRemove: (materialId: number) => void;
  onContinue: () => "header-invalid" | void;
  formError?: string | null;
}

/**
 * Cart. A single DOM instance: a sticky sidebar on >= lg, a collapsible bottom sheet on phones.
 */
export function CartPanel({ lines, header, onRemove, onContinue, formError }: PanelProps) {
  const [expanded, setExpanded] = useState(false);
  const total = cartTotalQty(lines);
  const rooms = useQuery({ queryKey: ["rooms"], queryFn: api.rooms, enabled: typeof header.room === "number", staleTime: 5 * 60_000 });
  const location = header.room === OTHER_LOCATION
    ? header.otherLocation.trim()
    : typeof header.room === "number" ? rooms.data?.find((room) => room.id === header.room)?.name ?? "" : "";
  const locationMissing = header.room === null
    ? REQUISITIONS_TEXT.roomRequired
    : header.room === OTHER_LOCATION && !location ? REQUISITIONS_TEXT.locationRequired : null;

  return (
    <aside
      aria-label={REQUISITIONS_TEXT.cartTitle}
      data-testid="cart"
      className={cn(
        "requisition-cart fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface shadow-pop",
        "lg:sticky lg:inset-auto lg:top-6 lg:z-auto lg:self-start lg:rounded-lg lg:border lg:shadow-card",
      )}
    >
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
        data-testid="cart-toggle"
        className="flex min-h-14 w-full items-center justify-between gap-2 px-4 text-left lg:hidden"
      >
        <span className="font-bold text-primary-800">
          {REQUISITIONS_TEXT.mobileCartTitle} <span data-testid="cart-count-mobile">{REQUISITIONS_TEXT.cartCount(lines.length)}</span>
        </span>
        <span className="text-sm font-semibold text-accent-700">{expanded ? REQUISITIONS_TEXT.hideCart : REQUISITIONS_TEXT.showCart}</span>
      </button>

      <div className={cn("max-h-[70dvh] flex-col", expanded ? "flex" : "hidden", "lg:flex lg:max-h-(--requisition-panel-height)")}>
        <h2 className="hidden shrink-0 px-4 pb-2 pt-4 text-lg font-bold text-primary-800 lg:block">
          {REQUISITIONS_TEXT.cartTitle} <span className="text-base font-medium text-muted" data-testid="cart-count">{REQUISITIONS_TEXT.cartCount(lines.length)}</span>
        </h2>
        <dl className="grid shrink-0 gap-1 border-b border-line px-4 pt-3 pb-3 text-sm lg:pt-0" data-testid="cart-header">
          <div className="flex justify-between gap-3">
            <dt className="shrink-0 text-muted">{COMMON_TEXT.requisitionType}</dt>
            {header.type ? (
              <dd className="text-right font-medium text-ink" data-testid="cart-type">{requisitionTypeLabel(header.type)}</dd>
            ) : (
              <dd className="text-right font-medium text-danger-600" data-testid="cart-type-missing">{REQUISITIONS_TEXT.typeRequired}</dd>
            )}
          </div>
          {header.type === "ROOM_ACTIVITY" && (
            <div className="flex justify-between gap-3">
              <dt className="shrink-0 text-muted">{COMMON_TEXT.location}</dt>
              {locationMissing ? (
                <dd className="text-right font-medium text-danger-600" data-testid="cart-location-missing">{locationMissing}</dd>
              ) : (
                <dd className="text-right font-medium text-ink" data-testid="cart-location">{location || COMMON_TEXT.unavailable}</dd>
              )}
            </div>
          )}
        </dl>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-4" data-testid="cart-items">
          {lines.length === 0 ? (
            <p className="py-6 text-center text-muted" data-testid="cart-empty">
              {REQUISITIONS_TEXT.emptyCart}
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {lines.map((line) => <CartRow key={line.materialId} line={line} onRemove={onRemove} />)}
            </ul>
          )}
        </div>
        <div className="grid shrink-0 gap-2 border-t border-line px-4 py-3">
          {lines.length > 0 && (
            <p className="flex justify-between gap-2 text-sm text-muted" data-testid="cart-total">
              <span>{REQUISITIONS_TEXT.cartTotal}</span>
              <span className="font-semibold tabular-nums text-ink">{REQUISITIONS_TEXT.totalUnits(total)}</span>
            </p>
          )}
          {formError && (
            <p role="alert" className="text-sm font-medium text-danger-600" data-testid="cart-form-error">
              {formError}
            </p>
          )}
          <Button variant="default" className="w-full" onClick={() => {
            if (onContinue() === "header-invalid") setExpanded(false);
          }} data-testid="go-review">
            {REQUISITIONS_TEXT.reviewTitle}
          </Button>
        </div>
      </div>
    </aside>
  );
}
