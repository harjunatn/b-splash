import type { ReactNode } from "react";
import { BrandStripe } from "@/components/app-shell";
import { Wordmark } from "@/components/brand/wordmark";

/** Tata letak halaman sebelum login: wordmark di atas, satu kartu di tengah. */
export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-2 text-center">
          <Wordmark size="lg" />
          <p className="text-sm text-muted-foreground">
            Jadwal, absensi, dan reschedule les renang.
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-foreground/10">
          <BrandStripe />
          <div className="space-y-5 p-5">
            <div className="space-y-1">
              <h1 className="text-xl font-semibold">{title}</h1>
              {description ? (
                <p className="text-sm text-muted-foreground">{description}</p>
              ) : null}
            </div>
            {children}
          </div>
        </div>
      </div>
    </main>
  );
}

export function AuthCardSkeleton() {
  return (
    <div className="space-y-3" aria-hidden="true">
      <div className="h-11 animate-pulse rounded-lg bg-muted" />
      <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
    </div>
  );
}

export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "error" | "success";
  children: ReactNode;
}) {
  const tones = {
    info: "bg-secondary text-secondary-foreground",
    error: "bg-bs-red/10 text-bs-red-ink",
    success: "bg-bs-green/10 text-bs-green-ink",
  } as const;

  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-lg px-3 py-2.5 text-sm font-medium ${tones[tone]}`}
    >
      {children}
    </p>
  );
}
