import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";

const NAV = [
  { href: "/coach", label: "Sesi" },
  { href: "/coach/jadwal", label: "Slot mingguan" },
];

export default function CoachLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell roleLabel="Coach" nav={NAV}>
      {children}
    </AppShell>
  );
}
