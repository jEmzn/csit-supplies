"use client";

import { useId, useRef, useState } from "react";
import type { Category } from "@/api/types";
import { ChevronDown } from "lucide-react";
import { FieldShell } from "@/components/patterns/FormFields";
import { Input } from "@/components/ui/shadcn/input";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/shadcn/popover";
import { COMMON_TEXT } from "@/constants/common";
import { STOCK_TEXT } from "@/constants/stock";
import { cn } from "@/lib/cn";

export function categoryKey(name: string) {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function MaterialCategoryField({ categories, value, onChange, className, error, disabled, hideLabel }: {
  categories: Category[];
  value: string;
  onChange: (value: string) => void;
  className: string;
  error?: string;
  disabled: boolean;
  hideLabel: boolean;
}) {
  const fieldId = useId();
  const listId = `${fieldId}-options`;
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [filtering, setFiltering] = useState(false);
  const query = categoryKey(value);
  const options = categories
    .filter(({ name }) => !filtering || categoryKey(name).includes(query))
    .map(({ name }) => ({ value: name, label: name }));
  const typedName = value.trim();
  if (query && !categories.some(({ name }) => categoryKey(name) === query)) {
    options.push({ value: typedName, label: STOCK_TEXT.newCategoryOption(typedName) });
  }
  const expanded = open && !disabled && options.length > 0;

  function changeOpen(next: boolean) {
    setOpen(next);
    setFiltering(false);
    setActive(-1);
  }

  function choose(name: string) {
    onChange(name);
    changeOpen(false);
  }

  return (
    <Popover open={expanded} onOpenChange={changeOpen}>
      <FieldShell id={fieldId} label={COMMON_TEXT.category} hideLabel={hideLabel} error={error}>
        <PopoverAnchor asChild>
          <div className="relative min-w-0">
            <Input id={fieldId} ref={input} placeholder={hideLabel ? COMMON_TEXT.category : undefined}
              className={cn(className, "pr-8")} aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${fieldId}-error` : undefined}
              role="combobox" aria-autocomplete="list" aria-required="true" aria-expanded={expanded}
              aria-controls={expanded ? listId : undefined}
              aria-activedescendant={expanded && options[active] ? `${listId}-${active}` : undefined}
              autoComplete="off" maxLength={120} disabled={disabled} value={value}
              onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
              onChange={(event) => {
                onChange(event.currentTarget.value);
                setFiltering(true);
                setOpen(true);
                setActive(-1);
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  setOpen(true);
                  setActive((index) => event.key === "ArrowDown"
                    ? Math.min(index + 1, options.length - 1)
                    : Math.max(index - 1, 0));
                } else if (event.key === "Enter" && expanded) {
                  event.preventDefault();
                  choose(options[active]?.value ?? typedName);
                }
              }}
            />
            <PopoverTrigger type="button" tabIndex={-1} disabled={disabled || options.length === 0}
              aria-label={STOCK_TEXT.chooseCategory} onMouseDown={(event) => event.preventDefault()}
              className="absolute inset-y-0 right-0 grid w-8 place-items-center rounded-card text-muted hover:text-primary">
              <ChevronDown aria-hidden className="size-4" />
            </PopoverTrigger>
          </div>
        </PopoverAnchor>
      </FieldShell>
      <PopoverContent id={listId} role="listbox" aria-label={COMMON_TEXT.category} sideOffset={4}
        className="max-h-64 min-w-(--radix-popover-trigger-width) rounded-card p-1"
        onOpenAutoFocus={(event) => event.preventDefault()} onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => { if (event.target === input.current) event.preventDefault(); }}>
        {options.map((option, index) => (
          <button type="button" key={option.value} id={`${listId}-${index}`} tabIndex={-1}
            role="option" aria-selected={active === index}
            className={cn("block w-full rounded-card px-2 py-1.5 text-left text-sm wrap-break-word hover:bg-primary-50", active === index && "bg-primary-50")}
            onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option.value)}>
            {option.label}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
