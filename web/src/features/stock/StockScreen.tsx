"use client";

import { COMMON_TEXT } from "@/constants/common";
import { STOCK_TEXT } from "@/constants/stock";
import { FUND_SOURCE_LABEL, FUND_SOURCES } from "@/constants/status-labels";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Ellipsis, PackagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "@/api/endpoints";
import type { Category, Material } from "@/api/types";
import { TableViewport } from "@/components/patterns/TableViewport";
import { MaterialThumbnail } from "@/components/patterns/MaterialThumbnail";
import { formatThaiDate } from "@/lib/date";
import { useDebouncedValue } from "@/lib/hooks";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/shadcn/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/shadcn/dropdown-menu";
import { CardSection, PageHeader } from "@/components/patterns/PageSections";
import { SelectField, TextField } from "@/components/patterns/FormFields";
import { EmptyState, ErrorState, LoadingState } from "@/components/patterns/AsyncState";
import { Pagination } from "@/components/patterns/ListPagination";
import { Tabs } from "@/components/patterns/FilterTabs";
import { Pill } from "@/components/patterns/StatusBadge";
import { RemoveMaterialDialog } from "./MaterialDialogs";
import { MaterialFormDialog } from "./MaterialFormDialog";
import { ReceiveModal } from "./ReceiveModal";

type TabValue = "balance" | "history";
type MaterialDialog = { kind: "create" } | { kind: "edit" | "remove"; material: Material };
const formatUnitPrice = new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB" });

