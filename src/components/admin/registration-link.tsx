"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Link pendaftaran murid baru untuk dibagikan B-Splash. Alamat lengkapnya baru
 * disusun saat tombol ditekan, karena bergantung pada alamat app yang dibuka.
 */
export function RegistrationLink() {
  const [copied, setCopied] = useState(false);

  const registerUrl = () => `${window.location.origin}/daftar`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(registerUrl());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Salin link pendaftaran ini:", registerUrl());
    }
  }

  function shareViaWhatsApp() {
    const text = `Pendaftaran murid baru les renang B-Splash bisa lewat link ini: ${registerUrl()}`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" onClick={copy}>
        {copied ? "Tersalin" : "Salin link"}
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={shareViaWhatsApp}>
        Bagikan via WA
      </Button>
      <span role="status" className="sr-only">
        {copied ? "Link pendaftaran tersalin." : ""}
      </span>
    </div>
  );
}
