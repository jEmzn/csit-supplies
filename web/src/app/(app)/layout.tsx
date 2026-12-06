"use client";

import type { ReactNode } from "react";
import { AuthGate } from "@/components/AuthGate";
import { AppShell } from "@/components/AppShell";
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
