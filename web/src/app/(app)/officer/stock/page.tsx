import { Suspense } from "react";
import { StockScreen } from "@/features/stock/StockScreen";
import { LoadingState } from "@/components/patterns/AsyncState";

export default function Page() {
  return (
    <Suspense fallback={<LoadingState />}>
      <StockScreen />
    </Suspense>
  );
}
