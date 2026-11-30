import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";

const NAV = [
  { href: "/", label: "Anak saya", also: ["/anak", "/event"] },
  { href: "/jadwal", label: "Jadwal", also: ["/reschedule"] },
];

export default function ParentLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell roleLabel="Orang tua" nav={NAV}>
      {children}
    </AppShell>
  );
}
