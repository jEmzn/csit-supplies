import { Suspense } from "react";
import { LoadingState } from "@/components/patterns/AsyncState";
import { PointsScreen } from "@/features/points/PointsScreen";

export default function Page() {
  return (
    <Suspense fallback={<LoadingState />}>
      <PointsScreen />
    </Suspense>
  );
}
