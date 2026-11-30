"use client";

import { Button } from "@/components/ui/button";

export function PrintButton({ label = "Cetak" }: { label?: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      className="h-10 print:hidden"
      onClick={() => window.print()}
    >
      {label}
    </Button>
  );
}
