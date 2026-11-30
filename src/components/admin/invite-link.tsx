"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Link undangan dengan tombol salin dan kirim lewat WhatsApp. Alamat lengkapnya
 * baru disusun saat tombol ditekan, karena bergantung pada alamat app yang
 * sedang dibuka admin.
 */
export function InviteLink({
  token,
  recipientName,
  recipientPhone,
}: {
  token: string;
  recipientName: string | null;
  recipientPhone: string | null;
}) {
  const [copied, setCopied] = useState(false);

  const inviteUrl = () => `${window.location.origin}/invite/${token}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(inviteUrl());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Salin link undangan ini:", inviteUrl());
    }
  }

  function sendViaWhatsApp() {
    const greeting = recipientName ? `Halo ${recipientName}, ` : "Halo, ";
    const text = `${greeting}ini link untuk masuk ke aplikasi les renang B-Splash: ${inviteUrl()}`;
    const target = recipientPhone ? `https://wa.me/${recipientPhone}` : "https://wa.me/";
    window.open(
      `${target}?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" onClick={sendViaWhatsApp}>
        Kirim via WA
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={copy}>
        {copied ? "Tersalin" : "Salin link"}
      </Button>
      <span role="status" className="sr-only">
        {copied ? "Link undangan tersalin." : ""}
      </span>
    </div>
  );
}
