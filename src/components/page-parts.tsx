import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeading({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-5 space-y-1">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {description ? (
        <p className="text-sm text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}

export function Panel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl bg-card p-4 shadow-xs ring-1 ring-foreground/10",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <Panel className="text-center text-sm text-muted-foreground">
      {children}
    </Panel>
  );
}

/** Placeholder selama data yang butuh sesi masih dimuat. */
export function PanelsSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div className="grid gap-3" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="h-24 animate-pulse rounded-2xl bg-muted"
        />
      ))}
    </div>
  );
}
