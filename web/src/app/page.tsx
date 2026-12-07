"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/AuthProvider";
import { homePathFor } from "@/lib/nav";
import { LoadingState } from "@/components/patterns/AsyncState";

/** `/` -> role home page, or /login when signed out. */
export default function IndexPage() {
  const { user, status } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (status === "anon") router.replace("/login");
    else if (status === "authed" && user) router.replace(homePathFor(user.role));
  }, [status, user, router]);
  return <LoadingState />;
}
