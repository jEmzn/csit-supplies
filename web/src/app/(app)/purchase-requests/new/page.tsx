import { Suspense } from "react";
import { PurchaseRequestFormScreen } from "@/features/purchase/PurchaseRequestFormScreen";
import { Spinner } from "@/components/ui/Feedback";

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <PurchaseRequestFormScreen />
    </Suspense>
  );
}
