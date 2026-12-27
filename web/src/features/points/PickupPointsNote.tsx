import Link from "next/link";
import { Gift } from "lucide-react";
import type { PickupPointsResult } from "@/api/types";
import { PICKUP_POINTS_NOTE, POINTS_TEXT } from "@/constants/points";
import { POINTS_PATH } from "@/lib/nav";

/** Under the timeline of a received pickup: whether it earned points, or why not. */
export function PickupPointsNote({ result }: { result: PickupPointsResult }) {
  return (
    <p className="mt-3 flex items-start gap-2 text-sm" data-testid="pickup-points" data-result={result}>
      <Gift aria-hidden className="mt-0.5 size-4 shrink-0 text-primary-700" />
      <span className="min-w-0">
        {PICKUP_POINTS_NOTE[result]}{" "}
        <Link href={POINTS_PATH} className="font-semibold whitespace-nowrap text-primary-800 underline underline-offset-2">{POINTS_TEXT.viewPoints}</Link>
      </span>
    </p>
  );
}
