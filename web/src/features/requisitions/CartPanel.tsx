"use client";

import { useState } from "react";
import type { CartLine } from "@/lib/cart";
import { cartTotalQty, parseQty } from "@/lib/cart";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import type { UpdateResult } from "@/lib/cart";

interface RowProps {
  line: CartLine;
  onSetQty: (materialId: number, qty: string) => UpdateResult;
  onRemove: (materialId: number) => void;
}

export function CartRow({ line, onSetQty, onRemove }: RowProps) {
  // `typed` is what the user is currently typing; null means "show the cart value"
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const text = typed ?? String(line.qty);

  return (
    <li className="py-3" data-testid="cart-line" data-material-id={line.materialId}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold leading-snug">{line.name}</p>
          <p className="text-sm text-muted">
            {line.code} · เบิกได้ {line.available} {line.unit}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onRemove(line.materialId)}
          aria-label={`ลบ ${line.name} ออกจากตะกร้า`}
          data-testid={`cart-remove-${line.materialId}`}
          className="-mr-1 min-h-9 shrink-0 rounded-md px-2 text-sm font-semibold text-danger-600 hover:bg-danger-50"
        >
          ลบ
        </button>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <label htmlFor={`cart-qty-${line.materialId}`} className="text-sm text-muted">
          จำนวน
        </label>
        <input
          id={`cart-qty-${line.materialId}`}
          data-testid={`cart-qty-${line.materialId}`}
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          value={text}
          onChange={(e) => {
            const v = e.target.value;
            setTyped(v);
            if (parseQty(v) === null) {
              setError("จำนวนต้องเป็นจำนวนเต็มบวก");
              return;
            }
            const res = onSetQty(line.materialId, v);
            setError(res.ok ? null : res.message);
          }}
          onBlur={() => {
            // go back to the cart value (restores the last valid quantity when the typed one was rejected)
            setTyped(null);
            setError(null);
          }}
          aria-invalid={error ? true : undefined}
          className={cn("min-h-10 w-20 rounded-md border bg-surface px-2 text-center", error ? "border-danger-600" : "border-line")}
        />
        <span className="text-sm text-muted">{line.unit}</span>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-sm font-medium text-danger-600" data-testid="cart-line-error">
          {error}
        </p>
      )}
    </li>
  );
}

interface PanelProps {
  lines: CartLine[];
  onSetQty: (materialId: number, qty: string) => UpdateResult;
  onRemove: (materialId: number) => void;
  onContinue: () => void;
  formError?: string | null;
}

/**
 * Cart. A single DOM instance: a sticky sidebar on >= lg, a collapsible bottom sheet on phones.
 */
export function CartPanel({ lines, onSetQty, onRemove, onContinue, formError }: PanelProps) {
  const [expanded, setExpanded] = useState(false);
  const total = cartTotalQty(lines);

  return (
    <aside
      aria-label="ตะกร้าใบเบิก"
      data-testid="cart"
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface shadow-pop",
        "lg:sticky lg:inset-auto lg:top-4 lg:z-auto lg:self-start lg:rounded-lg lg:border lg:shadow-card",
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
          ตะกร้า <span data-testid="cart-count-mobile">({lines.length} รายการ)</span>
        </span>
        <span className="text-sm font-semibold text-accent-700">{expanded ? "ซ่อน" : "ดูตะกร้า"}</span>
      </button>

      <div className={cn("max-h-[70vh] overflow-y-auto px-4 pb-4", expanded ? "block" : "hidden", "lg:block lg:max-h-[calc(100vh-8rem)] lg:pt-4")}>
        <h2 className="mb-1 hidden text-lg font-bold text-primary-800 lg:block">
          ตะกร้าใบเบิก <span className="text-base font-medium text-muted" data-testid="cart-count">({lines.length} รายการ)</span>
        </h2>
        {lines.length === 0 ? (
          <p className="py-6 text-center text-muted" data-testid="cart-empty">
            ยังไม่มีรายการ เลือกวัสดุแล้วกด &ldquo;เพิ่ม&rdquo;
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {lines.map((l) => (
              <CartRow key={l.materialId} line={l} onSetQty={onSetQty} onRemove={onRemove} />
            ))}
          </ul>
        )}
        {lines.length > 0 && (
          <p className="mt-2 text-sm text-muted" data-testid="cart-total">
            รวมทั้งหมด {total} หน่วย
          </p>
        )}
        {formError && (
          <p role="alert" className="mt-2 text-sm font-medium text-danger-600" data-testid="cart-form-error">
            {formError}
          </p>
        )}
        <Button variant="primary" className="mt-3 w-full" onClick={onContinue} data-testid="go-review">
          ตรวจทานใบเบิก
        </Button>
      </div>
    </aside>
  );
}
