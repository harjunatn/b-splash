"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type NavItem = {
  href: string;
  label: string;
  /** Awalan path lain yang juga termasuk tab ini. */
  also?: string[];
};

/** Menu utama tiap peran. Item aktif adalah yang path-nya paling cocok. */
export function NavTabs({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const activeHref = items
    .filter((item) =>
      [item.href, ...(item.also ?? [])].some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
      ),
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav aria-label="Menu utama" className="border-t">
      <ul className="mx-auto flex w-full max-w-3xl gap-1 overflow-x-auto px-2">
        {items.map((item) => {
          const active = item.href === activeHref;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "block border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors",
                  active
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function NavTabsSkeleton({ count }: { count: number }) {
  return (
    <div aria-hidden="true" className="border-t">
      <div className="mx-auto flex w-full max-w-3xl gap-4 px-5 py-3">
        {Array.from({ length: count }, (_, index) => (
          <div key={index} className="h-4 w-16 animate-pulse rounded bg-muted" />
        ))}
      </div>
    </div>
  );
}
