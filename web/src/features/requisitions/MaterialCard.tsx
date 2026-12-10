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

interface Props {
  material: Material;
  inCartQty: number;
  onAdd: () => AddResult;
  onSetQty: (qty: string | number) => UpdateResult;
  onRemove: () => void;
  onRequestPurchase: () => void;
}

function Placeholder() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-primary-50 text-primary-300" aria-hidden>
      <svg className="size-9 sm:size-12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
        <path d="M3 8l9 5 9-5M12 13v8" />
      </svg>
    </div>
  );
}

/** Material card for S-02: shows BOTH balance (ยอดคงเหลือ) and available (ยอดที่เบิกได้). */
export function MaterialCard({ material, inCartQty, onAdd, onSetQty, onRemove, onRequestPurchase }: Props) {
  const [typedQty, setTypedQty] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const out = material.available <= 0;
  const inCart = inCartQty > 0;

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
        "flex w-full flex-col overflow-hidden rounded-lg border shadow-card",
        out ? "border-neutral-300 bg-neutral-100" : "border-line bg-surface",
      )}
    >
      <div className={cn("relative aspect-[4/3] max-h-72 w-full shrink-0 bg-primary-50", out && "grayscale")}>
        {material.imageUrl && !imgFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={material.imageUrl} alt={material.name} className="h-full w-full object-cover" loading="lazy" onError={() => setImgFailed(true)} />
        ) : (
          <Placeholder />
        )}
        {out && (
          <span className="absolute left-1.5 top-1.5" data-testid="out-of-stock-badge">
            <Pill tone="danger" className="px-1.5 py-0 text-xs">{MATERIALS_TEXT.outOfStock}</Pill>
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-2 sm:gap-2 sm:p-3">
        <div className={out ? "grayscale" : undefined}>
          <h3 className="break-words text-sm font-semibold leading-snug text-ink" data-testid="material-name">
            {material.name}
          </h3>
          <p className="break-words text-xs leading-snug text-muted">
            {material.code}
            {COMMON_TEXT.detailSuffix(material.model)}{COMMON_TEXT.middleDot}{material.categoryName}
          </p>
        </div>

        <dl className={cn("space-y-1", out && "grayscale")}>
          <div className="flex flex-wrap items-baseline gap-x-1.5 text-xs text-muted">
            <dt>{COMMON_TEXT.balance}</dt>
            <dd className="tabular-nums" data-testid="material-balance">
              {material.balance} {material.unit}
            </dd>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <dt className="text-xs font-medium text-ink">{COMMON_TEXT.available}</dt>
            <dd className={cn("text-lg font-bold leading-tight tabular-nums", out ? "text-danger-700" : "text-success-700")} data-testid="material-available">
              {material.available} <span className="text-xs font-medium">{material.unit}</span>
            </dd>
          </div>
        </dl>

        {out ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onRequestPurchase}
            data-testid="purchase-request-material"
            className="mt-auto inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border border-accent-600 bg-surface px-1.5 text-center text-xs font-semibold text-accent-700 hover:bg-accent-100 [&_svg]:size-3.5"
          >
            <ShoppingCart aria-hidden />
            {COMMON_TEXT.requestPurchase}
          </Button>
        ) : (
          <div className="mt-auto">
            <div className="flex justify-end">
              <div className={cn(
                "inline-flex items-center",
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
            </div>
            {error && (
              <p id={`qty-err-${material.id}`} role="alert" className="mt-1 text-xs font-medium text-danger-600" data-testid="qty-error">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
