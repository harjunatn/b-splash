"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

export function GoogleSignInButton({
  next,
  label = "Masuk dengan Google",
}: {
  /** Path tujuan setelah login, misalnya halaman undangan. */
  next?: string | null;
  label?: string;
}) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleClick() {
    setPending(true);
    setFailed(false);

    const redirectTo = new URL("/auth/callback", window.location.origin);
    if (next) redirectTo.searchParams.set("next", next);

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirectTo.toString() },
    });

    // Kalau berhasil, browser langsung berpindah ke halaman Google.
    if (error) {
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        size="lg"
        className="h-11 w-full gap-2 text-base"
        onClick={handleClick}
        disabled={pending}
        aria-busy={pending}
      >
        <GoogleIcon />
        {pending ? "Membuka Google…" : label}
      </Button>
      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          Tidak bisa membuka login Google. Coba lagi.
        </p>
      ) : null}
    </div>
  );
}

function GoogleIcon() {
  return (
    <span
      aria-hidden="true"
      className="flex size-6 items-center justify-center rounded-full bg-white font-sans text-sm leading-none font-bold text-[#4285f4]"
    >
      G
    </span>
  );
}
