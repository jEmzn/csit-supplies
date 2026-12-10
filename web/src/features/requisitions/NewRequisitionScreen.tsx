"use client";

import { COMMON_TEXT } from "@/constants/common";
import { MATERIALS_TEXT } from "@/constants/materials";
import { Fragment, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Search, ShoppingCart, SlidersHorizontal } from "lucide-react";
import { api, type MaterialQuery } from "@/api/endpoints";
import type { Material } from "@/api/types";
import { useDraft } from "@/providers/DraftProvider";
import { validateRequisitionItems } from "@/lib/cart";
import { homePathFor } from "@/lib/nav";
import { useDebouncedValue } from "@/lib/hooks";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { RequesterNavigation } from "@/components/layout/RequesterNavigation";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Pagination } from "@/components/patterns/ListPagination";
import { Button } from "@/components/ui/shadcn/button";
import { Card, CardHeader } from "@/components/ui/shadcn/card";
import { Input } from "@/components/ui/shadcn/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/shadcn/popover";
import { PurchaseRequestDialog } from "@/features/purchase/PurchaseRequestDialog";
import { CartPanel } from "./CartPanel";
import { MaterialCard } from "./MaterialCard";
import { MaterialFilterOptions, type MaterialSort } from "./MaterialFilterOptions";

const PAGE_SIZE = 24;
const CATALOGUE_BATCH_SIZE = 100;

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
      <div className="flex flex-1 flex-col gap-3 lg:grid lg:grid-cols-[var(--requester-sidebar-width)_minmax(0,1fr)_16rem] lg:gap-5 lg:[--requisition-panel-height:calc(100dvh-var(--app-header-height)-3rem)] xl:grid-cols-[var(--requester-sidebar-width)_minmax(0,1fr)_17rem]">
        <div className="hidden min-w-0 flex-col gap-3 md:flex lg:sticky lg:top-6 lg:max-h-(--requisition-panel-height) lg:self-start lg:overflow-y-auto">
          <RequesterNavigation />
          <CardSection className="shrink-0 p-3 sm:p-4">
            <div data-testid="desktop-material-filters">
              <MaterialFilterOptions {...filterOptions} />
            </div>
          </CardSection>
        </div>

        <div ref={catalogue} className="flex min-w-0 flex-1 scroll-mt-5 flex-col sm:scroll-mt-6">
          <div className="sticky top-5 z-20 bg-canvas before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-5 before:bg-canvas sm:top-6 sm:before:h-6">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2 rounded-t-lg border border-line bg-surface p-3 sm:px-5 sm:py-4" data-testid="material-list-header">
              <h2 className="text-lg font-bold text-primary-800">{COMMON_TEXT.materialList}</h2>
              <div className="order-last flex w-full min-w-0 items-center gap-2 md:order-none md:ml-auto md:w-auto md:flex-[0_1_20rem]">
                <div className="relative min-w-0 flex-1">
                  <Search aria-hidden className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted" />
                  <Input
                    aria-label={COMMON_TEXT.searchMaterials}
                    type="search"
                    placeholder={COMMON_TEXT.searchByNameOrCode}
                    className="rounded-full ps-9"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    data-testid="material-search"
                    id="material-search"
                  />
                </div>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant={categoryIds.length || sort !== "name" ? "secondary" : "outline"}
                      size="icon"
                      className="md:hidden"
                      aria-label={MATERIALS_TEXT.filter}
                      title={MATERIALS_TEXT.filters}
                      data-testid="material-filters"
                    >
                      <SlidersHorizontal aria-hidden />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" aria-label={MATERIALS_TEXT.filters} className="w-60 md:hidden">
                    <MaterialFilterOptions {...filterOptions} />
                  </PopoverContent>
                </Popover>
              </div>
              <Button variant="accent" size="sm" className="ml-auto md:ml-0" onClick={() => setPurchase({})} data-testid="open-purchase-request">
                <ShoppingCart aria-hidden />
                {COMMON_TEXT.requestPurchase}
              </Button>
            </CardHeader>
          </div>

          <Card className="@container/catalogue min-w-0 flex-1 gap-0 rounded-t-none border-t-0 p-3 shadow-none sm:p-5">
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
                  className="grid grid-cols-2 gap-2.5 sm:gap-3 @min-[36rem]/catalogue:grid-cols-3"
                  data-testid="material-list"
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
          </Card>
        </div>

        <CartPanel lines={draft.lines} onRemove={draft.remove} onContinue={goReview} formError={cartError} />
      </div>
    </div>
  );
}
