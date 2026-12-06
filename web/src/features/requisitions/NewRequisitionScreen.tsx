"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import type { Material, RequisitionType } from "@/api/types";
import { useDraft } from "@/providers/DraftProvider";
import { useToast } from "@/providers/ToastProvider";
import { OTHER_LOCATION, validateRequisitionDraft, type HeaderErrors } from "@/lib/cart";
import { useDebouncedValue } from "@/lib/hooks";
import { REQUISITION_TYPE_LABEL } from "@/lib/labels";
import { MaterialCard } from "@/components/MaterialCard";
import { CardSection, PageHeader } from "@/components/ui/Card";
import { SelectField, TextField } from "@/components/ui/Field";
import { EmptyState, ErrorState, Spinner } from "@/components/ui/Feedback";
import { Pagination } from "@/components/ui/Pagination";
import { cn } from "@/lib/cn";
import { CartPanel } from "./CartPanel";

const PAGE_SIZE = 24;

function TypeRadio({ value, checked, onChange }: { value: RequisitionType; checked: boolean; onChange: () => void }) {
  return (
    <label
      className={cn(
        "flex min-h-12 flex-1 cursor-pointer items-center gap-3 rounded-md border px-4 py-2 font-semibold",
        checked ? "border-primary-800 bg-primary-50 text-primary-800" : "border-line bg-surface hover:border-primary-300",
      )}
    >
      <input
        type="radio"
        name="requisition-type"
        value={value}
        checked={checked}
        onChange={onChange}
        data-testid={value === "ROOM_ACTIVITY" ? "type-room" : "type-official"}
        className="h-5 w-5 accent-primary-800"
      />
      {REQUISITION_TYPE_LABEL[value]}
    </label>
  );
}

