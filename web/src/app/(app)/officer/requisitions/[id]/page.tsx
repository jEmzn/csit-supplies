import { Suspense } from "react";
import { LoadingState } from "@/components/patterns/AsyncState";
import { OfficerRequisitionDetailScreen } from "@/features/requisitions/OfficerRequisitionDetailScreen";

export default function Page() {
  return <Suspense fallback={<LoadingState />}><OfficerRequisitionDetailScreen /></Suspense>;
}
