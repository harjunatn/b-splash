import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  AuthCard,
  AuthCardSkeleton,
  Notice,
} from "@/components/auth/auth-card";
import { DemoLogin } from "@/components/auth/demo-login";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { getCurrentUser } from "@/lib/auth";
import { isGoogleLoginEnabled } from "@/lib/auth-settings";
import { isDemoLoginEnabled } from "@/lib/demo";
import { loginErrorMessage } from "@/lib/messages";
import { homeFor, safeNextPath } from "@/lib/routes";

export const metadata: Metadata = { title: "Masuk" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthCard
      title="Masuk"
      description="Untuk orang tua murid, coach, dan admin B-Splash."
    >
      <Suspense fallback={<AuthCardSkeleton />}>
        <LoginPanel searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function LoginPanel({
  searchParams,
}: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const next = safeNextPath(params.next);

  const user = await getCurrentUser();
  if (user) redirect(next ?? homeFor(user.role));

  const errorMessage = loginErrorMessage(params.error);
  const googleEnabled = await isGoogleLoginEnabled();
  const demoEnabled = isDemoLoginEnabled();

  return (
    <div className="space-y-5">
      {errorMessage ? <Notice tone="error">{errorMessage}</Notice> : null}

      {googleEnabled ? (
        <GoogleSignInButton next={next} />
      ) : (
        <Notice>
          Login Google belum diaktifkan di project Supabase ini. Ikuti langkah
          di README untuk menyalakannya.
        </Notice>
      )}

      {demoEnabled ? <DemoLogin next={next} /> : null}

      <p className="text-sm text-muted-foreground">
        Belum punya akses? Minta link undangan ke admin B-Splash. Untuk anak
        yang belum pernah les,{" "}
        <Link href="/daftar" className="font-semibold text-primary">
          daftar murid baru
        </Link>
        .
      </p>
    </div>
  );
}
