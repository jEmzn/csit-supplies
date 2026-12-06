"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { CardSection, PageHeader } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { EmptyState, ErrorState, Spinner } from "@/components/ui/Feedback";
import { Pagination } from "@/components/ui/Pagination";
import { PurchaseTable } from "./PurchaseTable";

/** S-06 คำขอจัดซื้อของฉัน */
export function MyPurchaseRequestsScreen() {
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["purchase-requests", "mine", page], queryFn: () => api.myPurchaseRequests(page, 20), placeholderData: (p) => p });
  return (
    <div>
      <PageHeader title="คำขอจัดซื้อของฉัน" subtitle="ติดตามสถานะคำขอจัดซื้อวัสดุเพิ่ม" actions={<LinkButton href="/purchase-requests/new" variant="accent">แจ้งจัดซื้อเพิ่ม</LinkButton>} />
      <CardSection>
        {q.isLoading ? (
          <Spinner />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : q.data && q.data.items.length === 0 ? (
          <EmptyState title="ยังไม่มีคำขอจัดซื้อ" action={<LinkButton href="/purchase-requests/new">แจ้งจัดซื้อเพิ่ม</LinkButton>} />
        ) : (
          q.data && (
            <>
              <PurchaseTable items={q.data.items} />
              <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
            </>
          )
        )}
      </CardSection>
    </div>
  );
}
