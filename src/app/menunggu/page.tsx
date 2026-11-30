import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard, AuthCardSkeleton } from "@/components/auth/auth-card";
import { SignOutForm } from "@/components/auth/sign-out-form";
import { OwnRegistrations } from "@/components/registration/own-registrations";
import { buttonVariants } from "@/components/ui/button";
import { WaButton } from "@/components/wa-button";
import { requireUser } from "@/lib/auth";
import { adminWhatsApp } from "@/lib/env";
import { homeFor } from "@/lib/routes";

export const metadata: Metadata = { title: "Akun belum terhubung" };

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
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Kamu masuk sebagai{" "}
        <span className="font-semibold text-foreground">
          {user.email ?? user.fullName}
        </span>
        .
      </p>

      <OwnRegistrations userId={user.id} />

      <section aria-labelledby="new-student" className="space-y-2">
        <h2 id="new-student" className="text-base font-semibold">
          Anak belum pernah les di B-Splash?
        </h2>
        <Link
          href="/daftar"
          className={buttonVariants({
            size: "lg",
            className: "h-11 w-full text-base",
          })}
        >
          Daftarkan murid baru
        </Link>
      </section>

      <section aria-labelledby="existing-student" className="space-y-2">
        <h2 id="existing-student" className="text-base font-semibold">
          Anak sudah les di B-Splash?
        </h2>
        <p className="text-sm text-muted-foreground">
          Buka link undangan yang dikirim admin lewat WhatsApp untuk
          menghubungkan akun ini. Tidak perlu mendaftar lagi.
        </p>
        <WaButton
          variant="outline"
          className="h-11 w-full"
          phone={adminWhatsApp}
          text="Halo Admin B-Splash, saya minta link undangan untuk aplikasi les renang. Nama anak saya: "
        >
          Minta link undangan via WA
        </WaButton>
      </section>

      <SignOutForm
        formClassName="border-t pt-4"
        variant="ghost"
        className="w-full"
      />
    </div>
  );
}
