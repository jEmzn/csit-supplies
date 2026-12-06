"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import type { PurchaseRequestStatus } from "@/api/types";
import { CardSection, PageHeader } from "@/components/ui/Card";
import { EmptyState, ErrorState, Spinner } from "@/components/ui/Feedback";
import { Pagination } from "@/components/ui/Pagination";
import { Tabs, type TabItem } from "@/components/ui/Tabs";
import { PurchaseTable } from "./PurchaseTable";

type TabValue = PurchaseRequestStatus | "ALL";
const TABS: TabItem<TabValue>[] = [
  { value: "PENDING", label: "รอดำเนินการ", testId: "tab-PENDING" },
  { value: "ALL", label: "ทั้งหมด", testId: "tab-ALL" },
];

/** S-08 รายการคำขอจัดซื้อ (เจ้าหน้าที่) */
export function OfficerPurchaseRequestsScreen() {
  const [tab, setTab] = useState<TabValue>("PENDING");
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["purchase-requests", "officer-list", tab, page],
    queryFn: () => api.purchaseRequests(tab === "ALL" ? "" : tab, page, 20),
    placeholderData: (p) => p,
  });
  return (
    <div>
      <PageHeader title="คำขอจัดซื้อเพิ่ม" subtitle="คำขอจัดซื้อวัสดุจากผู้เบิก" />
      <CardSection>
        <Tabs
          items={TABS}
          value={tab}
          onChange={(v) => {
            setTab(v);
            setPage(1);
          }}
          label="กรองตามสถานะ"
        />
        <div className="mt-4">
          {q.isLoading ? (
            <Spinner />
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : q.data && q.data.items.length === 0 ? (
            <EmptyState title="ไม่พบคำขอจัดซื้อ" description={tab === "PENDING" ? "ไม่มีคำขอที่รอดำเนินการ" : undefined} />
          ) : (
            q.data && (
              <>
                <PurchaseTable items={q.data.items} detailBase="/officer/purchase-requests" showRequester />
                <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
              </>
            )
          )}
        </div>
      </CardSection>
    </div>
  );
}
