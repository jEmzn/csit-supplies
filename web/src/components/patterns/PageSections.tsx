import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/shadcn-utils";
import { Button } from "@/components/ui/shadcn/button";
import { Card, CardHeader } from "@/components/ui/shadcn/card";

export function CardSection({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cn("block p-4 sm:p-5", className)}>
      {(title || actions) && (
        <CardHeader className="mb-3 flex flex-wrap items-center justify-between gap-2 px-0">
          {title && <h2 className="text-lg font-bold text-primary-800">{title}</h2>}
          {actions}
        </CardHeader>
      )}
      {children}
    </Card>
  );
}

export function PageHeader({ title, actions }: { title: ReactNode; actions?: ReactNode }) {
  return (
    <>
      <h1 className="sr-only" data-testid="page-title">{title}</h1>
      {actions && <div className="mb-4 flex flex-wrap gap-2 sm:mb-6">{actions}</div>}
    </>
  );
}

export function PageBackLink({ href, label, testId, showLabel = false }: { href: string; label: string; testId?: string; showLabel?: boolean }) {
  return (
    <Button asChild variant="ghost" size={showLabel ? "sm" : "icon"} className={cn("text-primary", showLabel ? "min-h-8 px-2" : "size-8")}>
      <Link href={href} aria-label={label} title={label} data-testid={testId}>
        <ArrowLeft aria-hidden="true" />
        {showLabel && label}
      </Link>
    </Button>
  );
}

/** Definition-list row used for detail pages. */
export function DetailList({ items, className }: {
  items: Array<{ label: string; value: ReactNode; testId?: string; className?: string }>;
  className?: string;
}) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3 sm:grid-cols-2", className)}>
      {items.map((it) => (
        <div key={it.label} className={it.className}>
          <dt className="text-sm text-muted">{it.label}</dt>
          <dd className="font-medium text-ink" data-testid={it.testId}>
            {it.value ?? "-"}
          </dd>
        </div>
      ))}
    </dl>
  );
}
