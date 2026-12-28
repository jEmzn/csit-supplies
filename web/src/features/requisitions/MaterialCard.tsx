"use client";

import { COMMON_TEXT } from "@/constants/common";
import { MATERIALS_TEXT } from "@/constants/materials";
import { useRef, useState } from "react";
import { Minus, Plus, ShoppingCart } from "lucide-react";
import type { Material } from "@/api/types";
import type { AddResult, UpdateResult } from "@/lib/cart";
import { Button } from "@/components/ui/shadcn/button";
import { Pill } from "@/components/patterns/StatusBadge";
import { filterNumericInput } from "@/lib/number-input";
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
        listView ? "@container/material-row flex-row" : "@container/material-card flex-col",
        out ? "border-neutral-300 bg-neutral-100" : "border-line bg-surface",
      )}
    >
      <div className={cn(
        "relative shrink-0 bg-primary-50",
        listView ? "w-16 self-stretch sm:w-28" : "aspect-[4/3] max-h-72 w-full",
        out && "grayscale",
      )}>
        {material.imageUrl && !imgFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={material.imageUrl} alt={material.name} className={cn("h-full w-full object-cover", listView && "absolute inset-0")} loading="lazy" onError={() => setImgFailed(true)} />
        ) : (
          <Placeholder fill={listView} />
        )}
        {out && (
          <span className="absolute left-1.5 top-1.5 flex @max-[10rem]/material-card:top-1 @max-[10rem]/material-card:left-1" data-testid="out-of-stock-badge">
            <Pill tone="danger" className="px-1.5 py-0 text-xs @max-[10rem]/material-card:px-1 @max-[10rem]/material-card:text-[10px] @max-[10rem]/material-card:leading-tight">{MATERIALS_TEXT.outOfStock}</Pill>
          </span>
        )}
      </div>

      <div className={cn(
        "min-w-0 flex-1 gap-1.5 p-2 text-xs sm:p-2.5 @max-[10rem]/material-card:gap-1 @max-[10rem]/material-card:p-1.5 @max-[10rem]/material-card:text-[11px]",
        listView
          ? "grid grid-cols-[minmax(0,1fr)] @min-[34rem]/material-row:grid-cols-[minmax(0,1fr)_minmax(17rem,42%)] @min-[34rem]/material-row:items-center @min-[34rem]/material-row:gap-x-4"
          : "flex flex-col",
      )}>
        <div className={cn(listView ? "flex min-w-0 flex-col gap-0.5" : "space-y-1", out && "grayscale")}>
          <div className={cn("flex flex-wrap items-baseline gap-x-2 leading-snug", listView ? "order-1" : "justify-between")}>
            <span className="min-w-0 wrap-anywhere font-medium text-primary-700">{material.categoryName}</span>
            <span className="min-w-0 wrap-anywhere tabular-nums text-muted">{material.code}</span>
          </div>
          <h3 className="wrap-anywhere text-sm font-semibold leading-snug text-ink @max-[10rem]/material-card:text-xs @min-[34rem]/material-row:text-base" data-testid="material-name">
            {material.name}
          </h3>
          {listView ? (
            material.model && <p className="order-2 wrap-anywhere leading-snug text-muted">{material.model}</p>
          ) : (
            <p className="wrap-anywhere leading-snug text-muted">
              {material.model && <>{material.model}{COMMON_TEXT.middleDot}</>}
              <span data-testid="material-balance">{MATERIALS_TEXT.balance} {formatQuantity.format(material.balance)} {material.unit}</span>
            </p>
          )}
        </div>

        <div className={cn(
          "flex min-w-0 flex-wrap justify-between gap-x-2 gap-y-1.5 border-line",
          listView
            ? "items-center border-t pt-1.5 @min-[34rem]/material-row:grid @min-[34rem]/material-row:grid-cols-[minmax(0,1fr)_7rem] @min-[34rem]/material-row:border-s @min-[34rem]/material-row:border-t-0 @min-[34rem]/material-row:ps-4 @min-[34rem]/material-row:pt-0"
            : "mt-auto items-end border-t pt-1.5",
        )}>
          <dl className={cn(
            "min-w-0 wrap-anywhere",
            listView && "flex flex-wrap items-baseline gap-x-3 gap-y-1 @min-[34rem]/material-row:grid @min-[34rem]/material-row:grid-cols-2",
            out && "grayscale",
          )}>
            {listView && (
              <div data-testid="material-balance">
                <dt className="leading-tight text-muted">{MATERIALS_TEXT.balance}</dt>{" "}
                <dd className="font-semibold leading-tight tabular-nums text-ink">{formatQuantity.format(material.balance)} {material.unit}</dd>
              </div>
            )}
            <div>
              <dt className="leading-tight text-muted">{MATERIALS_TEXT.available}</dt>
              <dd className={cn("text-lg font-bold leading-tight tabular-nums @max-[10rem]/material-card:text-base", out ? "text-danger-700" : "text-success-700")} data-testid="material-available">
                {formatQuantity.format(material.available)} <span className="text-xs font-medium @max-[10rem]/material-card:text-[11px]">{material.unit}</span>
              </dd>
            </div>
          </dl>
          {out ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onRequestPurchase}
              data-testid="purchase-request-material"
              className="ms-auto h-auto min-h-8 min-w-0 max-w-full shrink gap-1.5 whitespace-normal border border-line bg-canvas px-1.5 py-1 text-center text-xs leading-tight text-primary @max-[10rem]/material-card:gap-1 @max-[10rem]/material-card:px-1 @max-[10rem]/material-card:text-[11px] [&_svg]:size-3.5"
            >
              <ShoppingCart aria-hidden />
              <span className="wrap-anywhere">{COMMON_TEXT.requestPurchase}</span>
            </Button>
          ) : (
            <div className={cn(
              "ms-auto inline-flex max-w-full items-center",
              inCart && "gap-0.5 rounded-full border bg-surface p-0.5 @max-[10rem]/material-card:gap-0 @max-[10rem]/material-card:p-px",
              inCart && (error ? "border-danger-600" : "border-line"),
            )}>
              {inCart && (
                <>
                  <Button variant="ghost" size="icon" className="size-8 rounded-full text-primary @max-[10rem]/material-card:size-6 @max-[25rem]/material-row:size-7" onClick={decrement} aria-label={MATERIALS_TEXT.decreaseQuantity(material.name)} data-testid="decrease-cart-qty">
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
                    onChange={(event) => changeQty(filterNumericInput(event.currentTarget))}
                    onBlur={() => {
                      if (typedQty !== null) {
                        setTypedQty(null);
                        setError(null);
                      }
                    }}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `qty-err-${material.id}` : undefined}
                    className="h-8 w-10 min-w-0 rounded-full bg-transparent px-1 text-center tabular-nums @max-[10rem]/material-card:h-6 @max-[10rem]/material-card:w-7 @max-[10rem]/material-card:px-0.5 @max-[25rem]/material-row:h-7 @max-[25rem]/material-row:w-8"
                  />
                </>
              )}
              <Button
                ref={addButton}
                variant={inCart ? "ghost" : "accent"}
                size="icon"
                className={cn("size-8 rounded-full", inCart ? "text-primary @max-[10rem]/material-card:size-6 @max-[25rem]/material-row:size-7" : "sm:size-9")}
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
          <p id={`qty-err-${material.id}`} role="alert" className={cn("wrap-anywhere font-medium text-danger-600", listView && "col-span-full")} data-testid="qty-error">
            {error}
          </p>
        )}
      </div>
    </article>
  );
}
