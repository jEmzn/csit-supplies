import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";
import { ApiError, errorMessage } from "@/api/client";

export function Spinner({ label = "กำลังโหลด..." }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-10 text-muted" data-testid="loading">
      <span className="h-6 w-6 animate-spin rounded-full border-[3px] border-primary-200 border-t-primary-800" aria-hidden />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({ title, description, action, testId = "empty-state" }: { title: string; description?: ReactNode; action?: ReactNode; testId?: string }) {
  return (
    <div className="rounded-lg border border-dashed border-primary-300 bg-primary-50/60 px-4 py-10 text-center" data-testid={testId}>
      <p className="text-lg font-semibold text-primary-800">{title}</p>
      {description && <p className="mt-1 text-muted">{description}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const notFound = error instanceof ApiError && error.status === 404;
  return (
    <div role="alert" className="rounded-lg border border-danger-600/30 bg-danger-50 px-4 py-8 text-center" data-testid="error-state">
      <p className="text-lg font-semibold text-danger-700">{notFound ? "ไม่พบข้อมูล" : "โหลดข้อมูลไม่สำเร็จ"}</p>
      {!notFound && <p className="mt-1 text-danger-700">{errorMessage(error)}</p>}
      {onRetry && !notFound && (
        <div className="mt-4 flex justify-center">
          <Button variant="secondary" onClick={onRetry}>
            ลองใหม่
          </Button>
        </div>
      )}
    </div>
  );
}

export function Alert({ tone = "info", children, className, testId }: { tone?: "info" | "error" | "warn" | "success"; children: ReactNode; className?: string; testId?: string }) {
  const map = {
    info: "border-st-ack-bd bg-st-ack-bg text-st-ack-fg",
    error: "border-danger-600/40 bg-danger-50 text-danger-700",
    warn: "border-st-pending-bd bg-st-pending-bg text-st-pending-fg",
    success: "border-st-done-bd bg-success-50 text-st-done-fg",
  } as const;
  return (
    <div role={tone === "error" ? "alert" : "status"} data-testid={testId} className={cn("rounded-md border px-4 py-3 text-sm", map[tone], className)}>
      {children}
    </div>
  );
}
