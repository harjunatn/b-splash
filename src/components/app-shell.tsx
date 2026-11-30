import { Suspense, type ReactNode } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import {
  NavTabs,
  NavTabsSkeleton,
  type NavItem,
} from "@/components/nav-tabs";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { signOut } from "@/lib/actions/auth";
import { getCurrentUser } from "@/lib/auth";

/**
 * Kerangka halaman setelah login. Header-nya statis supaya langsung tampil;
 * hanya nama akun yang menunggu sesi dibaca.
 */
export function AppShell({
  roleLabel,
  nav,
  children,
}: {
  roleLabel?: string;
  nav?: NavItem[];
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="bg-card shadow-xs print:hidden">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <Wordmark size="sm" />
            {roleLabel ? <Badge variant="secondary">{roleLabel}</Badge> : null}
          </div>
          <Suspense
            fallback={
              <div className="h-7 w-20 animate-pulse rounded-lg bg-muted" />
            }
          >
            <UserMenu />
          </Suspense>
        </div>
        <BrandStripe />
        {nav ? (
          <Suspense fallback={<NavTabsSkeleton count={nav.length} />}>
            <NavTabs items={nav} />
          </Suspense>
        ) : null}
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        {children}
      </main>
    </div>
  );
}

async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) return null;

  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="hidden truncate text-sm text-muted-foreground sm:inline">
        {user.fullName || user.email}
      </span>
      <form action={signOut}>
        <SubmitButton variant="outline" size="sm" pendingLabel="Keluar…">
          Keluar
        </SubmitButton>
      </form>
    </div>
  );
}

/** Garis lima warna logo di bawah header. */
export function BrandStripe() {
  return (
    <div aria-hidden="true" className="flex h-1">
      <span className="flex-1 bg-bs-blue" />
      <span className="flex-1 bg-bs-sky" />
      <span className="flex-1 bg-bs-pink" />
      <span className="flex-1 bg-bs-yellow" />
      <span className="flex-1 bg-bs-green" />
    </div>
  );
}
