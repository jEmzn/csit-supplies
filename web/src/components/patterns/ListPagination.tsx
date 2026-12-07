import { COMMON_TEXT } from "@/constants/common";
import { Button } from "@/components/ui/shadcn/button";
import { Pagination as PaginationRoot, PaginationContent } from "@/components/ui/shadcn/pagination";

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;

  return (
    <PaginationRoot className="mt-4">
      <PaginationContent>
        <li>
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} data-testid="page-prev">
            {COMMON_TEXT.previousPage}
          </Button>
        </li>
        <li className="text-sm text-muted" data-testid="page-info">
          {COMMON_TEXT.pageSummary(page, pages, total)}
        </li>
        <li>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} data-testid="page-next">
            {COMMON_TEXT.nextPage}
          </Button>
        </li>
      </PaginationContent>
    </PaginationRoot>
  );
}
