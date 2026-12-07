import { Suspense } from "react";
import { LoadingState } from "@/components/patterns/AsyncState";
import { RequesterStatusScreen } from "@/features/status/RequesterStatusScreen";

export default function Page() {
  return (
    <Suspense fallback={<LoadingState />}>
      <RequesterStatusScreen />
    </Suspense>
  );
}
