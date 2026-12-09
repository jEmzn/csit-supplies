import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChartNoAxesColumn, ChevronLeft, ChevronRight, ClipboardList, PackageSearch, ShoppingCart } from "lucide-react";
import type { MonthlyReport } from "@/api/types";
import { COMMON_TEXT } from "@/constants/common";
import { LOW_STOCK_LIMIT, REPORTS_TEXT } from "@/constants/reports";
import { CardSection } from "@/components/patterns/PageSections";
import { Button } from "@/components/ui/shadcn/button";
import { cn } from "@/lib/cn";

const formatNumber = new Intl.NumberFormat("th-TH");

function tooltipOffset(anchor: number, size: number, viewportSize: number) {
  const gap = 12;
  const inset = 8;
  const limit = viewportSize - size - inset;
  const preferred = anchor + gap <= limit ? anchor + gap : anchor - size - gap;
  return Math.max(inset, Math.min(preferred, limit));
}

export function MonthlyReportStats({ report }: { report?: MonthlyReport }) {
  const stats = [
    { label: REPORTS_TEXT.lowStock, value: report?.summary.filter((row) => row.closing <= LOW_STOCK_LIMIT).length, icon: PackageSearch, iconColor: "bg-warning-50 text-warning-700" },
    { label: REPORTS_TEXT.issuedRequisitionCount, value: report?.requisitions.length, icon: ClipboardList, iconColor: "bg-primary-100 text-primary" },
    { label: COMMON_TEXT.purchaseRequests, value: report?.purchaseRequestCount, icon: ShoppingCart, iconColor: "bg-accent-100 text-primary-900" },
  ];

  return (
    <div className="grid min-w-0 flex-1 grid-cols-3 gap-2 sm:gap-3">
      {stats.map(({ label, value, icon: Icon, iconColor }) => (
        <CardSection key={label} className="flex h-full min-w-0 justify-center gap-0 bg-surface p-2.5 sm:p-3">
          <div className="flex min-w-0 flex-col gap-2 @min-[51rem]/officer:flex-row @min-[51rem]/officer:items-center @min-[51rem]/officer:gap-3">
            <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-md sm:size-10", iconColor)}>
              <Icon className="size-4 sm:size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-xs leading-snug font-medium text-muted sm:text-sm">{label}</p>
              <p className="mt-1 text-2xl leading-none font-semibold tabular-nums">
                {value == null ? COMMON_TEXT.unavailable : formatNumber.format(value)}
              </p>
            </div>
          </div>
        </CardSection>
      ))}
    </div>
  );
}

export function MonthlyReportOverview({ report, expanded, actions, fallback }: {
  report?: MonthlyReport;
  expanded: boolean;
  actions: ReactNode;
  fallback?: ReactNode;
}) {
  return (
    <div className={cn(
      "grid min-h-0 min-w-0 gap-3 p-px",
      expanded
        ? "flex-1 grid-rows-1"
        : "shrink-0 basis-[38%] overflow-y-auto @min-[48rem]/officer:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] @min-[48rem]/officer:grid-rows-1",
    )}>
      <MaterialDemandChart materials={report?.summary} expanded={expanded} actions={actions} fallback={fallback} />
      {!expanded && report && <LowStockCard materials={report.summary} />}
    </div>
  );
}

type ReportMaterials = MonthlyReport["summary"];

