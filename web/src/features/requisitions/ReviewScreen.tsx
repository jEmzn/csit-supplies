"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { ApiError, errorMessage } from "@/api/client";
import { useDraft } from "@/providers/DraftProvider";
import { useToast } from "@/providers/ToastProvider";
import { buildCreateRequisitionBody, OTHER_LOCATION, parseQty, validateRequisitionDraft } from "@/lib/cart";
import { requisitionTypeLabel } from "@/lib/labels";
import { Button, LinkButton } from "@/components/ui/Button";
import { CardSection, DetailList, PageHeader } from "@/components/ui/Card";
import { TextAreaField } from "@/components/ui/Field";
import { Alert, EmptyState } from "@/components/ui/Feedback";
import { cn } from "@/lib/cn";

/** S-03 ตรวจทานใบเบิกก่อนส่ง */
export function ReviewScreen() {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const draft = useDraft();
  const { header, lines } = draft;

  // materialId -> latest available, from a 409 response
  const [conflicts, setConflicts] = useState<Record<number, number>>({});
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);

  const rooms = useQuery({ queryKey: ["rooms"], queryFn: api.rooms, staleTime: 5 * 60_000 });

  const headerErrors = validateRequisitionDraft(header, lines);
  const hasLocalErrors = Object.keys(headerErrors).length > 0;

  const submit = useMutation({
    mutationFn: () => api.createRequisition(buildCreateRequisitionBody(header, lines)),
    onSuccess: (req) => {
      draft.clear();
      toast.success(`ส่งใบเบิก ${req.number} เรียบร้อย`);
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
      void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
      router.push(`/requisitions/${req.id}`);
    },
    onError: (err) => {
      setServerErrors([]);
      setConflictMessage(null);
      if (err instanceof ApiError && err.status === 409 && err.code === "INSUFFICIENT_AVAILABLE") {
        const map: Record<number, number> = {};
        for (const it of err.items) map[it.materialId] = it.available;
        setConflicts(map);
        setConflictMessage(err.message);
        draft.refresh(err.items.map((i) => ({ materialId: i.materialId, available: i.available })));
        void queryClient.invalidateQueries({ queryKey: ["materials"] });
      } else if (err instanceof ApiError && err.status === 400) {
        setConflicts({});
        const msgs = err.details.map((d) => {
          const m = /^items\[(\d+)\]/.exec(d.field);
          const line = m ? lines[Number(m[1])] : undefined;
          return line ? `${line.name}: ${d.message}` : d.message;
        });
        setServerErrors(msgs.length ? msgs : [err.message]);
      } else {
        toast.error(errorMessage(err));
      }
    },
  });

  if (lines.length === 0) {
    return (
      <>
        <PageHeader title="ตรวจทานใบเบิก" />
        <EmptyState
          title="ยังไม่มีรายการในใบเบิก"
          description="กลับไปเลือกวัสดุก่อนส่งใบเบิก"
          action={<LinkButton href="/requisitions/new">กลับไปเลือกวัสดุ</LinkButton>}
          testId="review-empty"
        />
      </>
    );
  }

  const roomName = typeof header.room === "number" ? rooms.data?.find((r) => r.id === header.room)?.name ?? `ห้อง #${header.room}` : null;
  const locationLabel = header.type === "OFFICIAL" ? "งานราชการที่จะใช้" : header.room === OTHER_LOCATION ? "สถานที่อื่น (กิจกรรม)" : "ห้องที่ใช้งาน";
  const locationValue =
    header.type === "OFFICIAL" ? header.officialTask : header.room === OTHER_LOCATION ? header.otherLocation : roomName;

  const blockedByConflict = lines.some((l) => conflicts[l.materialId] !== undefined && l.qty > conflicts[l.materialId]);

  return (
    <div>
      <PageHeader title="ตรวจทานใบเบิก" subtitle="ตรวจสอบรายการให้ถูกต้องก่อนกดส่ง" />

      <div className="flex flex-col gap-5">
        {hasLocalErrors && (
          <Alert tone="error" testId="review-local-errors">
            ข้อมูลใบเบิกยังไม่ครบ:{" "}
            {Object.values(headerErrors).join(" · ")}{" "}
            <Link href="/requisitions/new" className="font-semibold underline">
              กลับไปแก้ไข
            </Link>
          </Alert>
        )}

        {conflictMessage && (
          <Alert tone="error" testId="review-conflict">
            {conflictMessage} ปรับจำนวนหรือลบรายการที่ไฮไลต์ แล้วกดส่งอีกครั้ง
          </Alert>
        )}

        {serverErrors.length > 0 && (
          <Alert tone="error" testId="review-errors">
            <ul className="list-inside list-disc">
              {serverErrors.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </Alert>
        )}

        <CardSection title="รายละเอียดการเบิก">
          <DetailList
            items={[
              { label: "ประเภทการเบิก", value: requisitionTypeLabel(header.type), testId: "review-type" },
              { label: locationLabel, value: locationValue || "-", testId: "review-location" },
            ]}
          />
          <div className="mt-4">
            <TextAreaField
              label="วัตถุประสงค์ (ไม่บังคับ)"
              maxLength={500}
              placeholder="เช่น ใช้ในวิชา Software Engineering"
              value={header.purpose}
              onChange={(e) => draft.setHeader({ purpose: e.target.value })}
              data-testid="review-purpose"
              id="review-purpose"
            />
          </div>
        </CardSection>

        <CardSection title={`รายการวัสดุ (${lines.length} รายการ)`}>
          <table className="rtable" data-testid="review-table">
            <thead>
              <tr>
                <th>รหัส</th>
                <th>วัสดุ</th>
                <th className="num">จำนวนที่ขอเบิก</th>
                <th>หน่วย</th>
                <th>สถานะ</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => {
                const latest = conflicts[l.materialId];
                const isConflict = latest !== undefined && l.qty > latest;
                return (
                  <tr key={l.materialId} data-testid="review-row" data-material-id={l.materialId} data-conflict={isConflict ? "true" : "false"} className={cn(isConflict && "!border-danger-600 bg-danger-50")}>
                    <td data-label="รหัส">{l.code}</td>
                    <td data-label="วัสดุ">
                      <span className="font-semibold">{l.name}</span>
                      {l.model && <span className="block text-sm text-muted">{l.model}</span>}
                    </td>
                    <td className="num" data-label="จำนวนที่ขอเบิก">
                      {isConflict ? (
                        <input
                          type="number"
                          min={0}
                          step={1}
                          defaultValue={l.qty}
                          aria-label={`ปรับจำนวน ${l.name}`}
                          data-testid={`review-qty-${l.materialId}`}
                          className="min-h-10 w-20 rounded-md border border-danger-600 bg-surface px-2 text-center"
                          onChange={(e) => {
                            const n = parseQty(e.target.value);
                            if (n !== null) {
                              const r = draft.setQty(l.materialId, n, Math.max(latest, 0));
                              if (r.ok) setConflicts((c) => ({ ...c }));
                            }
                          }}
                        />
                      ) : (
                        l.qty
                      )}
                    </td>
                    <td data-label="หน่วย">{l.unit}</td>
                    <td data-label="สถานะ">
                      {latest !== undefined ? (
                        <div className="flex flex-col items-end gap-1 sm:items-start">
                          <span className={cn("text-sm font-semibold", isConflict ? "text-danger-700" : "text-success-700")} data-testid="conflict-note">
                            {isConflict ? `เบิกได้ล่าสุด ${latest} ${l.unit}` : "ปรับจำนวนแล้ว"}
                          </span>
                          <Button variant="ghost" size="sm" onClick={() => draft.remove(l.materialId)} data-testid={`review-remove-${l.materialId}`}>
                            ลบรายการ
                          </Button>
                        </div>
                      ) : (
                        <span className="text-sm text-muted">-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardSection>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          <LinkButton href="/requisitions/new" variant="secondary" data-testid="review-edit">
            แก้ไข
          </LinkButton>
          <Button
            variant="accent"
            onClick={() => submit.mutate()}
            loading={submit.isPending}
            disabled={hasLocalErrors || blockedByConflict}
            data-testid="review-submit"
          >
            ยืนยันส่งใบเบิก
          </Button>
        </div>
      </div>
    </div>
  );
}
