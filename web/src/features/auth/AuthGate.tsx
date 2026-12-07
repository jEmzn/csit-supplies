"use client";

import { COMMON_TEXT } from "@/constants/common";
import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/providers/AuthProvider";
import { homePathFor, isPathAllowed } from "@/lib/nav";
import { LoadingState } from "@/components/patterns/AsyncState";

/** Route guard: anonymous -> /login, wrong role -> that role's home page. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const allowed = !!user && isPathAllowed(user.role, pathname);

  useEffect(() => {
    if (status === "anon") router.replace("/login");
    else if (status === "authed" && user && !allowed) router.replace(homePathFor(user.role));
  }, [status, user, allowed, router]);

  if (status === "loading" || !allowed) return <LoadingState label={COMMON_TEXT.checkingPermissions} />;
  return <>{children}</>;
}
