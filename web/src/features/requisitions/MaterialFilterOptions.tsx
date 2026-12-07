import { COMMON_TEXT } from "@/constants/common";
import { MATERIALS_TEXT } from "@/constants/materials";
import { useId } from "react";
import type { Category } from "@/api/types";

export type MaterialSort = "name" | "frequency";

const SORT_OPTIONS = [
  { value: "name", label: MATERIALS_TEXT.sortByName },
  { value: "frequency", label: MATERIALS_TEXT.sortByFrequency },
] as const;

interface Props {
  categories: Category[];
  selectedCategories: number[];
  onToggleCategory: (id: number) => void;
  sort: MaterialSort;
  onSort: (sort: MaterialSort) => void;
}

export function MaterialFilterOptions({ categories, selectedCategories, onToggleCategory, sort, onSort }: Props) {
  const sortGroup = useId();

  return (
    <div className="grid gap-3">
      <fieldset className="min-w-0">
        <legend className="mb-1 text-sm font-semibold text-ink">{COMMON_TEXT.category}</legend>
        {categories.map((category) => (
          <label key={category.id} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-1 text-sm hover:bg-primary-50">
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-primary-800"
              checked={selectedCategories.includes(category.id)}
              onChange={() => onToggleCategory(category.id)}
            />
            <span className="min-w-0 break-words">{category.name}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="min-w-0 border-t border-line pt-2">
        <legend className="sr-only">{MATERIALS_TEXT.sortBy}</legend>
        <p className="mb-1 text-sm font-semibold text-ink" aria-hidden>{MATERIALS_TEXT.sortBy}</p>
        {SORT_OPTIONS.map(({ value, label }) => (
          <label key={value} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-1 text-sm hover:bg-primary-50">
            <input
              type="radio"
              name={sortGroup}
              className="size-4 shrink-0 accent-primary-800"
              value={value}
              checked={sort === value}
              onChange={() => onSort(value)}
            />
            {label}
          </label>
        ))}
      </fieldset>
    </div>
  );
}
