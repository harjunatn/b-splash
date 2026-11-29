import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard, AuthCardSkeleton } from "@/components/auth/auth-card";
import { SubmitButton } from "@/components/submit-button";
import { signOut } from "@/lib/actions/auth";
import { requireUser } from "@/lib/auth";
import { homeFor } from "@/lib/routes";

export const metadata: Metadata = { title: "Menunggu undangan" };

export default function WaitingPage() {
  return (
    <AuthCard
      title="Akun belum terhubung"
      description="Akun ini belum punya akses ke data B-Splash."
    >
      <Suspense fallback={<AuthCardSkeleton />}>
        <WaitingPanel />
      </Suspense>
    </AuthCard>
  );
}

async function WaitingPanel() {
  const user = await requireUser();
  if (user.role) redirect(homeFor(user.role));

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Kamu masuk sebagai{" "}
        <span className="font-semibold text-foreground">
          {user.email ?? user.fullName}
        </span>
        . Buka link undangan yang dikirim admin lewat WhatsApp untuk
        menghubungkan akun ini.
      </p>
      <form action={signOut}>
        <SubmitButton variant="outline" className="h-11 w-full">
          Keluar
        </SubmitButton>
      </form>
    </div>
  );
}
