"use client";

import { COMMON_TEXT } from "@/constants/common";
import { MATERIALS_TEXT } from "@/constants/materials";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, BriefcaseBusiness, DoorOpen, SlidersHorizontal } from "lucide-react";
import { api } from "@/api/endpoints";
import type { Material } from "@/api/types";
import { useDraft } from "@/providers/DraftProvider";
import { useToast } from "@/providers/ToastProvider";
import { validateRequisitionDraft, validateRequisitionHeader } from "@/lib/cart";
import { homePathFor } from "@/lib/nav";
import { useDebouncedValue } from "@/lib/hooks";
import { REQUISITION_TYPE_LABEL } from "@/lib/labels";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { RequesterNavigation } from "@/components/layout/RequesterNavigation";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Pagination } from "@/components/patterns/ListPagination";
import { Button } from "@/components/ui/shadcn/button";
import { Input } from "@/components/ui/shadcn/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/shadcn/popover";
import { PurchaseRequestDialog } from "@/features/purchase/PurchaseRequestDialog";
import { CartPanel } from "./CartPanel";
import { MaterialCard } from "./MaterialCard";
import { MaterialFilterOptions, type MaterialSort } from "./MaterialFilterOptions";
import { RequisitionTypeDialog } from "./RequisitionTypeDialog";

const PAGE_SIZE = 24;
const CATALOGUE_BATCH_SIZE = 100;

async function loadSortedCatalogue(q: string, sort: MaterialSort, signal: AbortSignal) {
  const filters = { q, sort, pageSize: CATALOGUE_BATCH_SIZE };
  const first = await api.materials(filters, signal);
  const items = [...first.items];
  // Use the server's order, including the requester's issue frequency.
  for (let page = 2; page <= Math.ceil(first.total / first.pageSize); page++) {
    const result = await api.materials({ ...filters, page }, signal);
    items.push(...result.items);
  }
  return { ...first, items };
}

