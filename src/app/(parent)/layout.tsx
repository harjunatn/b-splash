import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";

export default function ParentLayout({ children }: { children: ReactNode }) {
  return <AppShell roleLabel="Orang tua">{children}</AppShell>;
}
