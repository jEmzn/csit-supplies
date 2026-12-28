import { Suspense } from "react";
import { LoadingState } from "@/components/patterns/AsyncState";
import { OfficerRequisitionsScreen } from "@/features/requisitions/OfficerRequisitionsScreen";

export default function Page() {
  return <Suspense fallback={<LoadingState />}><OfficerRequisitionsScreen /></Suspense>;
}
