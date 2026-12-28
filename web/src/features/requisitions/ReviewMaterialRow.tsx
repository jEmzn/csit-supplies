import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/shadcn/button";
import { MaterialThumbnail } from "@/components/patterns/MaterialThumbnail";
import { COMMON_TEXT } from "@/constants/common";
import { MATERIALS_TEXT } from "@/constants/materials";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { parseQty, type CartLine } from "@/lib/cart";
import { filterNumericInput } from "@/lib/number-input";
import { cn } from "@/lib/cn";
import styles from "./review-materials.module.css";

const PHONE_QUERY = "(width < 48rem)";
const REMOVE_WIDTH = 64;
const DRAG_START = 8;

interface Props {
  line: CartLine;
  available: number;
  imageUrl?: string | null;
  disabled: boolean;
  removeRevealed: boolean;
  onRevealRemove: (revealed: boolean) => void;
  onQuantityChange: (quantity: number) => void;
}

export function ReviewMaterialRow({ line, available, imageUrl, disabled, removeRevealed, onRevealRemove, onQuantityChange }: Props) {
  const [typedQty, setTypedQty] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const gesture = useRef<{ id: number; x: number; y: number; dragging: boolean } | null>(null);
  const outOfStock = available === 0;
  const isShort = line.qty > available;
  const unavailableText = outOfStock ? "text-neutral-500 line-through" : undefined;
  const quantityError = typedQty?.trim() && (parseQty(typedQty) === null
    ? COMMON_TEXT.positiveIntegerRequired
    : REQUISITIONS_TEXT.maxAvailable(available, line.unit));
  const quantityErrorId = `review-qty-error-${line.materialId}`;

  function changeQuantity(value: string) {
    const quantity = value.trim() === "0" ? 0 : parseQty(value);
    if (quantity !== null && (quantity <= available || quantity < line.qty)) {
      onQuantityChange(quantity);
      setTypedQty(null);
    } else {
      setTypedQty(value);
    }
  }

  function startSwipe(event: PointerEvent<HTMLTableRowElement>) {
    if (disabled || !event.isPrimary || event.button !== 0 || !window.matchMedia?.(PHONE_QUERY)?.matches) return;
    if (!removeRevealed) onRevealRemove(false);
    if ((event.target as Element).closest("button, input")) return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
  }

  function moveSwipe(event: PointerEvent<HTMLTableRowElement>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.dragging) {
      if (Math.abs(dy) >= DRAG_START && Math.abs(dy) >= Math.abs(dx)) {
        gesture.current = null;
        return;
      }
      if (Math.abs(dx) < DRAG_START) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && event.currentTarget.contains(focused)) focused.blur();
      start.dragging = true;
    }
    const initialOffset = removeRevealed ? -REMOVE_WIDTH : 0;
    setDragOffset(Math.max(-REMOVE_WIDTH, Math.min(0, initialOffset + dx)));
  }

  function finishSwipe(event: PointerEvent<HTMLTableRowElement>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (event.type === "pointerup" && start.dragging && Math.abs(dx) >= REMOVE_WIDTH / 2) {
      onRevealRemove(dx < 0);
    }
    gesture.current = null;
    setDragOffset(null);
  }

  return (
    <tr
      role="row"
      data-testid="review-row"
      data-material-id={line.materialId}
      data-conflict={isShort}
      data-remove-revealed={removeRevealed}
      data-dragging={dragOffset !== null}
      style={{
        "--review-remove-width": `${REMOVE_WIDTH}px`,
        "--review-drag-offset": `${dragOffset ?? (removeRevealed ? -REMOVE_WIDTH : 0)}px`,
      } as CSSProperties}
      className={cn(styles.row, outOfStock && styles.unavailable)}
      onPointerDown={startSwipe}
      onPointerMove={moveSwipe}
      onPointerUp={finishSwipe}
      onPointerCancel={finishSwipe}
      onLostPointerCapture={finishSwipe}
    >
      <td role="cell">
        <div className="flex items-center gap-2">
          <MaterialThumbnail src={imageUrl} className={outOfStock ? "grayscale" : undefined} imageTestId="review-material-image" />
          <span className={cn("min-w-0 wrap-anywhere text-xs max-md:hidden", unavailableText)}>{line.code}</span>
        </div>
      </td>
      <td role="cell">
        <div className="min-w-0 wrap-anywhere leading-snug">
          <div className={unavailableText}>
            <span className="block text-sm font-semibold">{line.name}</span>
            <span className="block text-xs text-muted md:hidden">{line.code}</span>
            {line.model && <span className="block text-xs text-muted">{line.model}</span>}
          </div>
          {isShort && (
            <p className={cn("mt-0.5 text-xs font-semibold", outOfStock ? "text-neutral-600" : "text-danger-700")} data-testid="conflict-note">
              {outOfStock ? REQUISITIONS_TEXT.reviewOutOfStock : REQUISITIONS_TEXT.reviewInsufficient(available, line.unit)}
            </p>
          )}
        </div>
      </td>
      <td role="cell" className="text-center">
        <div className="min-w-0">
          <div className={cn(styles.quantity, "inline-flex items-center rounded-full border", quantityError && styles.quantityInvalid)}>
            <Button variant="ghost" size="icon" className="size-6 rounded-full text-primary md:size-7" disabled={disabled} aria-label={MATERIALS_TEXT.decreaseQuantity(line.name)} onClick={() => onQuantityChange(line.qty - 1)}>
              <Minus aria-hidden />
            </Button>
            <input
              type="text"
              inputMode="numeric"
              value={typedQty ?? line.qty}
              disabled={disabled}
              aria-label={REQUISITIONS_TEXT.adjustQuantity(line.name)}
              aria-invalid={quantityError ? true : undefined}
              aria-describedby={quantityError ? quantityErrorId : undefined}
              data-testid={`review-qty-${line.materialId}`}
              className={cn("h-8 w-9 min-w-0 rounded-full bg-transparent text-center tabular-nums md:w-10", unavailableText)}
              onChange={(event) => changeQuantity(filterNumericInput(event.currentTarget))}
              onBlur={() => setTypedQty(null)}
            />
            <Button variant="ghost" size="icon" className="size-6 rounded-full text-primary md:size-7" disabled={disabled || line.qty >= available} aria-label={MATERIALS_TEXT.increaseQuantity(line.name)} onClick={() => onQuantityChange(line.qty + 1)}>
              <Plus aria-hidden />
            </Button>
          </div>
          {quantityError && <p id={quantityErrorId} role="alert" className="mt-1 max-w-24 wrap-anywhere text-xs text-danger-700">{quantityError}</p>}
        </div>
      </td>
      <td role="cell" className="wrap-anywhere text-xs md:text-sm"><span className={unavailableText}>{line.unit}</span></td>
      <td role="cell" className={cn(styles.removeCell, "text-end")}>
        <Button
          variant="ghost"
          size="icon"
          className={cn(styles.remove, "size-8 text-danger-700 hover:bg-danger-50 hover:text-danger-700")}
          disabled={disabled}
          aria-label={REQUISITIONS_TEXT.removeFromCart(line.name)}
          onClick={() => onQuantityChange(0)}
        >
          <Trash2 aria-hidden />
        </Button>
      </td>
    </tr>
  );
}
