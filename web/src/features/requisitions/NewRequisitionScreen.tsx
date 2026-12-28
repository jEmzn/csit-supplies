"use client";

import { COMMON_TEXT } from "@/constants/common";
import { MATERIALS_TEXT } from "@/constants/materials";
import { Fragment, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { LayoutGrid, List, Search, ShoppingCart, SlidersHorizontal } from "lucide-react";
import { api, type MaterialQuery } from "@/api/endpoints";
import type { Material } from "@/api/types";
import { useDraft } from "@/providers/DraftProvider";
import { validateRequisitionItems } from "@/lib/cart";
import { homePathFor } from "@/lib/nav";
import { useDebouncedValue } from "@/lib/hooks";
import { cn } from "@/lib/cn";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Pagination } from "@/components/patterns/ListPagination";
import { Button } from "@/components/ui/shadcn/button";
import { Input } from "@/components/ui/shadcn/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/shadcn/popover";
import { PurchaseRequestDialog } from "@/features/purchase/PurchaseRequestDialog";
import { CartPanel } from "./CartPanel";
import { MaterialCard, type MaterialView } from "./MaterialCard";
import { MaterialFilterOptions, type MaterialSort } from "./MaterialFilterOptions";

const PAGE_SIZE = 24;
const CATALOGUE_BATCH_SIZE = 100;
const MATERIAL_VIEWS = [
  { value: "grid", label: MATERIALS_TEXT.gridView, icon: LayoutGrid },
  { value: "list", label: MATERIALS_TEXT.listView, icon: List },
] as const;

async function loadSortedCatalogue(query: Pick<MaterialQuery, "q" | "sort" | "categoryId">, signal: AbortSignal) {
  const filters = { ...query, pageSize: CATALOGUE_BATCH_SIZE };
  const first = await api.materials(filters, signal);
  const items = [...first.items];
  // Use the server's order, including the requester's issue frequency.
  for (let page = 2; page <= Math.ceil(first.total / first.pageSize); page++) {
    const result = await api.materials({ ...filters, page }, signal);
    items.push(...result.items);
  }
  return items;
}

function groupByCategory(items: Material[]): Material[] {
  const categories = new Map<number, Material[]>();
  for (const item of items) {
    const group = categories.get(item.categoryId);
    if (group) group.push(item);
    else categories.set(item.categoryId, [item]);
  }
  return Array.from(categories.values()).flat();
}

function orderCatalogue(items: Material[], categoryIds: number[]): Material[] {
  const available: Material[] = [];
  const unavailable: Material[] = [];
  for (const item of items) {
    if (categoryIds.length && !categoryIds.includes(item.categoryId)) continue;
    (item.available > 0 ? available : unavailable).push(item);
  }

  // Preserve the server's name or frequency order within each category and stock group.
  return categoryIds.length > 1
    ? [...groupByCategory(available), ...groupByCategory(unavailable)]
    : [...available, ...unavailable];
}

