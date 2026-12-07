import { redirect } from "next/navigation";
import { purchaseRequestFormPath } from "@/lib/nav";

export default async function Page({ searchParams }: { searchParams: Promise<{ materialId?: string | string[] }> }) {
  const { materialId } = await searchParams;
  redirect(purchaseRequestFormPath(typeof materialId === "string" ? materialId : undefined));
}
