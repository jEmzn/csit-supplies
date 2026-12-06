import { Suspense } from "react";
import { StockScreen } from "@/features/stock/StockScreen";
import { Spinner } from "@/components/ui/Feedback";

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <StockScreen />
    </Suspense>
  );
}
