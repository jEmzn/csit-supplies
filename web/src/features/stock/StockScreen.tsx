"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { formatThaiDate } from "@/lib/date";
import { useDebouncedValue } from "@/lib/hooks";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { CardSection, PageHeader } from "@/components/ui/Card";
import { SelectField, TextField } from "@/components/ui/Field";
import { EmptyState, ErrorState, Spinner } from "@/components/ui/Feedback";
import { Pagination } from "@/components/ui/Pagination";
import { Tabs } from "@/components/ui/Tabs";
import { ReceiveModal } from "./ReceiveModal";

type TabValue = "balance" | "history";

function BalanceTab({ onReceive }: { onReceive: (materialId: number) => void }) {
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const q = useDebouncedValue(search.trim(), 300);
  const categories = useQuery({ queryKey: ["categories"], queryFn: api.categories, staleTime: 5 * 60_000 });
  const list = useQuery({
    queryKey: ["materials", "stock", q, categoryId],
    queryFn: () => api.materials({ q, categoryId: categoryId ? Number(categoryId) : undefined, pageSize: 100 }),
    placeholderData: (p) => p,
  });

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
        <TextField label="ค้นหา" type="search" placeholder="ชื่อหรือรหัสวัสดุ" value={search} onChange={(e) => setSearch(e.target.value)} data-testid="stock-search" id="stock-search" />
        <SelectField label="หมวดหมู่" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} data-testid="stock-category" id="stock-category">
          <option value="">ทุกหมวดหมู่</option>
          {(categories.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="mt-4">
        {list.isLoading ? (
          <Spinner />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : list.data && list.data.items.length === 0 ? (
          <EmptyState title="ไม่พบวัสดุ" />
        ) : (
          <table className="rtable" data-testid="stock-table">
            <thead>
              <tr>
                <th>รหัส</th>
                <th>ชื่อวัสดุ</th>
                <th>หมวดหมู่</th>
                <th>หน่วย</th>
                <th className="num">ยอดคงเหลือ</th>
                <th className="num">ยอดที่เบิกได้</th>
                <th className="num">ยอดที่ถูกจอง</th>
                <th>
                  <span className="sr-only">การดำเนินการ</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data?.items.map((m) => (
                <tr key={m.id} data-testid="stock-row" data-code={m.code} data-zero={m.balance === 0 ? "true" : "false"} className={cn(m.balance === 0 && "bg-danger-50")}>
                  <td data-label="รหัส">{m.code}</td>
                  <td data-label="ชื่อวัสดุ">
                    <span className="font-semibold">{m.name}</span>
                    {m.model && <span className="block text-sm text-muted">{m.model}</span>}
                  </td>
                  <td data-label="หมวดหมู่">{m.categoryName}</td>
                  <td data-label="หน่วย">{m.unit}</td>
                  <td className={cn("num font-semibold", m.balance === 0 && "text-danger-700")} data-label="ยอดคงเหลือ" data-testid="stock-balance">
                    {m.balance}
                  </td>
                  <td className="num" data-label="ยอดที่เบิกได้" data-testid="stock-available">
                    {m.available}
                  </td>
                  <td className="num" data-label="ยอดที่ถูกจอง" data-testid="stock-reserved">
                    {m.balance - m.available}
                  </td>
                  <td data-label="">
                    <Button size="sm" variant="secondary" onClick={() => onReceive(m.id)} data-testid={`receive-${m.code}`} aria-label={`รับเข้า ${m.name}`}>
                      รับเข้า
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

function HistoryTab() {
  const [page, setPage] = useState(1);
  const [materialId, setMaterialId] = useState("");
  const mats = useQuery({ queryKey: ["materials", "all"], queryFn: api.allMaterials });
  const q = useQuery({
    queryKey: ["stock-receipts", materialId, page],
    queryFn: () => api.stockReceipts(materialId ? Number(materialId) : null, page, 20),
    placeholderData: (p) => p,
  });
  return (
    <>
      <div className="max-w-sm">
        <SelectField
          label="กรองตามวัสดุ"
          value={materialId}
          onChange={(e) => {
            setMaterialId(e.target.value);
            setPage(1);
          }}
          data-testid="history-material"
          id="history-material"
        >
          <option value="">ทุกวัสดุ</option>
          {(mats.data ?? []).map((m) => (
            <option key={m.id} value={m.id}>
              {m.code} {m.name}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="mt-4">
        {q.isLoading ? (
          <Spinner />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : q.data && q.data.items.length === 0 ? (
          <EmptyState title="ยังไม่มีประวัติรับเข้า" />
        ) : (
          q.data && (
            <>
              <table className="rtable" data-testid="history-table">
                <thead>
                  <tr>
                    <th>วันที่รับเข้า</th>
                    <th>วัสดุ</th>
                    <th className="num">จำนวน</th>
                    <th>หมายเหตุ</th>
                    <th>ผู้บันทึก</th>
                  </tr>
                </thead>
                <tbody>
                  {q.data.items.map((r) => (
                    <tr key={r.id} data-testid="history-row">
                      <td data-label="วันที่รับเข้า">{formatThaiDate(r.receivedAt)}</td>
                      <td data-label="วัสดุ">
                        <span className="font-semibold">{r.materialName}</span>
                        {r.materialCode && <span className="block text-sm text-muted">{r.materialCode}</span>}
                      </td>
                      <td className="num" data-label="จำนวน">
                        {r.quantity} {r.unit}
                      </td>
                      <td data-label="หมายเหตุ">{r.note || "-"}</td>
                      <td data-label="ผู้บันทึก">{r.recordedBy.name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
            </>
          )
        )}
      </div>
    </>
  );
}

/** S-10 ยอดคงเหลือ / บันทึกรับเข้า / ประวัติรับเข้า */
export function StockScreen() {
  const params = useSearchParams();
  const preselect = Number(params.get("receiveMaterialId")) || null;
  const [tab, setTab] = useState<TabValue>("balance");
  const [receiveFor, setReceiveFor] = useState<{ open: boolean; materialId: number | null }>({ open: false, materialId: null });
  const opened = useRef(false);

  const all = useQuery({ queryKey: ["materials", "all"], queryFn: api.allMaterials });

  // arriving from S-08 shortcut: open the form with the material pre-selected
  useEffect(() => {
    if (preselect && all.data && !opened.current) {
      opened.current = true;
      setReceiveFor({ open: true, materialId: preselect });
    }
  }, [preselect, all.data]);

  return (
    <div>
      <PageHeader
        title="ยอดคงเหลือ / รับเข้า"
        subtitle="ตรวจสอบยอดคงเหลือวัสดุ และบันทึกการรับเข้า"
        actions={
          <Button variant="accent" onClick={() => setReceiveFor({ open: true, materialId: null })} data-testid="receive-open">
            บันทึกรับเข้า
          </Button>
        }
      />
      <CardSection>
        <Tabs
          items={[
            { value: "balance" as const, label: "ยอดคงเหลือ", testId: "tab-balance" },
            { value: "history" as const, label: "ประวัติรับเข้า", testId: "tab-history" },
          ]}
          value={tab}
          onChange={setTab}
          label="มุมมอง"
        />
        <div className="mt-4">{tab === "balance" ? <BalanceTab onReceive={(id) => setReceiveFor({ open: true, materialId: id })} /> : <HistoryTab />}</div>
      </CardSection>

      <ReceiveModal
        open={receiveFor.open}
        materials={all.data ?? []}
        initialMaterialId={receiveFor.materialId}
        onClose={() => setReceiveFor((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}
