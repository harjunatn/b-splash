import { formatDateLong } from "@/lib/dates";
import { supabaseUrl } from "@/lib/env";

export const EVENT_IMAGE_BUCKET = "event-images";

/** Alamat publik gambar event di Supabase Storage. */
export function eventImageUrl(path: string): string {
  return `${supabaseUrl}/storage/v1/object/public/${EVENT_IMAGE_BUCKET}/${path}`;
}

/** Tanggal event sebagai teks, atau null kalau event tidak punya tanggal. */
export function eventDateLabel(
  startsOn: string | null,
  endsOn: string | null,
): string | null {
  if (!startsOn) return null;
  if (!endsOn || endsOn === startsOn) return formatDateLong(startsOn);
  return `${formatDateLong(startsOn)} sampai ${formatDateLong(endsOn)}`;
}

export type EventVisibility = "visible" | "hidden" | "expired";

/** Apakah banner event sedang tampil untuk orang tua dan coach. */
export function eventVisibility(
  event: { published: boolean; show_until: string },
  today: string,
): EventVisibility {
  if (!event.published) return "hidden";
  return event.show_until >= today ? "visible" : "expired";
}
