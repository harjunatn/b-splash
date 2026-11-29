import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";

export default function CoachLayout({ children }: { children: ReactNode }) {
  return <AppShell roleLabel="Coach">{children}</AppShell>;
}
