"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth";
import { addDays, isDateString, todayInJakarta } from "@/lib/dates";
import { EVENT_IMAGE_BUCKET } from "@/lib/events";
import { createClient } from "@/lib/supabase/server";

// Tanpa tanggal event, banner tampil selama ini sejak disimpan.
const DEFAULT_SHOW_DAYS = 30;

const id = z.guid();
const optionalDate = z
  .string()
  .refine((v) => v === "" || isDateString(v), "Tanggal tidak valid.")
  .transform((v) => v || null);

const eventInput = z.object({
  id: id.optional(),
  title: z
    .string()
    .trim()
    .min(2, "Judul minimal 2 huruf.")
    .max(80, "Judul maksimal 80 huruf."),
  body: z.string().trim().max(2000, "Deskripsi maksimal 2000 huruf."),
  startsOn: optionalDate,
  endsOn: optionalDate,
  showUntil: optionalDate,
  linkUrl: z
    .string()
    .trim()
    .max(500, "Link terlalu panjang.")
    .refine((v) => v === "" || /^https:\/\/\S+$/.test(v), {
      message: "Link harus diawali https:// dan tanpa spasi.",
    })
    .transform((v) => v || null),
  linkLabel: z
    .string()
    .trim()
    .max(30, "Teks tombol maksimal 30 huruf.")
    .transform((v) => v || null),
  // Diisi form setelah gambar terunggah dari browser admin.
  imagePath: z
    .string()
    .regex(/^[0-9a-f-]{36}\.jpg$/)
    .optional(),
  imageWidth: z.coerce.number().int().min(1).max(5000).optional(),
  imageHeight: z.coerce.number().int().min(1).max(5000).optional(),
  removeImage: z.literal("on").optional(),
});

const INVALID: ActionResult = { ok: false, message: "Isian tidak valid." };
const FAILED: ActionResult = {
  ok: false,
  message: "Tidak bisa menyimpan. Coba lagi.",
};

async function adminClient() {
  const user = await requireRole("admin");
  return { supabase: await createClient(), user };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Menghapus file gambar yang sudah tidak dipakai. Gagal di sini tidak fatal. */
async function removeImage(supabase: Supabase, path: string | null) {
  if (!path) return;
  const { error } = await supabase.storage.from(EVENT_IMAGE_BUCKET).remove([path]);
  if (error) console.error("Hapus gambar event gagal:", error.message);
}

/** Menambah event baru, atau mengubah event yang sudah ada kalau `id` diisi. */
export async function saveEvent(formData: FormData): Promise<ActionResult> {
  const parsed = eventInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? INVALID.message,
    };
  }
  const input = parsed.data;

  if (input.endsOn && !input.startsOn) {
    return { ok: false, message: "Isi tanggal mulai event dulu." };
  }
  if (input.startsOn && input.endsOn && input.endsOn < input.startsOn) {
    return {
      ok: false,
      message: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
    };
  }

  const newImage =
    input.imagePath && input.imageWidth && input.imageHeight
      ? {
          image_path: input.imagePath,
          image_width: input.imageWidth,
          image_height: input.imageHeight,
        }
      : null;
  if (input.imagePath && !newImage) return INVALID;

  const { supabase, user } = await adminClient();
  const today = todayInJakarta();
  const showUntil =
    input.showUntil ??
    input.endsOn ??
    input.startsOn ??
    addDays(today, DEFAULT_SHOW_DAYS);

  const fields = {
    title: input.title,
    body: input.body,
    starts_on: input.startsOn,
    ends_on: input.endsOn,
    show_until: showUntil,
    link_url: input.linkUrl,
    link_label: input.linkUrl ? input.linkLabel : null,
  };
  const note =
    showUntil < today
      ? " Banner tidak tampil karena tanggal tampilnya sudah lewat."
      : "";

  if (!input.id) {
    const { error } = await supabase
      .from("events")
      .insert({ ...fields, ...newImage, created_by: user.id });
    if (error) return FAILED;
    refresh();
    return { ok: true, message: `Event ditambahkan.${note}` };
  }

  const { data: current } = await supabase
    .from("events")
    .select("image_path")
    .eq("id", input.id)
    .maybeSingle();
  if (!current) return { ok: false, message: "Event tidak ditemukan." };

  const imageChange = newImage
    ? newImage
    : input.removeImage
      ? { image_path: null, image_width: null, image_height: null }
      : {};
  const { error } = await supabase
    .from("events")
    .update({ ...fields, ...imageChange })
    .eq("id", input.id);
  if (error) return FAILED;

  if (newImage || input.removeImage) {
    await removeImage(supabase, current.image_path);
  }
  refresh();
  return { ok: true, message: `Perubahan disimpan.${note}` };
}

/** Menampilkan atau menyembunyikan banner tanpa menghapus event-nya. */
export async function setEventPublished(
  formData: FormData,
): Promise<ActionResult> {
  const parsed = z
    .object({ id, published: z.enum(["true", "false"]) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;

  const { supabase } = await adminClient();
  const { error } = await supabase
    .from("events")
    .update({ published: parsed.data.published === "true" })
    .eq("id", parsed.data.id);
  if (error) return FAILED;

  refresh();
  return { ok: true };
}

export async function deleteEvent(formData: FormData): Promise<ActionResult> {
  const parsed = z.object({ id }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;

  const { supabase } = await adminClient();
  const { data: removed, error } = await supabase
    .from("events")
    .delete()
    .eq("id", parsed.data.id)
    .select("image_path");
  if (error) return FAILED;

  await removeImage(supabase, removed[0]?.image_path ?? null);
  refresh();
  return { ok: true };
}
