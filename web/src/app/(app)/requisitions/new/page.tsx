import { NewRequisitionScreen } from "@/features/requisitions/NewRequisitionScreen";

export default async function Page({ searchParams }: { searchParams: Promise<{ purchase?: string | string[] }> }) {
  const { purchase } = await searchParams;
  const initialPurchase = typeof purchase === "string" ? purchase : undefined;
  return <NewRequisitionScreen key={initialPurchase} initialPurchase={initialPurchase} />;
}
