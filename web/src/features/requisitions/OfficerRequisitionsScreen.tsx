"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import type { RequisitionStatus } from "@/api/types";
import { requisitionStatusShortLabel } from "@/lib/labels";
import { useDebouncedValue } from "@/lib/hooks";
import { CardSection, PageHeader } from "@/components/ui/Card";
import { TextField } from "@/components/ui/Field";
import { EmptyState, ErrorState, Spinner } from "@/components/ui/Feedback";
import { Pagination } from "@/components/ui/Pagination";
import { Tabs, type TabItem } from "@/components/ui/Tabs";
import { RequisitionTable } from "./RequisitionTable";

type TabValue = RequisitionStatus | "ALL";
const PAGE_SIZE = 20;

const TABS: TabItem<TabValue>[] = [
  { value: "PENDING", label: requisitionStatusShortLabel("PENDING"), testId: "tab-PENDING" },
  { value: "ACKNOWLEDGED", label: requisitionStatusShortLabel("ACKNOWLEDGED"), testId: "tab-ACKNOWLEDGED" },
  { value: "PREPARED", label: requisitionStatusShortLabel("PREPARED"), testId: "tab-PREPARED" },
  { value: "CANCELLED", label: requisitionStatusShortLabel("CANCELLED"), testId: "tab-CANCELLED" },
  { value: "ALL", label: "ทั้งหมด", testId: "tab-ALL" },
];

/** S-07 รายการใบเบิก (เจ้าหน้าที่): ตัวกรอง FR-14 + แท็บสถานะ */
export function OfficerRequisitionsScreen() {
  const [tab, setTab] = useState<TabValue>("PENDING");
  const [month, setMonth] = useState("");
  const [requester, setRequester] = useState("");
  const [location, setLocation] = useState("");
  const [number, setNumber] = useState("");
  const [page, setPage] = useState(1);

  const text = useDebouncedValue({ requester: requester.trim(), location: location.trim(), number: number.trim() }, 300);

  const q = useQuery({
    queryKey: ["requisitions", "officer-list", { tab, month, ...text, page }],
    queryFn: () =>
      api.requisitions({
        status: tab === "ALL" ? undefined : tab,
        month: month || undefined,
        requester: text.requester,
        location: text.location,
        number: text.number,
        page,
        pageSize: PAGE_SIZE,
      }),
    placeholderData: (p) => p,
  });

  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  return (
    <div>
      <PageHeader title="ใบเบิกวัสดุ" subtitle="รายการใบเบิกทั้งหมดจากผู้เบิก" />
      <CardSection>
        <Tabs items={TABS} value={tab} onChange={reset(setTab)} label="กรองตามสถานะ" />

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TextField label="เดือนที่ขอเบิก" type="month" value={month} onChange={(e) => reset(setMonth)(e.target.value)} data-testid="filter-month" id="filter-month" />
          <TextField label="ชื่อผู้เบิก" value={requester} onChange={(e) => reset(setRequester)(e.target.value)} data-testid="filter-requester" id="filter-requester" />
          <TextField label="สถานที่" value={location} onChange={(e) => reset(setLocation)(e.target.value)} data-testid="filter-location" id="filter-location" />
          <TextField label="เลขที่ใบเบิก" placeholder="REQ-202612" value={number} onChange={(e) => reset(setNumber)(e.target.value)} data-testid="filter-number" id="filter-number" />
        </div>

        <div className="mt-5" data-testid="requisition-list">
          {q.isLoading ? (
            <Spinner />
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : q.data && q.data.items.length === 0 ? (
            <EmptyState title="ไม่พบใบเบิก" description="ลองเปลี่ยนแท็บสถานะหรือตัวกรอง" />
          ) : (
            q.data && (
              <>
                <RequisitionTable items={q.data.items} basePath="/officer/requisitions" showRequester />
                <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
              </>
            )
          )}
        </div>
      </CardSection>
    </div>
  );
}
