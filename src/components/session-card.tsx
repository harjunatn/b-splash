import Link from "next/link";
import type { ReactNode } from "react";
import { Panel } from "@/components/page-parts";
import { Badge } from "@/components/ui/badge";
import { formatSessionTime } from "@/lib/format";

/** Satu sesi atau slot: jam, judul, jumlah kursi terisi, dan daftar nama murid. */
export function SessionCard({
  startTime,
  title,
  names,
  capacity,
  emptyText = "Belum ada murid.",
  muted = false,
  href,
  children,
}: {
  startTime: string;
  title?: string;
  names: string[];
  capacity: number;
  emptyText?: string;
  /** Tampil redup, misalnya untuk slot nonaktif. */
  muted?: boolean;
  /** Kalau diisi, kartu menampilkan tautan ke halaman absensi sesi ini. */
  href?: string;
  children?: ReactNode;
}) {
  const sorted = [...names].sort((a, b) => a.localeCompare(b, "id"));
  const isFull = sorted.length >= capacity;

  return (
    <Panel className={muted ? "space-y-2 opacity-60" : "space-y-2"}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="min-w-0 font-heading text-base font-semibold">
          {formatSessionTime(startTime)}
          {title ? (
            <span className="font-sans font-normal text-muted-foreground">
              {" "}
              · {title}
            </span>
          ) : null}
        </h3>
        <Badge variant={isFull ? "default" : "secondary"}>
          {sorted.length}/{capacity} anak
        </Badge>
      </div>
      <p className="text-sm text-muted-foreground">
        {sorted.length > 0 ? sorted.join(", ") : emptyText}
      </p>
      {href ? (
        <Link
          href={href}
          className="inline-block text-sm font-semibold text-primary"
        >
          Buka absensi →
        </Link>
      ) : null}
      {children}
    </Panel>
  );
}
