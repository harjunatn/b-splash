import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";

/**
 * Tombol keluar. Form-nya dikirim browser secara biasa ke /auth/signout,
 * bukan lewat router, supaya halaman dimuat ulang penuh dan tidak ada isi
 * halaman akun ini yang tertinggal di tab untuk akun berikutnya.
 */
export function SignOutForm({
  formClassName,
  children = "Keluar",
  ...props
}: Omit<ComponentProps<typeof Button>, "type"> & { formClassName?: string }) {
  return (
    <form action="/auth/signout" method="post" className={formClassName}>
      <Button type="submit" {...props}>
        {children}
      </Button>
    </form>
  );
}
