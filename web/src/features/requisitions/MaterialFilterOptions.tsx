import { COMMON_TEXT } from "@/constants/common";
import { MATERIAL_CATEGORY_NAME, MATERIALS_TEXT } from "@/constants/materials";
import { FileStack, House, Monitor, Package, Pencil, type LucideIcon } from "lucide-react";
import { useId } from "react";
import type { Category } from "@/api/types";

export type MaterialSort = "name" | "frequency";

const SORT_OPTIONS = [
  { value: "name", label: MATERIALS_TEXT.sortByName },
  { value: "frequency", label: MATERIALS_TEXT.sortByFrequency },
] as const;

const CATEGORY_ICONS = new Map<string, LucideIcon>([
  [MATERIAL_CATEGORY_NAME.stationery, Pencil],
  [MATERIAL_CATEGORY_NAME.paper, FileStack],
  [MATERIAL_CATEGORY_NAME.electronics, Monitor],
  [MATERIAL_CATEGORY_NAME.household, House],
]);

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
    <div className="grid gap-2">
      <fieldset className="min-w-0">
        <legend className="mb-1 text-sm font-semibold text-ink">{COMMON_TEXT.category}</legend>
        {categories.map((category) => {
          const Icon = CATEGORY_ICONS.get(category.name.trim()) ?? Package;
          return (
            <label key={category.id} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm leading-snug hover:bg-primary-50 has-checked:bg-primary-50">
              <Icon aria-hidden className="size-4 shrink-0 text-primary-700" />
              <span className="min-w-0 flex-1 break-words">{category.name}</span>
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-primary-800"
                checked={selectedCategories.includes(category.id)}
                onChange={() => onToggleCategory(category.id)}
              />
            </label>
          );
        })}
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