/** S-02 ค้นหาวัสดุและจัดรายการในตะกร้าใบเบิกวัสดุ */
export function NewRequisitionScreen({ initialPurchase }: { initialPurchase?: string }) {
  const router = useRouter();
  const draft = useDraft();
  const catalogue = useRef<HTMLDivElement>(null);
  const [cartError, setCartError] = useState<string>();
  const [purchase, setPurchase] = useState<{ material?: Material; linkedMaterialId?: number | null } | null>(() => {
    if (!initialPurchase) return null;
    const id = Number(initialPurchase);
    return { linkedMaterialId: Number.isSafeInteger(id) && id > 0 ? id : null };
  });

  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim(), 300);
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [sort, setSort] = useState<MaterialSort>("name");
  const [view, setView] = useState<MaterialView>("grid");
  const [page, setPage] = useState(1);
  const multipleCategories = categoryIds.length > 1;
  const query = { q, sort, categoryId: categoryIds.length === 1 ? categoryIds[0] : undefined };

  const categories = useQuery({ queryKey: ["categories"], queryFn: api.categories, staleTime: 5 * 60_000 });
  const materials = useQuery({
    queryKey: ["materials", "catalogue", query],
    queryFn: ({ signal }) => loadSortedCatalogue(query, signal),
    placeholderData: (previous) => previous,
  });
  const orderedMaterials = orderCatalogue(materials.data ?? [], categoryIds);
  const visiblePage = Math.min(page, Math.max(1, Math.ceil(orderedMaterials.length / PAGE_SIZE)));
  const visibleItems = orderedMaterials.slice((visiblePage - 1) * PAGE_SIZE, visiblePage * PAGE_SIZE);

  const filterOptions = {
    categories: categories.data ?? [],
    selectedCategories: categoryIds,
    onToggleCategory: (id: number) => {
      setCategoryIds((previous) => previous.includes(id) ? previous.filter((category) => category !== id) : [...previous, id]);
      setPage(1);
    },
    sort,
    onSort: (value: MaterialSort) => {
      setSort(value);
      setPage(1);
    },
  };

  function handleAdd(material: Material) {
    const res = draft.addMaterial(material, 1);
    if (res.ok) setCartError(undefined);
    return res;
  }

  function goReview() {
    const error = validateRequisitionItems(draft.lines);
    setCartError(error);
    if (!error) router.push("/requisitions/new/review");
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <PageHeader title={COMMON_TEXT.newRequisition} />
      {purchase && (
        <PurchaseRequestDialog
          initialMaterial={purchase.material}
          initialMaterialId={purchase.linkedMaterialId}
          initialUsage={draft.header}
          onClose={() => {
            setPurchase(null);
            if (initialPurchase) router.replace(homePathFor("REQUESTER"), { scroll: false });
          }}
        />
      )}
      <div className="flex flex-1 flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_16rem] lg:[--requisition-panel-height:calc(100dvh-var(--app-header-height)-var(--catalogue-offset)*2)] xl:grid-cols-[var(--requester-sidebar-width)_minmax(0,1fr)_17rem]">
        <div className="hidden min-w-0 xl:sticky xl:top-(--catalogue-offset) xl:block xl:max-h-(--requisition-panel-height) xl:self-start xl:overflow-y-auto">
          <CardSection className="p-3 sm:p-3">
            <div data-testid="desktop-material-filters">
              <MaterialFilterOptions {...filterOptions} />
            </div>
          </CardSection>
        </div>

        <div ref={catalogue} className="flex min-w-0 flex-1 scroll-mt-(--catalogue-offset) flex-col">
          <div className="sticky top-(--catalogue-offset) z-20 isolate flex flex-col gap-2 bg-canvas pb-2 before:pointer-events-none before:absolute before:-inset-x-1.5 before:-top-(--catalogue-offset) before:bottom-0 before:-z-10 before:bg-canvas xl:flex-row xl:items-center" data-testid="material-list-header">
              <div className="relative min-w-0 flex-1">
                <Search aria-hidden className="pointer-events-none absolute inset-y-0 inset-s-3 my-auto size-4 text-muted" />
                <Input
                  aria-label={COMMON_TEXT.searchMaterials}
                  type="search"
                  placeholder={COMMON_TEXT.searchByNameOrCode}
                  className="w-full rounded-full ps-9"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  data-testid="material-search"
                  id="material-search"
                />
              </div>

            <div className="flex shrink-0 items-center justify-end gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant={categoryIds.length || sort !== "name" ? "secondary" : "outline"}
                    size="icon"
                    className="me-auto border border-line xl:hidden"
                    aria-label={MATERIALS_TEXT.filter}
                    title={MATERIALS_TEXT.filters}
                    data-testid="material-filters"
                  >
                    <SlidersHorizontal aria-hidden />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" aria-label={MATERIALS_TEXT.filters} className="w-60 xl:hidden">
                  <MaterialFilterOptions {...filterOptions} />
                </PopoverContent>
              </Popover>
              <Button
                variant="ghost"
                size="sm"
                className="min-h-11 gap-1.5 border border-line bg-canvas px-2.5 text-primary"
                onClick={() => setPurchase({})}
                data-testid="open-purchase-request"
              >
                <ShoppingCart aria-hidden />
                {COMMON_TEXT.requestPurchase}
              </Button>
              <div role="group" aria-label={MATERIALS_TEXT.viewLabel} className="flex rounded-md border border-line bg-primary-50 p-0.5">
                {MATERIAL_VIEWS.map(({ value, label, icon: Icon }) => (
                  <Button
                    key={value}
                    variant="ghost"
                    size="icon"
                    className={cn("size-9.5 rounded-sm", view === value ? "bg-surface text-primary hover:bg-surface" : "text-muted")}
                    aria-label={label}
                    aria-pressed={view === value}
                    title={label}
                    onClick={() => setView(value)}
                  >
                    <Icon aria-hidden />
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <div className="@container/catalogue min-w-0 flex-1">
            {materials.isLoading || (materials.isPlaceholderData && visibleItems.length === 0) ? (
              <LoadingState />
            ) : materials.isError ? (
              <ErrorState error={materials.error} onRetry={() => materials.refetch()} />
            ) : visibleItems.length === 0 ? (
              <EmptyState title={MATERIALS_TEXT.noMatchingMaterials} description={MATERIALS_TEXT.noMatchingMaterialsDetails} testId="materials-empty" />
            ) : (
              <>
                <ul
                  aria-label={COMMON_TEXT.materialList}
                  className={cn(
                    "grid gap-1.5 sm:gap-2.5",
                    view === "grid"
                      ? "items-start grid-cols-2 @min-[32rem]/catalogue:grid-cols-3 @min-[41.5rem]/catalogue:grid-cols-4 @min-[64rem]/catalogue:grid-cols-5"
                      : "grid-cols-1",
                  )}
                  data-testid="material-list"
                  data-view={view}
                >
                  {visibleItems.map((material, index) => {
                    const previous = visibleItems[index - 1];
                    const unavailable = material.available <= 0;
                    const startsGroup = !previous || previous.categoryId !== material.categoryId || (previous.available <= 0) !== unavailable;
                    return (
                      <Fragment key={material.id}>
                        {multipleCategories && startsGroup && (
                          <li className="col-span-full rounded-md bg-primary-50 px-3 py-1.5 text-sm font-semibold text-primary" data-testid="material-group">
                            <h3 className="flex flex-wrap items-center gap-x-2">
                              {material.categoryName}
                              {unavailable && <span className="text-xs font-normal text-muted">{MATERIALS_TEXT.outOfStockGroup}</span>}
                            </h3>
                          </li>
                        )}
                        <li className="flex min-w-0">
                          <MaterialCard
                            material={material}
                            view={view}
                            inCartQty={draft.lines.find((line) => line.materialId === material.id)?.qty ?? 0}
                            onAdd={() => handleAdd(material)}
                            onSetQty={(qty) => draft.setQty(material.id, qty, material.available)}
                            onRemove={() => draft.remove(material.id)}
                            onRequestPurchase={() => setPurchase({ material })}
                          />
                        </li>
                      </Fragment>
                    );
                  })}
                </ul>
                <Pagination
                  page={visiblePage}
                  pageSize={PAGE_SIZE}
                  total={orderedMaterials.length}
                  onPage={(nextPage) => {
                    setPage(nextPage);
                    catalogue.current?.scrollIntoView?.({ block: "start" });
                  }}
                />
              </>
            )}
          </div>
        </div>

        <CartPanel lines={draft.lines} onRemove={draft.remove} onContinue={goReview} formError={cartError} />
      </div>
    </div>
  );
}
