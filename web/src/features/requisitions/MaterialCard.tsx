"use client";

import { COMMON_TEXT } from "@/constants/common";
import { MATERIALS_TEXT } from "@/constants/materials";
import { useRef, useState } from "react";
import { Minus, Plus, ShoppingCart } from "lucide-react";
import type { Material } from "@/api/types";
import type { AddResult, UpdateResult } from "@/lib/cart";
import { Button } from "@/components/ui/shadcn/button";
import { Pill } from "@/components/patterns/StatusBadge";
import { cn } from "@/lib/cn";

export type MaterialView = "grid" | "list";

const formatQuantity = new Intl.NumberFormat("th-TH");

interface Props {
  material: Material;
  view?: MaterialView;
  inCartQty: number;
  onAdd: () => AddResult;
  onSetQty: (qty: string | number) => UpdateResult;
  onRemove: () => void;
  onRequestPurchase: () => void;
}

function Placeholder({ fill }: { fill: boolean }) {
  return (
    <div className={cn("flex h-full w-full items-center justify-center bg-primary-50 text-primary-300", fill && "absolute inset-0")} aria-hidden>
      <svg className="size-9 sm:size-12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
        <path d="M3 8l9 5 9-5M12 13v8" />
      </svg>
    </div>
  );
}

/** Material card for S-02: shows BOTH balance (ยอดคงเหลือ) and available (ยอดที่เบิกได้). */
export function MaterialCard({ material, view = "grid", inCartQty, onAdd, onSetQty, onRemove, onRequestPurchase }: Props) {
  const [typedQty, setTypedQty] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const out = material.available <= 0;
  const inCart = inCartQty > 0;
  const listView = view === "list";

  function changeQty(value: string | number) {
    const result = onSetQty(value);
    setTypedQty(!result.ok && typeof value === "string" ? value : null);
    setError(result.ok ? null : result.message);
  }

  function increment() {
    if (inCart) {
      changeQty(inCartQty + 1);
      return;
    }
    const result = onAdd();
    setTypedQty(null);
    setError(result.ok ? null : result.message);
  }

  function decrement() {
    if (inCartQty > 1) {
      changeQty(Math.min(inCartQty - 1, material.available));
      return;
    }
    setTypedQty(null);
    setError(null);
    onRemove();
    addButton.current?.focus();
  }

  return (
    <article
      data-testid="material-card"
      data-code={material.code}
      data-material-id={material.id}
      className={cn(
        "flex w-full overflow-hidden rounded-card border shadow-card",
        listView ? "flex-row" : "flex-col",
        out ? "border-neutral-300 bg-neutral-100" : "border-line bg-surface",
      )}
    >
      <div className={cn(
        "relative shrink-0 bg-primary-50",
        listView ? "w-20 self-stretch sm:w-28" : "aspect-[4/3] max-h-72 w-full",
        out && "grayscale",
      )}>
        {material.imageUrl && !imgFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={material.imageUrl} alt={material.name} className={cn("h-full w-full", listView ? "absolute inset-0 object-contain" : "object-cover")} loading="lazy" onError={() => setImgFailed(true)} />
        ) : (
          <Placeholder fill={listView} />
        )}
        {out && (
          <span className="absolute left-1.5 top-1.5" data-testid="out-of-stock-badge">
            <Pill tone="danger" className="px-1.5 py-0 text-xs">{MATERIALS_TEXT.outOfStock}</Pill>
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-2 sm:p-2.5">
        <div className={cn("space-y-1", out && "grayscale")}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs leading-snug">
            <span className="font-medium text-primary-700">{material.categoryName}</span>
            <span className="shrink-0 tabular-nums text-muted">{material.code}</span>
          </div>
          <h3 className="break-words text-sm font-semibold leading-snug text-ink" data-testid="material-name">
            {material.name}
          </h3>
          <p className="break-words text-xs leading-snug text-muted">
            {material.model && <>{material.model}{COMMON_TEXT.middleDot}</>}
            <span data-testid="material-balance">{MATERIALS_TEXT.balance} {formatQuantity.format(material.balance)} {material.unit}</span>
          </p>
        </div>

        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-2 gap-y-1.5 border-t border-line pt-1.5">
          <dl className={cn("min-w-0", out && "grayscale")}>
            <dt className="text-xs leading-tight text-muted">{MATERIALS_TEXT.available}</dt>
            <dd className={cn("text-lg font-bold leading-tight tabular-nums", out ? "text-danger-700" : "text-success-700")} data-testid="material-available">
              {formatQuantity.format(material.available)} <span className="text-xs font-medium">{material.unit}</span>
            </dd>
          </dl>
          {out ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onRequestPurchase}
              data-testid="purchase-request-material"
              className="ms-auto gap-1.5 border border-line bg-canvas px-1.5 text-center text-xs text-primary [&_svg]:size-3.5"
            >
              <ShoppingCart aria-hidden />
              {COMMON_TEXT.requestPurchase}
            </Button>
          ) : (
            <div className={cn(
              "ms-auto inline-flex items-center",
              inCart && "gap-0.5 rounded-full border bg-surface p-0.5",
              inCart && (error ? "border-danger-600" : "border-line"),
            )}>
              {inCart && (
                <>
                  <Button variant="ghost" size="icon" className="size-8 rounded-full text-primary" onClick={decrement} aria-label={MATERIALS_TEXT.decreaseQuantity(material.name)} data-testid="decrease-cart-qty">
                    <Minus aria-hidden />
                  </Button>
                  <label className="sr-only" htmlFor={`qty-${material.id}`}>
                    {MATERIALS_TEXT.requestedQuantityLabel(material.name)}
                  </label>
                  <input
                    id={`qty-${material.id}`}
                    data-testid="qty-input"
                    type="text"
                    inputMode="numeric"
                    value={typedQty ?? inCartQty}
                    onChange={(event) => changeQty(event.target.value)}
                    onBlur={() => {
                      if (typedQty !== null) {
                        setTypedQty(null);
                        setError(null);
                      }
                    }}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `qty-err-${material.id}` : undefined}
                    className="h-8 w-10 min-w-0 rounded-full bg-transparent px-1 text-center tabular-nums"
                  />
                </>
              )}
              <Button
                ref={addButton}
                variant={inCart ? "ghost" : "accent"}
                size="icon"
                className={cn("size-8 rounded-full", inCart ? "text-primary" : "sm:size-9")}
                onClick={increment}
                aria-label={inCart ? MATERIALS_TEXT.increaseQuantity(material.name) : MATERIALS_TEXT.addToCart(material.name)}
                data-testid="add-to-cart"
              >
                <Plus aria-hidden />
              </Button>
            </div>
          )}
        </div>
        {!out && error && (
          <p id={`qty-err-${material.id}`} role="alert" className="text-xs font-medium text-danger-600" data-testid="qty-error">
            {error}
          </p>
        )}
      </div>
    </article>
  );
}
