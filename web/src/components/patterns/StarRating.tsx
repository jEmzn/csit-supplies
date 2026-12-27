import { useId } from "react";
import { Star } from "lucide-react";
import { SUPPLY_REVIEW_TEXT } from "@/constants/supply-reviews";
import { FieldError } from "@/components/ui/shadcn/field";
import { cn } from "@/lib/cn";

const STARS = [1, 2, 3, 4, 5] as const;
const starTone = (filled: boolean) => filled ? "fill-accent-500 text-accent-500" : "text-muted";

/** Read-only stars of one review. */
export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span role="img" aria-label={SUPPLY_REVIEW_TEXT.starsLabel(value)} className={cn("inline-flex align-middle", className)}>
      {STARS.map((star) => <Star key={star} aria-hidden className={cn("size-4", starTone(star <= value))} />)}
    </span>
  );
}

/** 1-5 star choice: a native radio group, so arrow keys and screen readers work. */
export function StarRatingField({ label, value, onChange, error }: {
  label: string;
  value: number | null;
  onChange: (value: number) => void;
  error?: string;
}) {
  const id = useId();
  return (
    <fieldset className="min-w-0" aria-describedby={error ? `${id}-error` : undefined} data-testid="star-rating">
      <legend className="mb-1 text-sm font-medium">
        {label}<span className="ml-0.5 text-danger-600" aria-hidden>*</span>
      </legend>
      <div className="flex">
        {STARS.map((star) => (
          <label key={star} className="relative flex size-11 cursor-pointer items-center justify-center rounded-md has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-500">
            <input
              type="radio"
              name={id}
              value={star}
              checked={value === star}
              onChange={() => onChange(star)}
              aria-label={SUPPLY_REVIEW_TEXT.starOption(star)}
              className="sr-only"
              required
              data-testid={`star-${star}`}
            />
            <Star aria-hidden className={cn("size-8", starTone(value !== null && star <= value))} />
          </label>
        ))}
      </div>
      {error && <FieldError id={`${id}-error`} data-testid="star-error">{error}</FieldError>}
    </fieldset>
  );
}
