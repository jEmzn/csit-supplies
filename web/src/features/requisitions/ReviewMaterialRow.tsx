import { useState } from "react";
import { Minus, Package, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/shadcn/button";
import { COMMON_TEXT } from "@/constants/common";
import { MATERIALS_TEXT } from "@/constants/materials";
import { REQUISITIONS_TEXT } from "@/constants/requisitions";
import { parseQty, type CartLine } from "@/lib/cart";
import { cn } from "@/lib/cn";

interface Props {
  line: CartLine;
  available: number;
  imageUrl?: string | null;
  disabled: boolean;
  onQuantityChange: (quantity: number) => void;
}

export function ReviewMaterialRow({ line, available, imageUrl, disabled, onQuantityChange }: Props) {
  const [failedImage, setFailedImage] = useState<string>();
  const [typedQty, setTypedQty] = useState<string | null>(null);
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

  return (
    <tr
      data-testid="review-row"
      data-material-id={line.materialId}
      data-conflict={isShort}
      className={cn("transition-colors max-md:relative", outOfStock ? "bg-neutral-100 hover:bg-neutral-200" : "hover:bg-primary-50")}
    >
      <td data-label="">
        <div className="flex items-center gap-2 text-left max-md:pe-8 md:gap-3">
          <div className={cn("grid size-10 shrink-0 place-items-center overflow-hidden rounded-md bg-primary-50 text-primary-500 sm:size-12", outOfStock && "grayscale")}>
            {imageUrl && imageUrl !== failedImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageUrl} alt="" loading="lazy" className="size-full object-cover" onError={() => setFailedImage(imageUrl)} data-testid="review-material-image" />
            ) : <Package aria-hidden className="size-5" />}
          </div>
          <span className={cn("wrap-break-word", unavailableText)}>{line.code}</span>
        </div>
      </td>
      <td data-label={COMMON_TEXT.materialName}>
        <div className="min-w-0 wrap-break-word">
          <div className={unavailableText}>
            <span className="font-semibold">{line.name}</span>
            {line.model && <span className="block text-xs text-muted">{line.model}</span>}
          </div>
          {isShort && (
            <p className={cn("mt-0.5 text-xs font-semibold", outOfStock ? "text-neutral-600" : "text-danger-700")} data-testid="conflict-note">
              {outOfStock ? REQUISITIONS_TEXT.reviewOutOfStock : REQUISITIONS_TEXT.reviewInsufficient(available, line.unit)}
            </p>
          )}
        </div>
      </td>
      <td className="num" data-label={REQUISITIONS_TEXT.requestedQuantity}>
        <div className="min-w-0">
          <div className={cn("inline-flex items-center gap-0.5 rounded-full border bg-surface p-0.5", quantityError ? "border-danger-600" : "border-line")}>
            <Button variant="ghost" size="icon" className="size-8 rounded-full text-primary" disabled={disabled} aria-label={MATERIALS_TEXT.decreaseQuantity(line.name)} onClick={() => onQuantityChange(line.qty - 1)}>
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
              className={cn("h-8 w-10 min-w-0 rounded-full bg-transparent px-1 text-center tabular-nums", unavailableText)}
              onChange={(event) => changeQuantity(event.target.value)}
              onBlur={() => setTypedQty(null)}
            />
            <Button variant="ghost" size="icon" className="size-8 rounded-full text-primary" disabled={disabled || line.qty >= available} aria-label={MATERIALS_TEXT.increaseQuantity(line.name)} onClick={() => onQuantityChange(line.qty + 1)}>
              <Plus aria-hidden />
            </Button>
          </div>
          {quantityError && <p id={quantityErrorId} role="alert" className="mt-1 text-xs text-danger-700">{quantityError}</p>}
        </div>
      </td>
      <td data-label={COMMON_TEXT.unit} className="max-md:border-b-0"><span className={unavailableText}>{line.unit}</span></td>
      <td data-label="" className="text-end max-md:absolute max-md:end-2 max-md:top-2 max-md:w-auto max-md:p-0">
        <Button
          variant="ghost"
          size="icon"
          className="size-8 text-danger-700 hover:bg-danger-50 hover:text-danger-700"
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
