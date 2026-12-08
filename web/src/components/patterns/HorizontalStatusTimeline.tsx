import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface StatusTimelineStep {
  key: string;
  title: string;
  detail: ReactNode;
  tone: "done" | "todo" | "cancel";
  current?: boolean;
  action?: ReactNode;
}

const markerTone: Record<StatusTimelineStep["tone"], string> = {
  done: "bg-success-700 ring-success-700",
  todo: "bg-surface ring-line",
  cancel: "bg-st-cancel-fg ring-st-cancel-fg",
};

export function HorizontalStatusTimeline({ label, steps }: { label: string; steps: StatusTimelineStep[] }) {
  return (
    <ol className="flex" data-testid="timeline" aria-label={label}>
      {steps.map((step) => (
        <li
          key={step.key}
          className="relative min-w-0 flex-1 px-1 text-center text-sm before:absolute before:top-[5px] before:left-1/2 before:h-0.5 before:w-full before:bg-line last:before:hidden"
          data-testid={`timeline-${step.key}`}
          data-tone={step.tone}
          aria-current={step.current ? "step" : undefined}
        >
          <span aria-hidden className={cn("relative mx-auto mb-1.5 block size-3 rounded-full border-2 border-surface ring-2", markerTone[step.tone])} />
          <p className={cn("font-semibold", step.tone === "todo" ? "text-muted" : "text-ink")}>{step.title}</p>
          <p className="wrap-break-word text-xs text-muted">{step.detail}</p>
          {step.action && <div className="mt-2 flex justify-center">{step.action}</div>}
        </li>
      ))}
    </ol>
  );
}
