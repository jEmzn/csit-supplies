import { COMMON_TEXT } from "@/constants/common";
import { Children, isValidElement, useId, useState, type ComponentProps, type ReactNode, type TextareaHTMLAttributes } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/shadcn/field";
import { Input } from "@/components/ui/shadcn/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/shadcn/select";
import { Textarea } from "@/components/ui/shadcn/textarea";

interface FieldShellProps {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  className?: string;
  hideLabel?: boolean;
  children: ReactNode;
}

export function FieldShell({ id, label, hint, error, className, hideLabel, children }: FieldShellProps) {
  return (
    <Field className={className}>
      <FieldLabel htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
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
  label, hint, error, wrapperClassName, className, id, required, hideLabel, ...rest
}: CommonProps & ComponentProps<"input"> & { hideLabel?: boolean }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldShell id={fid} label={label} hint={hint} error={error} className={wrapperClassName} hideLabel={hideLabel}>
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
  openOnClick?: boolean;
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
  hideLabel, value, onValueChange, children, defaultOpen, openOnClick, "data-testid": testId,
}: SelectFieldProps) {
  const auto = useId();
  const fid = id ?? auto;
  const [open, setOpen] = useState(defaultOpen ?? false);
  return (
    <FieldShell id={fid} label={label} hint={hint} error={error} className={wrapperClassName} hideLabel={hideLabel}>
      <Select value={optionKey(value)} onValueChange={(next) => onValueChange(next.slice("option:".length))}
        required={required} disabled={disabled} {...(openOnClick ? { open, onOpenChange: setOpen } : { defaultOpen })}>
        <SelectTrigger id={fid} className={className} data-testid={testId} aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fid}-error` : hint ? `${fid}-hint` : undefined}
          onPointerDown={openOnClick ? (event) => {
            // Open after the pointer is released so the release cannot dismiss the menu.
            if (event.pointerType === "mouse" && event.button === 0 && !event.ctrlKey) event.preventDefault();
          } : undefined}
          onClick={openOnClick ? (event) => {
            event.preventDefault();
            setOpen(true);
          } : undefined}>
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
  label, hint, error, wrapperClassName, className, id, required, hideLabel, ...rest
}: CommonProps & TextareaHTMLAttributes<HTMLTextAreaElement> & { hideLabel?: boolean }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldShell id={fid} label={label} hint={hint} error={error} className={wrapperClassName} hideLabel={hideLabel}>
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
