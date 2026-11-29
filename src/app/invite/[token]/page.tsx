import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  AuthCard,
  AuthCardSkeleton,
  Notice,
} from "@/components/auth/auth-card";
import { DemoLogin } from "@/components/auth/demo-login";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { SubmitButton } from "@/components/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { acceptInvite, signOut } from "@/lib/actions/auth";
import { getCurrentUser } from "@/lib/auth";
import { isGoogleLoginEnabled } from "@/lib/auth-settings";
import { isDemoLoginEnabled } from "@/lib/demo";
import { roleLabel } from "@/lib/format";
import { inviteErrorMessage } from "@/lib/messages";
import { homeFor } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Undangan" };

type InviteProps = PageProps<"/invite/[token]">;

export default function InvitePage({ params, searchParams }: InviteProps) {
  return (
    <AuthCard title="Undangan B-Splash">
      <Suspense fallback={<AuthCardSkeleton />}>
        <InvitePanel params={params} searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function InvitePanel({ params, searchParams }: InviteProps) {
  const [{ token }, query] = await Promise.all([params, searchParams]);

  const supabase = await createClient();
  const [{ data: rows }, user] = await Promise.all([
    supabase.rpc("invite_preview", { p_token: token }),
    getCurrentUser(),
  ]);
  const invite = rows?.[0];

  if (!invite) {
    return (
      <Notice tone="error">
        Undangan tidak ditemukan. Periksa lagi link dari admin.
      </Notice>
    );
  }

  if (invite.status === "claimed") {
    return invite.claimed_by_me && user ? (
      <div className="space-y-4">
        <Notice tone="success">Undangan ini sudah kamu terima.</Notice>
        <Link
          href={homeFor(user.role)}
          className={buttonVariants({ size: "lg", className: "h-11 w-full" })}
        >
          Buka aplikasi
        </Link>
      </div>
    ) : (
      <Notice tone="error">
        Undangan ini sudah dipakai. Minta admin mengirim undangan baru.
      </Notice>
    );
  }

  if (invite.status === "expired") {
    return (
      <Notice tone="error">
        Undangan sudah kedaluwarsa. Minta admin mengirim undangan baru.
      </Notice>
    );
  }

  const errorMessage = inviteErrorMessage(query.error);
  const invitePath = `/invite/${token}`;
  const hasOtherRole = Boolean(user?.role && user.role !== invite.role);

  return (
    <div className="space-y-5">
      {errorMessage ? <Notice tone="error">{errorMessage}</Notice> : null}

      <dl className="space-y-3 rounded-xl bg-secondary p-4 text-sm">
        {invite.recipient_name ? (
          <InviteDetail label="Untuk" value={invite.recipient_name} />
        ) : null}
        <InviteDetail label="Peran" value={roleLabel(invite.role)} />
        {invite.coach_name ? (
          <InviteDetail label="Data coach" value={invite.coach_name} />
        ) : null}
        {invite.student_names.length > 0 ? (
          <InviteDetail label="Anak" value={invite.student_names.join(", ")} />
        ) : null}
      </dl>

      {!user ? (
        <SignedOutActions invitePath={invitePath} />
      ) : hasOtherRole ? (
        <div className="space-y-3">
          <Notice tone="error">
            Akun {user.email} sudah terdaftar dengan peran lain. Keluar dulu,
            lalu buka lagi link ini dengan akun yang berbeda.
          </Notice>
          <form action={signOut}>
            <SubmitButton variant="outline" className="h-11 w-full">
              Keluar
            </SubmitButton>
          </form>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Kamu masuk sebagai{" "}
            <span className="font-semibold text-foreground">
              {user.email ?? user.fullName}
            </span>
            . Undangan akan terhubung ke akun ini.
          </p>
          <form action={acceptInvite}>
            <input type="hidden" name="token" value={token} />
            <SubmitButton
              size="lg"
              className="h-11 w-full text-base"
              pendingLabel="Menghubungkan…"
            >
              Terima undangan
            </SubmitButton>
          </form>
          <form action={signOut}>
            <SubmitButton variant="ghost" className="w-full">
              Bukan akun ini? Keluar
            </SubmitButton>
          </form>
        </div>
      )}
    </div>
  );
}

async function SignedOutActions({ invitePath }: { invitePath: string }) {
  const googleEnabled = await isGoogleLoginEnabled();
  const demoEnabled = isDemoLoginEnabled();

  return (
    <div className="space-y-5">
      {googleEnabled ? (
        <GoogleSignInButton
          next={invitePath}
          label="Masuk dengan Google untuk menerima"
        />
      ) : (
        <Notice>
          Login Google belum diaktifkan di project Supabase ini, jadi undangan
          baru bisa dicoba lewat akun demo.
        </Notice>
      )}
      {demoEnabled ? <DemoLogin next={invitePath} /> : null}
    </div>
  );
}

function InviteDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  );
}
