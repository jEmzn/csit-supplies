import { COMMON_TEXT } from "@/constants/common";
import type { ReactNode } from "react";
import { ApiError, errorMessage } from "@/api/client";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from "@/components/ui/shadcn/empty";
import { Spinner } from "@/components/ui/shadcn/spinner";

export function LoadingState({ label = COMMON_TEXT.loadingEllipsis }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-10 text-muted" data-testid="loading">
      <Spinner aria-hidden className="size-6 text-primary" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({ title, description, action, testId = "empty-state" }: { title: string; description?: ReactNode; action?: ReactNode; testId?: string }) {
  return (
    <Empty data-testid={testId}>
      <EmptyTitle>{title}</EmptyTitle>
      {description && <EmptyDescription>{description}</EmptyDescription>}
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const notFound = error instanceof ApiError && error.status === 404;
  return (
    <Alert variant="destructive" className="rounded-lg px-4 py-8 text-center" data-testid="error-state">
      <p className="text-lg font-semibold">{notFound ? COMMON_TEXT.noData : COMMON_TEXT.loadFailed}</p>
      {!notFound && <p className="mt-1">{errorMessage(error)}</p>}
      {onRetry && !notFound && (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" onClick={onRetry}>{COMMON_TEXT.retry}</Button>
        </div>
      )}
    </Alert>
  );
}