/** S-02 สร้างใบเบิก: เลือกประเภท + ค้นหาวัสดุ + ตะกร้า */
export function NewRequisitionScreen() {
  const router = useRouter();
  const toast = useToast();
  const draft = useDraft();
  const { header } = draft;

  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim(), 300);
  const [categoryId, setCategoryId] = useState<string>("");
  const [sort, setSort] = useState<"name" | "frequency">("name");
  const [page, setPage] = useState(1);
  const [errors, setErrors] = useState<HeaderErrors>({});

  const rooms = useQuery({ queryKey: ["rooms"], queryFn: api.rooms, staleTime: 5 * 60_000 });
  const categories = useQuery({ queryKey: ["categories"], queryFn: api.categories, staleTime: 5 * 60_000 });
  const materials = useQuery({
    queryKey: ["materials", "catalogue", { q, categoryId, sort, page }],
    queryFn: () =>
      api.materials({ q, categoryId: categoryId ? Number(categoryId) : undefined, sort, page, pageSize: PAGE_SIZE }),
    placeholderData: (prev) => prev,
  });

  function handleAdd(material: Material, qty: string) {
    const res = draft.addMaterial(material, qty);
    if (res.ok) toast.success(`เพิ่ม ${material.name} ลงในใบเบิกแล้ว`);
    return res;
  }

  function goReview() {
    const errs = validateRequisitionDraft(header, draft.lines);
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      if (errs.room || errs.otherLocation || errs.officialTask) {
        document.getElementById("requisition-header")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
      }
      return;
    }
    router.push("/requisitions/new/review");
  }

  const cartQty = (id: number) => draft.lines.find((l) => l.materialId === id)?.qty ?? 0;
  const roomValue = header.room === null ? "" : String(header.room);

  return (
    <div className="pb-24 lg:pb-0">
      <PageHeader title="เบิกวัสดุ" subtitle="เลือกประเภทการเบิก ค้นหาวัสดุ แล้วเพิ่มลงในใบเบิก" />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          <section id="requisition-header" aria-label="ประเภทการเบิก" className="scroll-mt-4">
            <CardSection title="1. ประเภทการเบิก">
              <fieldset className="flex flex-col gap-2 sm:flex-row">
                <legend className="sr-only">ประเภทการเบิก</legend>
                <TypeRadio value="ROOM_ACTIVITY" checked={header.type === "ROOM_ACTIVITY"} onChange={() => draft.setHeader({ type: "ROOM_ACTIVITY" })} />
                <TypeRadio value="OFFICIAL" checked={header.type === "OFFICIAL"} onChange={() => draft.setHeader({ type: "OFFICIAL" })} />
              </fieldset>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {header.type === "ROOM_ACTIVITY" ? (
                  <>
                    <SelectField
                      label="ห้องที่ใช้งาน"
                      required
                      value={roomValue}
                      onChange={(e) => {
                        const v = e.target.value;
                        draft.setHeader({ room: v === "" ? null : v === OTHER_LOCATION ? OTHER_LOCATION : Number(v) });
                        setErrors((x) => ({ ...x, room: undefined }));
                      }}
                      error={errors.room}
                      data-testid="room-select"
                      id="room-select"
                    >
                      <option value="">-- เลือกห้อง --</option>
                      {(rooms.data ?? []).map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                      <option value={OTHER_LOCATION}>สถานที่อื่น (สำหรับกิจกรรม)</option>
                    </SelectField>
                    {header.room === OTHER_LOCATION && (
                      <TextField
                        label="สถานที่จัดกิจกรรม"
                        required
                        maxLength={200}
                        placeholder="เช่น ลานกิจกรรมหน้าคณะวิทยาศาสตร์"
                        value={header.otherLocation}
                        onChange={(e) => {
                          draft.setHeader({ otherLocation: e.target.value });
                          setErrors((x) => ({ ...x, otherLocation: undefined }));
                        }}
                        error={errors.otherLocation}
                        data-testid="other-location"
                        id="other-location"
                      />
                    )}
                  </>
                ) : (
                  <TextField
                    label="งานราชการที่จะใช้"
                    required
                    maxLength={200}
                    placeholder="เช่น งานประชุมกรรมการภาควิชา"
                    value={header.officialTask}
                    onChange={(e) => {
                      draft.setHeader({ officialTask: e.target.value });
                      setErrors((x) => ({ ...x, officialTask: undefined }));
                    }}
                    error={errors.officialTask}
                    wrapperClassName="sm:col-span-2"
                    data-testid="official-task"
                    id="official-task"
                  />
                )}
              </div>
            </CardSection>
          </section>

          <section aria-label="ค้นหาวัสดุ">
            <CardSection title="2. เลือกวัสดุ">
              <div className="grid gap-3 sm:grid-cols-[1fr_200px_180px]">
                <TextField
                  label="ค้นหา"
                  type="search"
                  placeholder="ชื่อหรือรหัสวัสดุ เช่น ปากกา"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  data-testid="material-search"
                  id="material-search"
                />
                <SelectField
                  label="หมวดหมู่"
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    setPage(1);
                  }}
                  data-testid="category-select"
                  id="category-select"
                >
                  <option value="">ทุกหมวดหมู่</option>
                  {(categories.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  label="เรียงตาม"
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value as "name" | "frequency");
                    setPage(1);
                  }}
                  data-testid="sort-select"
                  id="sort-select"
                >
                  <option value="name">ชื่อ ก–ฮ</option>
                  <option value="frequency">เบิกบ่อย</option>
                </SelectField>
              </div>

              <div className="mt-4">
                {materials.isLoading ? (
                  <Spinner />
                ) : materials.isError ? (
                  <ErrorState error={materials.error} onRetry={() => materials.refetch()} />
                ) : materials.data && materials.data.items.length === 0 ? (
                  <EmptyState title="ไม่พบวัสดุที่ค้นหา" description="ลองเปลี่ยนคำค้นหาหรือหมวดหมู่" testId="materials-empty" />
                ) : (
                  <>
                    <ul className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-3" data-testid="material-list">
                      {materials.data?.items.map((m) => (
                        <li key={m.id} className="flex">
                          <div className="flex w-full">
                            <MaterialCard material={m} inCartQty={cartQty(m.id)} onAdd={handleAdd} />
                          </div>
                        </li>
                      ))}
                    </ul>
                    {materials.data && (
                      <Pagination page={materials.data.page} pageSize={materials.data.pageSize} total={materials.data.total} onPage={setPage} />
                    )}
                  </>
                )}
              </div>
            </CardSection>
          </section>
        </div>

        <CartPanel
          lines={draft.lines}
          onSetQty={(id, qty) => draft.setQty(id, qty)}
          onRemove={draft.remove}
          onContinue={goReview}
          formError={errors.items ?? (errors.room || errors.otherLocation || errors.officialTask ? "กรุณากรอกข้อมูลประเภทการเบิกให้ครบ" : null)}
        />
      </div>
    </div>
  );
}
