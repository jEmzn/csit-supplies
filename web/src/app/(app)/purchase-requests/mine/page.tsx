import { redirect } from "next/navigation";
import { requesterStatusPath } from "@/lib/nav";

export default function Page() {
  redirect(requesterStatusPath("purchases"));
}
