import { COMMON_TEXT } from "@/constants/common";
import { useId } from "react";
import { Layers3, XCircle, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/shadcn/badge";
import { Card } from "@/components/ui/shadcn/card";
import { Separator } from "@/components/ui/shadcn/separator";
import { TabsList, TabsTrigger } from "@/components/ui/shadcn/tabs";

type StatusTabItem = { value: string; icon: LucideIcon; label: string };
type StatusTabsListProps = {
  workflow: readonly StatusTabItem[];
  cancelledLabel?: string;
  counts: Partial<Record<string, number>>;
};

export function StatusTabsList({ workflow, cancelledLabel, counts }: StatusTabsListProps) {
  return (
    <Card className="w-full min-w-0 shrink-0 gap-0 p-2">
      <TabsList aria-label={COMMON_TEXT.filterByStatus} className="mx-0 flex-wrap gap-x-2 border-0 p-0">
        <div className="flex min-w-0 flex-wrap gap-1">
          {workflow.map((item) => <StatusTab key={item.value} {...item} count={counts[item.value]} />)}
        </div>
        <div className="flex items-stretch gap-2">
          <Separator orientation="vertical" className="self-stretch data-[orientation=vertical]:h-auto" />
          {cancelledLabel && (
            <>
              <StatusTab value="CANCELLED" icon={XCircle} label={cancelledLabel} count={counts.CANCELLED} />
              <Separator orientation="vertical" className="self-stretch data-[orientation=vertical]:h-auto" />
            </>
          )}
          <StatusTab value="ALL" icon={Layers3} label={COMMON_TEXT.all} count={counts.ALL} />
        </div>
      </TabsList>
    </Card>
  );
}

function StatusTab({ value, icon: Icon, label, count }: StatusTabItem & { count?: number }) {
  const countId = useId();
  return (
    <TabsTrigger
      value={value}
      data-testid={`tab-${value}`}
      aria-label={label}
      aria-describedby={count === undefined ? undefined : countId}
      className="relative flex items-center gap-2 rounded-md border-0 px-3 text-sm after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-full after:bg-accent-500 after:opacity-0 data-[state=active]:after:opacity-100"
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {label}
      {count !== undefined && (
        <Badge id={countId} data-testid={`tab-count-${value}`} variant={count > 0 ? "accent" : "secondary"} className="min-w-6 justify-center tabular-nums">
          {count}<span className="sr-only">{COMMON_TEXT.itemCountSuffix}</span>
        </Badge>
      )}
    </TabsTrigger>
  );
}
