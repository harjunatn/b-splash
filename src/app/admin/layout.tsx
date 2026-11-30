import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";

const NAV = [
  { href: "/admin", label: "Ringkasan" },
  { href: "/admin/jadwal", label: "Sesi" },
  { href: "/admin/reschedule", label: "Reschedule" },
  { href: "/admin/pendaftaran", label: "Pendaftaran" },
  { href: "/admin/absensi", label: "Absensi" },
  { href: "/admin/pembayaran", label: "Pembayaran" },
  { href: "/admin/slot", label: "Slot" },
  { href: "/admin/murid", label: "Murid" },
  { href: "/admin/coach", label: "Coach" },
  { href: "/admin/event", label: "Event" },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell roleLabel="Admin" nav={NAV}>
      {children}
    </AppShell>
  );
}
