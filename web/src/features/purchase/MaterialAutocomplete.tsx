"use client";

import { COMMON_TEXT } from "@/constants/common";
import { PURCHASE_TEXT } from "@/constants/purchase";
import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import type { Material } from "@/api/types";
import { useDebouncedValue } from "@/lib/hooks";
import { Button } from "@/components/ui/shadcn/button";
import { cn } from "@/lib/cn";

interface Props {
  selected: Material | null;
  onSelect: (m: Material | null) => void;
  error?: string;
}

/** Autocomplete over GET /materials?q (select exactly one material). */
export function MaterialAutocomplete({ selected, onSelect, error }: Props) {
  const uid = useId();
  const listId = `${uid}-list`;
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const q = useDebouncedValue(text.trim(), 300);

  const results = useQuery({
    queryKey: ["materials", "autocomplete", q],
    queryFn: () => api.materials({ q, pageSize: 8 }),
    enabled: open && !selected,
  });
  const items = results.data?.items ?? [];

  function choose(m: Material) {
    onSelect(m);
    setOpen(false);
    setText("");
    setActive(-1);
  }

  if (selected) {
    return (
      <div className="flex flex-col gap-1">
        <span className="text-sm font-semibold text-ink">{COMMON_TEXT.material}</span>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary-300 bg-primary-50 px-3 py-2" data-testid="selected-material">
          <span>
            <span className="font-semibold" data-testid="selected-material-name">
              {selected.name}
            </span>
            <span className="block text-sm text-muted">
              {PURCHASE_TEXT.selectedMaterialSummary(selected.code, selected.unit)}
            </span>
            <span className="block text-sm font-semibold text-primary-800" data-testid="selected-material-available">
              {PURCHASE_TEXT.availableNow(Math.max(0, selected.available), selected.unit)}
            </span>
          </span>
          <Button variant="outline" size="sm" onClick={() => onSelect(null)} data-testid="clear-material">
            {PURCHASE_TEXT.changeMaterial}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col gap-1">
      <label htmlFor={`${uid}-input`} className="text-sm font-semibold text-ink">
        {COMMON_TEXT.searchMaterials}<span className="ml-0.5 text-danger-600" aria-hidden>{COMMON_TEXT.requiredMark}</span>
      </label>
      <input
        id={`${uid}-input`}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={error ? true : undefined}
        aria-activedescendant={active >= 0 ? `${uid}-opt-${active}` : undefined}
        autoComplete="off"
        placeholder={PURCHASE_TEXT.materialSearchExample}
        value={text}
        data-testid="material-autocomplete"
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, items.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter" && active >= 0 && items[active]) {
            e.preventDefault();
            choose(items[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={cn("min-h-11 w-full rounded-md border bg-surface px-3 py-2", error ? "border-danger-600" : "border-line")}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={PURCHASE_TEXT.materialResults}
          className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-md border border-line bg-surface shadow-pop"
          data-testid="autocomplete-list"
        >
          {results.isLoading ? (
            <li className="px-3 py-2 text-muted">{PURCHASE_TEXT.searching}</li>
          ) : items.length === 0 ? (
            <li className="px-3 py-2 text-muted" data-testid="autocomplete-empty">
              {PURCHASE_TEXT.noMaterialResults}
            </li>
          ) : (
            items.map((m, i) => (
              <li
                key={m.id}
                id={`${uid}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                data-testid="autocomplete-option"
                data-material-id={m.id}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(m);
                }}
                className={cn("cursor-pointer px-3 py-2 hover:bg-primary-50", i === active && "bg-primary-50")}
              >
                <span className="font-semibold">{m.name}</span>
                <span className="block text-sm text-muted">
                  {m.code}{COMMON_TEXT.middleDot}{PURCHASE_TEXT.availableNow(Math.max(0, m.available), m.unit)}
                  {m.available <= 0 ? PURCHASE_TEXT.outOfStockSuffix : ""}
                </span>
              </li>
            ))
          )}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-600" data-testid="error-material">
          {error}
        </p>
      )}
    </div>
  );
}
