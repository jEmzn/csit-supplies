"use client";

import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { COMMON_TEXT } from "@/constants/common";
import { useState } from "react";
import { ArrowRight, ClipboardList, Plus, ShoppingCart, Trash2 } from "lucide-react";
import type { CartLine } from "@/lib/cart";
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
  onRemove: (materialId: number) => void;
  onContinue: () => void;
  formError?: string | null;
}

/**
 * Cart. A single DOM instance: a sticky sidebar on >= lg, a collapsible bottom sheet on phones.
 */
export function CartPanel({ lines, onRemove, onContinue, formError }: PanelProps) {
  const [expanded, setExpanded] = useState(false);
  const empty = lines.length === 0;

  return (
    <aside
      aria-label={REQUISITIONS_TEXT.cartTitle}
      data-testid="cart"
      className={cn(
        "requisition-cart fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface shadow-pop",
        "lg:sticky lg:inset-auto lg:top-(--catalogue-offset) lg:z-auto lg:self-start lg:rounded-card lg:border lg:shadow-card",
      )}
    >
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
        data-testid="cart-toggle"
        className="flex min-h-14 w-full items-center justify-between gap-2 px-4 text-left lg:hidden"
      >
        <span className="flex items-center gap-2 font-bold text-primary-800">
          <ShoppingCart aria-hidden className="size-5 shrink-0" />
          <span>{REQUISITIONS_TEXT.mobileCartTitle} <span data-testid="cart-count-mobile">{REQUISITIONS_TEXT.cartCount(lines.length)}</span></span>
        </span>
        <span className="text-sm font-semibold text-accent-700">{expanded ? REQUISITIONS_TEXT.hideCart : REQUISITIONS_TEXT.showCart}</span>
      </button>

      <div className={cn("max-h-[70dvh] flex-col", expanded ? "flex" : "hidden", "lg:flex lg:max-h-(--requisition-panel-height)")}>
        <div className="hidden shrink-0 items-center gap-2.5 border-b border-line px-3 py-3 lg:flex">
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary-50 text-primary-700">
            <ShoppingCart aria-hidden className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-bold leading-tight text-primary-800">{REQUISITIONS_TEXT.cartTitle}</h2>
            <p className="text-xs text-muted">{REQUISITIONS_TEXT.cartSubtitle}</p>
          </div>
          <span className="min-w-6 rounded-full bg-primary-50 px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums text-primary-700" data-testid="cart-count" aria-label={REQUISITIONS_TEXT.cartCount(lines.length)}>
            {lines.length}
          </span>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-3" data-testid="cart-items">
          {empty ? (
            <div className="grid justify-items-center gap-2 py-5 text-center lg:py-7">
              <span className="relative mb-1 grid size-14 place-items-center rounded-full bg-primary-50 text-primary-700" aria-hidden>
                <ShoppingCart className="size-6" />
                <span className="absolute end-0 top-0 grid size-4 place-items-center rounded-full border border-surface bg-primary-100">
                  <Plus className="size-3" />
                </span>
              </span>
              <p className="text-sm font-bold text-ink" data-testid="cart-empty">{REQUISITIONS_TEXT.emptyCart}</p>
              <p className="max-w-44 text-xs leading-relaxed text-muted">{REQUISITIONS_TEXT.emptyCartHint}</p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {lines.map((line) => <CartRow key={line.materialId} line={line} onRemove={onRemove} />)}
            </ul>
          )}
        </div>
        <div className="grid shrink-0 gap-2 border-t border-line bg-canvas p-3 lg:rounded-b-card">
          <p className="flex justify-between gap-2 text-sm text-muted" data-testid="cart-total">
            <span>{REQUISITIONS_TEXT.cartTotal}</span>
            <span className="font-semibold tabular-nums text-ink">{lines.length}{COMMON_TEXT.itemCountSuffix}</span>
          </p>
          {formError && (
            <p role="alert" className="text-sm font-medium text-danger-600" data-testid="cart-form-error">
              {formError}
            </p>
          )}
          <Button variant={empty ? "secondary" : "default"} className="w-full disabled:bg-primary-100 disabled:text-primary-700 disabled:opacity-100" onClick={onContinue} disabled={empty} data-testid="go-review">
            <ClipboardList aria-hidden />
            {REQUISITIONS_TEXT.reviewTitle}
            <ArrowRight aria-hidden />
          </Button>
        </div>
      </div>
    </aside>
  );
}
