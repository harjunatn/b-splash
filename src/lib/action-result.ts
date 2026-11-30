/** Hasil Server Action yang ditampilkan form: pesan sukses atau pesan error. */
export type ActionResult =
  | { ok: true; message?: string }
  | { ok: false; message: string };

export type FormAction = (formData: FormData) => Promise<ActionResult>;
