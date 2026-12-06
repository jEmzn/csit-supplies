import { Button } from "./Button";

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav className="mt-4 flex items-center justify-between gap-3" aria-label="เปลี่ยนหน้า">
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} data-testid="page-prev">
        ก่อนหน้า
      </Button>
      <span className="text-sm text-muted" data-testid="page-info">
        หน้า {page} / {pages} (ทั้งหมด {total} รายการ)
      </span>
      <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} data-testid="page-next">
        ถัดไป
      </Button>
    </nav>
  );
}
