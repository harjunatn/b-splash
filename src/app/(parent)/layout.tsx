import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";

const NAV = [
  { href: "/", label: "Anak saya" },
  { href: "/jadwal", label: "Jadwal" },
];

export default function ParentLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell roleLabel="Orang tua" nav={NAV}>
      {children}
    </AppShell>
  );
}
