"use client";

import {
  createContext,
  use,
  useState,
  useTransition,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import type { ActionResult, FormAction } from "@/lib/action-result";
import { cn } from "@/lib/utils";

const PendingContext = createContext(false);

/**
 * Form yang memanggil Server Action dan menampilkan hasilnya di bawah form.
 *
 * Dikirim lewat onSubmit, bukan atribut `action`, supaya isian tidak hilang
 * saat server menolak (React mengosongkan form `action` setiap kali selesai).
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = true,
  confirmMessage,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  /** Kalau diisi, pengguna diminta mengonfirmasi sebelum form dikirim. */
  confirmMessage?: string;
}) {
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    const form = event.currentTarget;
    const formData = new FormData(form);

    startTransition(async () => {
      try {
        const next = await action(formData);
        setResult(next);
        if (next.ok && resetOnSuccess) form.reset();
      } catch (error) {
        // Kegagalan tak terduga (jaringan putus, server error) dicatat supaya
        // bisa dilacak, karena pengguna hanya melihat pesan umum.
        console.error("Aksi form gagal:", error);
        setResult({ ok: false, message: "Terjadi kesalahan. Coba lagi." });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className={className} aria-busy={pending}>
      <PendingContext value={pending}>{children}</PendingContext>
      {result?.message ? (
        <p
          role={result.ok ? "status" : "alert"}
          className={cn(
            "mt-2 text-sm font-medium",
            result.ok ? "text-bs-green-ink" : "text-bs-red-ink",
          )}
        >
          {result.message}
        </p>
      ) : null}
    </form>
  );
}

/** Tombol submit untuk ActionForm: nonaktif selama action berjalan. */
export function FormSubmit({
  children,
  pendingLabel,
  disabled,
  ...props
}: Omit<ComponentProps<typeof Button>, "type"> & { pendingLabel?: ReactNode }) {
  const pending = use(PendingContext);

  return (
    <Button
      type="submit"
      disabled={pending || disabled}
      aria-busy={pending}
      {...props}
    >
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
