"use client";

import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";

/**
 * Membuka WhatsApp dengan pesan yang sudah terisi. Kalau nomornya tidak
 * diketahui, WhatsApp meminta pengguna memilih penerimanya sendiri.
 */
export function WaButton({
  text,
  phone,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "type" | "onClick"> & {
  text: string;
  /** Nomor format internasional tanpa tanda plus, misalnya 62812xxxx. */
  phone?: string | null;
}) {
  function open() {
    const target = phone ? `https://wa.me/${phone}` : "https://wa.me/";
    window.open(
      `${target}?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  return (
    <Button type="button" onClick={open} {...props}>
      {children}
    </Button>
  );
}
