import { COMMON_TEXT } from "@/constants/common";
import { Children, isValidElement, useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/shadcn/field";
import { Input } from "@/components/ui/shadcn/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/shadcn/select";
import { Textarea } from "@/components/ui/shadcn/textarea";

interface FieldShellProps {
  id: string;
  label: ReactNode;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  className?: string;
  hideLabel?: boolean;
  children: ReactNode;
}

export function FieldShell({ id, label, required, hint, error, className, hideLabel, children }: FieldShellProps) {
  return (
    <Field className={className}>
      <FieldLabel htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
        {required && (
          <span className="ml-0.5 text-danger-600" aria-hidden>
            {COMMON_TEXT.requiredMark}
          </span>
        )}
      </FieldLabel>
      {children}
      {hint && !error && (
        <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>
      )}
      {error && (
        <FieldError id={`${id}-error`} data-testid={`error-${id}`}>{error}</FieldError>
      )}
    </Field>
  );
}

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
      <Input
        id={fid}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fid}-error` : hint ? `${fid}-hint` : undefined}
        className={className}
        {...rest}
      />
    </FieldShell>
  );
}

interface SelectFieldProps extends CommonProps {
  defaultOpen?: boolean;
  value: string | number;
  onValueChange: (value: string) => void;
  id?: string;
  className?: string;
  required?: boolean;
  disabled?: boolean;
  hideLabel?: boolean;
  children: ReactNode;
  "data-testid"?: string;
}

const optionKey = (value: string | number) => `option:${value}`;

export function SelectField({
  label, hint, error, wrapperClassName, className, id, required, disabled,
  hideLabel, value, onValueChange, children, defaultOpen, "data-testid": testId,
}: SelectFieldProps) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldShell id={fid} label={label} required={required} hint={hint} error={error} className={wrapperClassName} hideLabel={hideLabel}>
      <Select value={optionKey(value)} onValueChange={(next) => onValueChange(next.slice("option:".length))} required={required} disabled={disabled} defaultOpen={defaultOpen}>
        <SelectTrigger id={fid} className={className} data-testid={testId} aria-invalid={error ? true : undefined} aria-describedby={error ? `${fid}-error` : hint ? `${fid}-hint` : undefined}>
          <SelectValue placeholder={COMMON_TEXT.selectFromList} />
        </SelectTrigger>
        <SelectContent>
          {Children.map(children, (child) => {
            if (!isValidElement<{ value: string | number; children: ReactNode; disabled?: boolean }>(child) || child.type !== "option") return null;
            const { value: option, children: text, disabled } = child.props;
            return <SelectItem value={optionKey(option)} data-option-value={String(option)} disabled={disabled}>{text}</SelectItem>;
          })}
        </SelectContent>
      </Select>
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
      <Textarea
        id={fid}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fid}-error` : hint ? `${fid}-hint` : undefined}
        className={className}
        {...rest}
      />
    </FieldShell>
  );
}
