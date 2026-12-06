import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface FieldShellProps {
  id: string;
  label: ReactNode;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}

export function FieldShell({ id, label, required, hint, error, className, children }: FieldShellProps) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
        {required && (
          <span className="ml-0.5 text-danger-600" aria-hidden>
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-danger-600" data-testid={`error-${id}`}>
          {error}
        </p>
      )}
    </div>
  );
}

const CONTROL =
  "min-h-11 w-full rounded-md border bg-surface px-3 py-2 text-base text-ink placeholder:text-muted/70 disabled:bg-canvas disabled:text-muted";
const controlBorder = (error?: string) => (error ? "border-danger-600" : "border-line hover:border-primary-300");

interface CommonProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  wrapperClassName?: string;
}

export function TextField({
  label, hint, error, wrapperClassName, className, id, required, ...rest
}: CommonProps & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldShell id={fid} label={label} required={required} hint={hint} error={error} className={wrapperClassName}>
      <input
        id={fid}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fid}-error` : hint ? `${fid}-hint` : undefined}
        className={cn(CONTROL, controlBorder(error), className)}
        {...rest}
      />
    </FieldShell>
  );
}

export function SelectField({
  label, hint, error, wrapperClassName, className, id, required, children, ...rest
}: CommonProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldShell id={fid} label={label} required={required} hint={hint} error={error} className={wrapperClassName}>
      <select
        id={fid}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fid}-error` : hint ? `${fid}-hint` : undefined}
        className={cn(CONTROL, controlBorder(error), className)}
        {...rest}
      >
        {children}
      </select>
    </FieldShell>
  );
}

export function TextAreaField({
  label, hint, error, wrapperClassName, className, id, required, ...rest
}: CommonProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldShell id={fid} label={label} required={required} hint={hint} error={error} className={wrapperClassName}>
      <textarea
        id={fid}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fid}-error` : hint ? `${fid}-hint` : undefined}
        className={cn(CONTROL, "min-h-24", controlBorder(error), className)}
        {...rest}
      />
    </FieldShell>
  );
}
