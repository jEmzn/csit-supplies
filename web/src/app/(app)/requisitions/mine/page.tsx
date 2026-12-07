import { redirect } from "next/navigation";
import { REQUESTER_STATUS_PATH } from "@/lib/nav";

export default function Page() {
  redirect(REQUESTER_STATUS_PATH);
}