/** S-02 สร้างใบเบิก: เลือกประเภท + ค้นหาวัสดุ + ตะกร้า */
export function NewRequisitionScreen({ initialPurchase }: { initialPurchase?: string }) {
  const router = useRouter();
  const toast = useToast();
  const draft = useDraft();
  const { header } = draft;
  const ready = Object.keys(validateRequisitionHeader(header)).length === 0;
  const changeButton = useRef<HTMLButtonElement>(null);
  const materialList = useRef<HTMLUListElement>(null);
  const [editingHeader, setEditingHeader] = useState(false);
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
  const source = multipleCategories ? "full" : "page";

  const rooms = useQuery({ queryKey: ["rooms"], queryFn: api.rooms, staleTime: 5 * 60_000 });
  const categories = useQuery({ queryKey: ["categories"], queryFn: api.categories, staleTime: 5 * 60_000, enabled: ready });
  const materials = useQuery({
    queryKey: ["materials", "catalogue", source, multipleCategories ? { q, sort } : { q, sort, categoryId: categoryIds[0], page }],
    queryFn: ({ signal }) => multipleCategories
      ? loadSortedCatalogue(q, sort, signal)
      : api.materials({ q, categoryId: categoryIds[0], sort, page, pageSize: PAGE_SIZE }, signal),
    placeholderData: (previous, query) => query?.queryKey[2] === source ? previous : undefined,
    enabled: ready,
  });
  const matchingMaterials = multipleCategories ? materials.data?.items.filter((item) => categoryIds.includes(item.categoryId)) : undefined;
  const filteredPage = matchingMaterials ? Math.min(page, Math.max(1, Math.ceil(matchingMaterials.length / PAGE_SIZE))) : page;
  const visiblePage = matchingMaterials
    ? {
        items: matchingMaterials.slice((filteredPage - 1) * PAGE_SIZE, filteredPage * PAGE_SIZE),
        page: filteredPage,
        pageSize: PAGE_SIZE,
        total: matchingMaterials.length,
      }
    : materials.data;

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
    if (res.ok) {
      setCartError(undefined);
      toast.success(MATERIALS_TEXT.materialAdded(material.name));
    }
    return res;
  }

  function goReview() {
    const errors = validateRequisitionDraft(header, draft.lines);
    setCartError(errors.items);
    if (Object.keys(errors).length === 0) router.push("/requisitions/new/review");
  }

  const TypeIcon = header.type === "OFFICIAL" ? BriefcaseBusiness : DoorOpen;
  const context = header.type === "OFFICIAL"
    ? header.officialTask
    : typeof header.room === "number"
      ? rooms.data?.find((room) => room.id === header.room)?.name ?? COMMON_TEXT.roomFallback(header.room)
      : header.otherLocation;

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <PageHeader title={COMMON_TEXT.newRequisition} />
      {purchase && (
        <PurchaseRequestDialog
          initialMaterial={purchase.material}
          initialMaterialId={purchase.linkedMaterialId}
          onClose={() => {
            setPurchase(null);
            if (initialPurchase) router.replace(homePathFor("REQUESTER"), { scroll: false });
          }}
        />
      )}
      {!purchase && (!ready || editingHeader) && (
        <RequisitionTypeDialog
          header={header}
          rooms={rooms}
          required={!ready}
          changeButton={changeButton}
          onCancel={() => setEditingHeader(false)}
          onConfirm={(selection) => {
            draft.setHeader(selection);
            setEditingHeader(false);
          }}
        />
      )}

      <div className="flex flex-col gap-3 lg:grid lg:flex-1 lg:grid-cols-[var(--requester-sidebar-width)_minmax(0,1fr)_16rem] lg:gap-5 lg:[--requisition-panel-height:calc(100dvh-var(--app-header-height)-3rem)] xl:grid-cols-[var(--requester-sidebar-width)_minmax(0,1fr)_17rem]">
        <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-6 lg:max-h-(--requisition-panel-height) lg:self-start lg:overflow-y-auto">
          <RequesterNavigation />
          {ready && (
            <>
              <CardSection title={COMMON_TEXT.requisitionType} className="shrink-0 p-3 sm:p-4">
                <div className="flex items-start gap-2.5">
                  <TypeIcon className="mt-0.5 size-5 shrink-0 text-primary-700" aria-hidden />
                  <div className="min-w-0 flex-1" data-testid="requisition-type-summary">
                    <p className="text-sm font-semibold text-ink">{REQUISITION_TYPE_LABEL[header.type]}</p>
                    <p className="text-xs break-words text-muted">{context}</p>
                  </div>
                  <Button
                    ref={changeButton}
                    variant="ghost"
                    size="icon"
                    className="-mr-1 -mt-1 size-9 text-primary-800"
                    aria-label={MATERIALS_TEXT.changeRequisitionType}
                    title={MATERIALS_TEXT.changeRequisitionType}
                    onClick={() => setEditingHeader(true)}
                    data-testid="change-requisition-type"
                  >
                    <ArrowLeftRight aria-hidden />
                  </Button>
                </div>
              </CardSection>

              <CardSection className="shrink-0 p-3 sm:p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 md:grid-cols-1">
                  <Input
                    aria-label={COMMON_TEXT.searchMaterials}
                    type="search"
                    placeholder={COMMON_TEXT.searchByNameOrCode}
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    data-testid="material-search"
                    id="material-search"
                  />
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
                <div className="mt-3 hidden md:block" data-testid="desktop-material-filters">
                  <MaterialFilterOptions {...filterOptions} />
                </div>
              </CardSection>
            </>
          )}
        </div>

        {ready && (
          <>
            <CardSection
              title={COMMON_TEXT.materialList}
              actions={<Button variant="outline" size="sm" className="ml-auto" onClick={() => setPurchase({})} data-testid="open-purchase-request">{COMMON_TEXT.requestPurchase}</Button>}
              className="@container/catalogue min-w-0 p-3 sm:p-5"
            >
              {materials.isLoading ? (
                <LoadingState />
              ) : materials.isError ? (
                <ErrorState error={materials.error} onRetry={() => materials.refetch()} />
              ) : visiblePage?.items.length === 0 ? (
                <EmptyState title={MATERIALS_TEXT.noMatchingMaterials} description={MATERIALS_TEXT.noMatchingMaterialsDetails} testId="materials-empty" />
              ) : (
                <>
                  <ul
                    ref={materialList}
                    aria-label={COMMON_TEXT.materialList}
                    className="grid scroll-mt-6 grid-cols-2 gap-2.5 sm:gap-3 @min-[36rem]/catalogue:grid-cols-3"
                    data-testid="material-list"
                  >
                    {visiblePage?.items.map((m) => (
                      <li key={m.id} className="flex min-w-0">
                        <MaterialCard
                          material={m}
                          inCartQty={draft.lines.find((line) => line.materialId === m.id)?.qty ?? 0}
                          onAdd={() => handleAdd(m)}
                          onSetQty={(qty) => draft.setQty(m.id, qty, m.available)}
                          onRemove={() => draft.remove(m.id)}
                          onRequestPurchase={() => setPurchase({ material: m })}
                        />
                      </li>
                    ))}
                  </ul>
                  {visiblePage && (
                    <Pagination
                      page={visiblePage.page}
                      pageSize={visiblePage.pageSize}
                      total={visiblePage.total}
                      onPage={(nextPage) => {
                        setPage(nextPage);
                        materialList.current?.scrollIntoView({ block: "start" });
                      }}
                    />
                  )}
                </>
              )}
            </CardSection>

            <CartPanel lines={draft.lines} onRemove={draft.remove} onContinue={goReview} formError={cartError} />
          </>
        )}
      </div>
    </div>
  );
}
