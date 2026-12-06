"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { CardSection, PageHeader } from "@/components/ui/Card";
import { EmptyState, ErrorState, Spinner } from "@/components/ui/Feedback";
import { LinkButton } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { RequisitionTable } from "./RequisitionTable";

const PAGE_SIZE = 20;

/** S-04 ใบเบิกของฉัน (รายการ) */
export function MyRequisitionsScreen() {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["requisitions", "mine", page],
    queryFn: () => api.myRequisitions(page, PAGE_SIZE),
    placeholderData: (p) => p,
  });

  return (
    <div>
      <PageHeader
        title="ใบเบิกของฉัน"
        subtitle="ติดตามสถานะใบเบิกวัสดุที่ส่งไปแล้ว"
        actions={<LinkButton href="/requisitions/new" variant="accent">เบิกวัสดุ</LinkButton>}
      />
      <CardSection>
        {q.isLoading ? (
          <Spinner />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : q.data && q.data.items.length === 0 ? (
          <EmptyState title="ยังไม่มีใบเบิก" description="เมื่อส่งใบเบิกแล้ว จะแสดงที่นี่" action={<LinkButton href="/requisitions/new">เบิกวัสดุ</LinkButton>} />
        ) : (
          q.data && (
            <>
              <RequisitionTable items={q.data.items} basePath="/requisitions" />
              <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
            </>
          )
        )}
      </CardSection>
    </div>
  );
}