function BalanceTab({ categories, onReceive, onManage, receiveAction }: {
  categories: Category[];
  onReceive: (materialId: number) => void;
  onManage: (dialog: MaterialDialog) => void;
  receiveAction: ReactNode;
}) {
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const q = useDebouncedValue(search.trim(), 300);
  const list = useQuery({
    queryKey: ["materials", "stock", q, categoryId],
    queryFn: () => api.materials({ q, categoryId: categoryId ? Number(categoryId) : undefined, pageSize: 100 }),
    placeholderData: (p) => p,
  });

  return (
    <>
      <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_220px_auto]">
        <TextField label={STOCK_TEXT.search} type="search" placeholder={COMMON_TEXT.searchByNameOrCode} value={search} onChange={(e) => setSearch(e.target.value)} data-testid="stock-search" id="stock-search" wrapperClassName="col-span-2 min-w-0 sm:col-span-1" />
        <SelectField label={COMMON_TEXT.category} value={categoryId} onValueChange={(value) => setCategoryId(value)} data-testid="stock-category" id="stock-category" wrapperClassName="min-w-0">
          <option value="">{STOCK_TEXT.allCategories}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        {receiveAction}
      </div>
      <div className="mt-2 flex min-h-0 min-w-0 flex-1 flex-col">
        {list.isLoading ? (
          <LoadingState />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : list.data && list.data.items.length === 0 ? (
          <EmptyState title={STOCK_TEXT.noMaterials} />
        ) : (
          <TableViewport label={STOCK_TEXT.stockList}>
            <table className="rtable" data-testid="stock-table">
              <thead>
                <tr>
                  <th>{COMMON_TEXT.code}</th>
                  <th>{COMMON_TEXT.materialName}</th>
                  <th>{COMMON_TEXT.category}</th>
                  <th>{COMMON_TEXT.unit}</th>
                  <th className="num">{STOCK_TEXT.unitPrice}</th>
                  <th className="num">{COMMON_TEXT.balance}</th>
                  <th className="num">{COMMON_TEXT.available}</th>
                  <th className="num">{STOCK_TEXT.reserved}</th>
                  <th>{STOCK_TEXT.actions}</th>
                </tr>
              </thead>
              <tbody>
                {list.data?.items.map((m) => (
                  <tr key={m.id} data-testid="stock-row" data-code={m.code} data-zero={m.balance === 0 ? "true" : "false"} data-low={m.lowStock ? "true" : "false"} className={cn(m.balance === 0 ? "bg-danger-50" : m.lowStock && "bg-warning-50")}>
                    <td data-label={COMMON_TEXT.code}>{m.code}</td>
                    <td data-label={COMMON_TEXT.materialName}>
                      <div className="flex min-w-0 items-center justify-end gap-2 md:justify-start">
                        <MaterialThumbnail src={m.imageUrl} />
                        <div className="min-w-0 wrap-break-word">
                          <span className="font-semibold">{m.name}</span>
                          {m.model && <span className="block text-sm text-muted">{m.model}</span>}
                          {m.lowStock && (
                            <span className="mt-1 block">
                              <Pill tone={m.balance === 0 ? "danger" : "warn"} className="text-xs" data-testid="stock-low-badge">
                                {m.balance === 0 ? STOCK_TEXT.outOfStock : STOCK_TEXT.lowStockBadge(m.reorderPoint, m.unit)}
                              </Pill>
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td data-label={COMMON_TEXT.category}>{m.categoryName}</td>
                    <td data-label={COMMON_TEXT.unit}>{m.unit}</td>
                    <td className="num whitespace-nowrap" data-label={STOCK_TEXT.unitPrice}>
                      {m.unitPrice == null ? COMMON_TEXT.unavailable : formatUnitPrice.format(m.unitPrice)}
                    </td>
                    <td className={cn("num font-semibold", m.balance === 0 && "text-danger-700")} data-label={COMMON_TEXT.balance} data-testid="stock-balance">
                      <span>{m.balance}</span>
                      {m.fundBalances && (
                        <ul className="text-xs font-normal text-muted">
                          {FUND_SOURCES.map((fund) => <li key={fund}>{FUND_SOURCE_LABEL[fund]} {m.fundBalances?.[fund]}</li>)}
                        </ul>
                      )}
                    </td>
                    <td className="num" data-label={COMMON_TEXT.available} data-testid="stock-available">
                      {m.available}
                    </td>
                    <td className="num" data-label={STOCK_TEXT.reserved} data-testid="stock-reserved">
                      {m.balance - m.available}
                    </td>
                    <td data-label={STOCK_TEXT.actions}>
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <Button size="icon" variant="outline" className="size-9" title={STOCK_TEXT.actions} aria-label={STOCK_TEXT.manageMaterial(m.name)}>
                            <Ellipsis aria-hidden />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => onReceive(m.id)}>
                            <PackagePlus className="size-4" aria-hidden />{STOCK_TEXT.addStock}
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => onManage({ kind: "edit", material: m })}>
                            <Pencil className="size-4" aria-hidden />{STOCK_TEXT.editMaterial}
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => onManage({ kind: "remove", material: m })} className="text-danger-700">
                            <Trash2 className="size-4" aria-hidden />{STOCK_TEXT.removeMaterial}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableViewport>
        )}
      </div>
    </>
  );
}

function HistoryTab({ receiveAction }: { receiveAction: ReactNode }) {
  const [page, setPage] = useState(1);
  const [materialId, setMaterialId] = useState("");
  const mats = useQuery({ queryKey: ["materials", "history"], queryFn: api.materialsForReceiptHistory });
  const thumbnails = new Map((mats.data ?? []).map((material) => [material.id, material.imageUrl]));
  const q = useQuery({
    queryKey: ["stock-receipts", materialId, page],
    queryFn: () => api.stockReceipts(materialId ? Number(materialId) : null, page, 20),
    placeholderData: (p) => p,
  });
  return (
    <>
      <div className="flex shrink-0 items-end justify-between gap-2">
        <SelectField
          label={STOCK_TEXT.filterByMaterial}
          value={materialId}
          onValueChange={(value) => {
            setMaterialId(value);
            setPage(1);
          }}
          data-testid="history-material"
          id="history-material"
          wrapperClassName="min-w-0 max-w-sm"
        >
          <option value="">{STOCK_TEXT.allMaterials}</option>
          {(mats.data ?? []).map((m) => (
            <option key={m.id} value={m.id}>
              {m.code} {m.name}
            </option>
          ))}
        </SelectField>
        {receiveAction}
      </div>
      <div className="mt-2 flex min-h-0 min-w-0 flex-1 flex-col">
        {q.isLoading ? (
          <LoadingState />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : q.data && q.data.items.length === 0 ? (
          <EmptyState title={STOCK_TEXT.noReceiptHistory} />
        ) : (
          q.data && (
            <>
              <TableViewport label={STOCK_TEXT.receiptHistoryList}>
                <table className="rtable" data-testid="history-table">
                  <thead>
                    <tr>
                      <th>{STOCK_TEXT.receivedOn}</th>
                      <th>{COMMON_TEXT.material}</th>
                      <th className="num">{COMMON_TEXT.quantity}</th>
                      <th>{STOCK_TEXT.receiveFundSource}</th>
                      <th>{STOCK_TEXT.recordedBy}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {q.data.items.map((r) => (
                      <tr key={r.id} data-testid="history-row">
                        <td data-label={STOCK_TEXT.receivedOn}>{formatThaiDate(r.receivedAt)}</td>
                        <td data-label={COMMON_TEXT.material}>
                          <div className="flex min-w-0 items-center justify-end gap-2 md:justify-start">
                            <MaterialThumbnail src={thumbnails.get(r.materialId)} />
                            <div className="min-w-0 wrap-break-word">
                              <span className="font-semibold">{r.materialName}</span>
                              {r.materialCode && <span className="block text-sm text-muted">{r.materialCode}</span>}
                            </div>
                          </div>
                        </td>
                        <td className="num" data-label={COMMON_TEXT.quantity}>
                          {r.quantity} {r.unit}
                          {r.isMonthlyOpening && <span className="block text-xs text-muted">{STOCK_TEXT.monthlyOpening}</span>}
                        </td>
                        <td data-label={STOCK_TEXT.receiveFundSource}>{FUND_SOURCE_LABEL[r.fundSource ?? "STATE_BUDGET"]}</td>
                        <td data-label={STOCK_TEXT.recordedBy}>{r.recordedBy.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableViewport>
              <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
            </>
          )
        )}
      </div>
    </>
  );
}

/** S-10 คลังวัสดุและประวัติรับเข้า */
export function StockScreen() {
  const params = useSearchParams();
  const preselect = Number(params.get("receiveMaterialId")) || null;
  const [tab, setTab] = useState<TabValue>("balance");
  const [materialDialog, setMaterialDialog] = useState<MaterialDialog | null>(null);
  const [receiveFor, setReceiveFor] = useState<{ open: boolean; materialId: number | null }>({ open: false, materialId: null });
  const opened = useRef(false);

  const all = useQuery({ queryKey: ["materials", "all"], queryFn: api.allMaterials });
  const categories = useQuery({ queryKey: ["categories"], queryFn: api.categories, staleTime: 5 * 60_000 });

  // arriving from S-08 shortcut: open the form with the material pre-selected
  useEffect(() => {
    if (preselect && all.data?.some((material) => material.id === preselect) && !opened.current) {
      opened.current = true;
      setReceiveFor({ open: true, materialId: preselect });
    }
  }, [preselect, all.data]);

  const receiveAction = (
    <Button variant="accent" className="whitespace-nowrap" onClick={() => setReceiveFor({ open: true, materialId: null })} data-testid="receive-open">
      <PackagePlus aria-hidden />{COMMON_TEXT.recordReceipt}
    </Button>
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PageHeader title={COMMON_TEXT.stock} />
      <CardSection className="flex min-h-0 min-w-0 flex-1 flex-col p-2.5 sm:p-3">
        <Tabs
          items={[
            { value: "balance" as const, label: COMMON_TEXT.stock, testId: "tab-balance" },
            { value: "history" as const, label: STOCK_TEXT.receiptHistory, testId: "tab-history" },
          ]}
          value={tab}
          onChange={setTab}
          label={STOCK_TEXT.stockView}
          actions={tab === "balance" && (
            <Button size="sm" className="mb-1 ml-auto whitespace-nowrap" onClick={() => setMaterialDialog({ kind: "create" })}>
              <Plus aria-hidden />{STOCK_TEXT.addMaterial}
            </Button>
          )}
        >
          <div className="mt-2 flex min-h-0 min-w-0 flex-1 flex-col">
            {tab === "balance" ? (
              <BalanceTab categories={categories.data ?? []} onManage={setMaterialDialog} onReceive={(id) => setReceiveFor({ open: true, materialId: id })} receiveAction={receiveAction} />
            ) : (
              <HistoryTab receiveAction={receiveAction} />
            )}
          </div>
        </Tabs>
      </CardSection>

      <ReceiveModal
        open={receiveFor.open}
        materials={all.data ?? []}
        initialMaterialId={receiveFor.materialId}
        onClose={() => setReceiveFor((s) => ({ ...s, open: false }))}
      />
      {materialDialog?.kind === "remove" ? (
        <RemoveMaterialDialog material={materialDialog.material} onClose={() => setMaterialDialog(null)} />
      ) : materialDialog && (
        <MaterialFormDialog material={materialDialog.kind === "edit" ? materialDialog.material : undefined} categories={categories.data ?? []} onClose={() => setMaterialDialog(null)} />
      )}
    </div>
  );
}
