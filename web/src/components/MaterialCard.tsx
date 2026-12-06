"use client";

import Link from "next/link";
import { useState } from "react";
import type { Material } from "@/api/types";
import type { AddResult } from "@/lib/cart";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/StatusBadge";
import { cn } from "@/lib/cn";

interface Props {
  material: Material;
  /** Quantity of this material already in the cart (display only). */
  inCartQty?: number;
  onAdd: (material: Material, qty: string) => AddResult;
}

function Placeholder() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-primary-50 text-primary-300" aria-hidden>
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
        <path d="M3 8l9 5 9-5M12 13v8" />
      </svg>
    </div>
  );
}

/** Material card for S-02: shows BOTH balance (ยอดคงเหลือ) and available (ยอดที่เบิกได้). */
export function MaterialCard({ material, inCartQty = 0, onAdd }: Props) {
  const [qty, setQty] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const out = material.available <= 0;

  function handleAdd() {
    const res = onAdd(material, qty);
    if (res.ok) {
      setError(null);
      setQty("1");
    } else {
      setError(res.message);
    }
  }

  return (
    <article
      data-testid="material-card"
      data-code={material.code}
      data-material-id={material.id}
      className={cn("flex w-full flex-col overflow-hidden rounded-lg border bg-surface shadow-card", out ? "border-line opacity-95" : "border-line")}
    >
      <div className="relative h-32 w-full bg-primary-50">
        {material.imageUrl && !imgFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={material.imageUrl} alt={material.name} className="h-full w-full object-cover" loading="lazy" onError={() => setImgFailed(true)} />
        ) : (
          <Placeholder />
        )}
        {out && (
          <span className="absolute left-2 top-2" data-testid="out-of-stock-badge">
            <Pill tone="danger">หมด</Pill>
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <div>
          <h3 className="font-bold leading-snug text-ink" data-testid="material-name">
            {material.name}
          </h3>
          <p className="text-sm text-muted">
            {material.code}
            {material.model ? ` · ${material.model}` : ""} · {material.categoryName}
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-md bg-canvas px-2 py-1.5">
            <dt className="text-muted">ยอดคงเหลือ</dt>
            <dd className="text-lg font-bold text-ink" data-testid="material-balance">
              {material.balance} <span className="text-sm font-medium text-muted">{material.unit}</span>
            </dd>
          </div>
          <div className={cn("rounded-md px-2 py-1.5", out ? "bg-danger-50" : "bg-success-50")}>
            <dt className="text-muted">ยอดที่เบิกได้</dt>
            <dd className={cn("text-lg font-bold", out ? "text-danger-700" : "text-success-700")} data-testid="material-available">
              {material.available} <span className="text-sm font-medium text-muted">{material.unit}</span>
            </dd>
          </div>
        </dl>

        {inCartQty > 0 && (
          <p className="text-sm font-medium text-primary-700" data-testid="in-cart-note">
            ในตะกร้าแล้ว {inCartQty} {material.unit}
          </p>
        )}

        {out ? (
          <div className="mt-auto flex flex-col gap-2">
            <Button variant="primary" disabled data-testid="add-to-cart" aria-disabled="true" className="w-full">
              เพิ่ม
            </Button>
            <Link
              href={`/purchase-requests/new?materialId=${material.id}`}
              data-testid="purchase-link"
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-accent-600 px-3 font-semibold text-accent-700 hover:bg-accent-100"
            >
              แจ้งจัดซื้อเพิ่ม
            </Link>
          </div>
        ) : (
          <div className="mt-auto">
            <div className="flex items-stretch gap-2">
              <label className="sr-only" htmlFor={`qty-${material.id}`}>
                จำนวนที่ขอเบิก {material.name}
              </label>
              <input
                id={`qty-${material.id}`}
                data-testid="qty-input"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={qty}
                onChange={(e) => {
                  setQty(e.target.value);
                  setError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAdd();
                  }
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `qty-err-${material.id}` : undefined}
                className={cn("min-h-11 w-20 rounded-md border bg-surface px-2 text-center", error ? "border-danger-600" : "border-line")}
              />
              <Button variant="accent" onClick={handleAdd} data-testid="add-to-cart" className="flex-1">
                เพิ่ม
              </Button>
            </div>
            {error && (
              <p id={`qty-err-${material.id}`} role="alert" className="mt-1 text-sm font-medium text-danger-600" data-testid="qty-error">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
