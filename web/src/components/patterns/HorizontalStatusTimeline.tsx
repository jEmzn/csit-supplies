"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface StatusTimelineStep {
  key: string;
  title: string;
  detail: ReactNode;
  tone: "done" | "todo" | "cancel";
  current?: boolean;
  action?: ReactNode;
  titleAction?: ReactNode;
}

const markerTone: Record<StatusTimelineStep["tone"], string> = {
  done: "bg-success-700 ring-success-700",
  todo: "bg-surface ring-line",
  cancel: "bg-st-cancel-fg ring-st-cancel-fg",
};

export function HorizontalStatusTimeline({ label, steps }: { label: string; steps: StatusTimelineStep[] }) {
  const currentIndex = steps.findIndex((step) => step.current);

  // long timelines (delivery) scroll inside their own box instead of squeezing the steps
  const scrollable = steps.length > 4;
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = scroller.current;
    const step = box?.querySelector<HTMLElement>('[aria-current="step"]');
    // move only the box, never the page
    if (box && step) box.scrollLeft = step.offsetLeft - (box.clientWidth - step.offsetWidth) / 2;
  }, [currentIndex, scrollable]);

  const list = (
    <ol className="flex" data-testid="timeline" aria-label={label}>
      {steps.map((step, index) => (
        <li
          key={step.key}
          className={cn("relative", scrollable ? "min-w-24" : "min-w-0", "flex-1 px-1 text-center text-sm")}
          data-testid={`timeline-${step.key}`}
          data-tone={step.tone}
          aria-current={step.current ? "step" : undefined}
        >
          {index < steps.length - 1 && (
            <span aria-hidden className={cn(
              "pointer-events-none absolute top-[5px] left-1/2 h-0.5 w-full overflow-hidden",
              index < currentIndex && steps[index + 1].tone !== "cancel" ? "bg-success-700/55" : "bg-line",
            )}>
              {step.current && (
                <span className="absolute inset-y-0 left-0 w-1/3 bg-linear-to-r from-transparent via-primary-500 to-transparent motion-safe:animate-[status-travel_1.8s_ease-out_infinite] motion-reduce:hidden" />
              )}
            </span>
          )}
          <span aria-hidden className={cn(
            "relative mx-auto mb-1.5 block size-3 rounded-full border-2 border-surface ring-2",
            step.current && step.tone !== "cancel" ? "bg-primary ring-primary" : markerTone[step.tone],
          )}>
            {step.current && <span className={cn(
              "pointer-events-none absolute -inset-1 rounded-full opacity-40 motion-safe:animate-ping motion-reduce:hidden",
              step.tone === "cancel" ? "bg-st-cancel-fg" : "bg-primary",
            )} />}
          </span>
          <div className={step.titleAction ? "flex items-center justify-center gap-1.5" : undefined}>
            <p className={cn("min-w-0 font-semibold", step.current ? "text-primary" : step.tone === "todo" ? "text-muted" : "text-ink")}>{step.title}</p>
            {step.titleAction}
          </div>
          <p className="wrap-break-word text-xs text-muted">{step.detail}</p>
          {step.action && <div className="mt-2 flex justify-center">{step.action}</div>}
        </li>
      ))}
    </ol>
  );

  // the padding keeps the pulsing marker from being clipped by the scroll box
  return scrollable
    ? <div ref={scroller} className="relative -my-2 min-w-0 overflow-x-auto py-2" data-testid="timeline-scroll">{list}</div>
    : list;
}