function MaterialDemandChart({ materials, expanded, actions, fallback }: {
  materials?: ReportMaterials;
  expanded: boolean;
  actions: ReactNode;
  fallback?: ReactNode;
}) {
  const [selectedId, setSelectedId] = useState<number>();
  const [tooltipMaterialId, setTooltipMaterialId] = useState<number>();
  const tooltipId = useId();
  const tooltipCard = useRef<HTMLDivElement>(null);
  const tooltipAnchor = useRef({ x: 0, y: 0 });
  const scrollArea = useRef<HTMLDivElement>(null);
  const [scrollEdges, setScrollEdges] = useState({ left: false, right: false });
  const sorted = [...(materials ?? [])].sort((a, b) => b.requested - a.requested);
  const selected = sorted.find((row) => row.materialId === selectedId) ?? sorted[0];
  const tooltipMaterial = sorted.find((row) => row.materialId === tooltipMaterialId);
  const max = Math.max(1, Math.ceil((sorted[0]?.requested ?? 0) * 1.25));
  const canScroll = scrollEdges.left || scrollEdges.right;

  const positionTooltip = useCallback(() => {
    const viewport = scrollArea.current?.getBoundingClientRect();
    const card = tooltipCard.current;
    if (!viewport || !card) return;
    const { x, y } = tooltipAnchor.current;
    const left = tooltipOffset(x - viewport.left, card.offsetWidth, viewport.width);
    const top = tooltipOffset(y - viewport.top, card.offsetHeight, viewport.height);
    card.style.transform = `translate(${left}px, ${top}px)`;
  }, []);

  useLayoutEffect(() => {
    if (tooltipMaterial) positionTooltip();
  }, [tooltipMaterial, positionTooltip]);

  useEffect(() => {
    const viewport = scrollArea.current;
    if (!viewport) return;
    const update = () => {
      const left = viewport.scrollLeft > 1;
      const right = viewport.scrollWidth - viewport.clientWidth - viewport.scrollLeft > 1;
      setScrollEdges((previous) => previous.left === left && previous.right === right ? previous : { left, right });
      positionTooltip();
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(viewport);
    viewport.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer?.disconnect();
      viewport.removeEventListener("scroll", update);
    };
  }, [materials, positionTooltip]);

  function scrollChart(direction: number) {
    const viewport = scrollArea.current;
    viewport?.scrollBy({
      left: viewport.clientWidth * 0.75 * direction,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  function moveTooltip(x: number, y: number) {
    tooltipAnchor.current = { x, y };
    positionTooltip();
  }

  return (
    <CardSection className={cn("flex min-w-0 flex-col gap-0 p-3 sm:p-4", expanded ? "min-h-0" : "min-h-52 @min-[48rem]/officer:min-h-0")}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h2 id="material-demand-heading" className="flex items-center gap-2 text-base font-semibold text-primary">
          <ChartNoAxesColumn className="size-4 shrink-0" aria-hidden />
          {REPORTS_TEXT.materialDemand}
        </h2>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
          {actions}
        </div>
      </div>
      <p className="shrink-0 text-xs text-muted sm:text-sm">{REPORTS_TEXT.materialDemandDescription}</p>
      <div id="monthly-report-chart" className="flex min-h-0 flex-1 flex-col">
        {selected ? (
          <>
            <div className="mt-2 flex min-h-0 flex-1 items-center">
              {canScroll && (
                <Button variant="ghost" size="icon" className="h-10 w-7 text-primary" aria-label={REPORTS_TEXT.scrollChartLeft} title={REPORTS_TEXT.scrollChartLeft} disabled={!scrollEdges.left} onClick={() => scrollChart(-1)}>
                  <ChevronLeft aria-hidden />
                </Button>
              )}
              <div className="relative h-full min-w-0 flex-1 overflow-hidden rounded-md">
                <div ref={scrollArea} onScroll={() => setTooltipMaterialId(undefined)} className="h-full overflow-auto overscroll-x-contain rounded-md [scrollbar-color:var(--color-primary-300)_var(--color-primary-50)] [scrollbar-width:thin]">
                  <ol aria-labelledby="material-demand-heading" className="flex h-full min-h-20 w-max min-w-full">
                    {sorted.map((row) => {
                      const quantity = formatNumber.format(row.requested);
                      const active = row.materialId === selected.materialId;
                      return (
                        <li key={row.materialId} className="flex min-w-14 flex-1">
                          <button
                            type="button"
                            aria-label={`${row.materialName} ${quantity} ${row.unit}`}
                            aria-pressed={active}
                            aria-describedby={tooltipMaterial?.materialId === row.materialId ? tooltipId : undefined}
                            onClick={() => setSelectedId(row.materialId)}
                            onPointerEnter={(event) => {
                              if (event.pointerType !== "touch") {
                                moveTooltip(event.clientX, event.clientY);
                                setTooltipMaterialId(row.materialId);
                              }
                            }}
                            onPointerMove={(event) => {
                              if (event.pointerType !== "touch") moveTooltip(event.clientX, event.clientY);
                            }}
                            onPointerLeave={() => setTooltipMaterialId(undefined)}
                            onFocus={(event) => {
                              if (event.currentTarget.matches(":focus-visible")) {
                                const bar = event.currentTarget.getBoundingClientRect();
                                moveTooltip(bar.left + bar.width / 2, bar.top + bar.height / 2);
                                setTooltipMaterialId(row.materialId);
                              }
                            }}
                            onBlur={() => setTooltipMaterialId(undefined)}
                            onKeyDown={(event) => {
                              if (event.key === "Escape") setTooltipMaterialId(undefined);
                            }}
                            className="group flex min-w-0 flex-1 flex-col rounded-sm text-xs focus-visible:-outline-offset-2"
                          >
                            <span aria-hidden className="flex min-h-0 w-full flex-1 items-end justify-center border-r border-b border-primary-100 bg-primary-50 bg-[repeating-linear-gradient(to_top,transparent_0%,transparent_calc(25%-1px),var(--color-primary-100)_calc(25%-1px),var(--color-primary-100)_25%)]">
                              <span
                                className={cn("relative w-1/2 max-w-7 rounded-t-sm", active ? "bg-primary-700" : "bg-primary-500 group-hover:bg-primary-700")}
                                style={{ height: `${row.requested / max * 100}%` }}
                              >
                                <span className="absolute bottom-full left-1/2 -translate-x-1/2 text-[10px] font-semibold text-primary tabular-nums">
                                  {quantity}
                                </span>
                              </span>
                            </span>
                            <span className="w-full px-0.5 pt-1 text-center text-[10px] whitespace-nowrap text-muted">{row.materialCode}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </div>
                {tooltipMaterial && (
                  <div
                    ref={tooltipCard}
                    id={tooltipId}
                    role="tooltip"
                    className="pointer-events-none absolute top-0 left-0 z-10 max-h-[calc(100%-1rem)] w-48 max-w-[calc(100%-1rem)] space-y-1 overflow-hidden rounded-md border border-line bg-surface/85 px-3 py-2 text-xs leading-snug shadow-pop backdrop-blur-[4px]"
                  >
                    <p className="font-semibold text-ink wrap-break-word">{tooltipMaterial.materialName}</p>
                    <p className="flex items-baseline justify-between gap-2 text-muted">
                      {tooltipMaterial.materialCode}
                      <span className="text-right font-semibold text-primary tabular-nums">
                        {formatNumber.format(tooltipMaterial.requested)} {tooltipMaterial.unit}
                      </span>
                    </p>
                  </div>
                )}
              </div>
              {canScroll && (
                <Button variant="ghost" size="icon" className="h-10 w-7 text-primary" aria-label={REPORTS_TEXT.scrollChartRight} title={REPORTS_TEXT.scrollChartRight} disabled={!scrollEdges.right} onClick={() => scrollChart(1)}>
                  <ChevronRight aria-hidden />
                </Button>
              )}
            </div>
            <p aria-live="polite" className="mt-1.5 truncate text-xs text-muted" title={selected.materialName}>
              {selected.materialName}{COMMON_TEXT.detailSuffix(`${formatNumber.format(selected.requested)} ${selected.unit}`)}
            </p>
          </>
        ) : fallback ?? <p className="mt-3 text-sm text-muted">{REPORTS_TEXT.noMaterials}</p>}
      </div>
    </CardSection>
  );
}

function LowStockCard({ materials }: { materials: ReportMaterials }) {
  const lowStock = materials.filter((row) => row.closing <= LOW_STOCK_LIMIT).sort((a, b) => a.closing - b.closing);
  return (
    <CardSection className="flex min-h-52 min-w-0 flex-col gap-0 p-3 sm:p-4 @min-[48rem]/officer:min-h-0">
      <h2 id="low-stock-heading" className="flex shrink-0 items-center gap-2 text-base font-semibold text-primary">
        <PackageSearch className="size-4 shrink-0" aria-hidden />
        {REPORTS_TEXT.lowStock}
      </h2>
      <p className="mt-0.5 shrink-0 text-sm text-muted">{REPORTS_TEXT.lowStockRule(LOW_STOCK_LIMIT)}</p>
      {lowStock.length > 0 ? (
        <ul aria-labelledby="low-stock-heading" tabIndex={0} className="mt-3 max-h-36 min-h-0 flex-1 divide-y divide-line overflow-y-auto overscroll-y-contain rounded-sm pr-1 [scrollbar-color:var(--color-primary-300)_var(--color-primary-50)] [scrollbar-width:thin] @min-[48rem]/officer:max-h-none">
          {lowStock.map((row) => (
            <li key={row.materialId} className="flex justify-between gap-3 py-1.5 text-sm">
              <span className="min-w-0 wrap-break-word">{row.materialName}</span>
              <span className={cn("shrink-0 font-semibold tabular-nums", row.closing <= 0 ? "text-danger-600" : "text-warning-700")}>
                {formatNumber.format(row.closing)} {row.unit}
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-muted">{REPORTS_TEXT.noLowStock}</p>}
    </CardSection>
  );
}
