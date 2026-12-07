"use client";

import type { ReactNode } from "react";
import { AuthGate } from "@/features/auth/AuthGate";
import { AppShell } from "@/components/layout/AppShell";
import { DraftProvider } from "@/providers/DraftProvider";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      <DraftProvider>
        <AppShell>{children}</AppShell>
      </DraftProvider>
    </AuthGate>
  );
}
