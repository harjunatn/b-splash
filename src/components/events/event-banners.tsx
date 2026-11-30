import Image from "next/image";
import Link from "next/link";
import { todayInJakarta } from "@/lib/dates";
import { eventDateLabel, eventImageUrl } from "@/lib/events";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

/**
 * Banner event yang sedang tampil, untuk halaman awal orang tua dan coach.
 * Tidak merender apa pun kalau tidak ada event.
 *
 * Lebih dari satu event ditata sebaris dan digeser ke samping, supaya isi
 * utama halaman (anak atau sesi) tidak terdorong jauh ke bawah.
 */
export async function EventBanners({
  basePath,
}: {
  /** Awalan halaman detail: "/event" untuk orang tua, "/coach/event" untuk coach. */
  basePath: string;
}) {
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, title, starts_on, ends_on, image_path")
    .eq("published", true)
    .gte("show_until", todayInJakarta())
    .order("starts_on", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(5);

  if (!events || events.length === 0) return null;
  const many = events.length > 1;

  return (
    <section aria-label="Info event" className="mb-6">
      <ul
        className={cn(
          "flex gap-3",
          many &&
            "-mx-4 snap-x snap-mandatory scroll-px-4 overflow-x-auto px-4 py-1",
        )}
      >
        {events.map((event) => {
          const date = eventDateLabel(event.starts_on, event.ends_on);
          return (
            <li
              key={event.id}
              className={cn(
                "shrink-0",
                many ? "w-[85%] snap-start sm:w-[55%]" : "w-full",
              )}
            >
              <Link
                href={`${basePath}/${event.id}`}
                className="flex h-full flex-col overflow-hidden rounded-2xl bg-card shadow-xs ring-1 ring-foreground/10 transition-colors hover:bg-secondary"
              >
                {event.image_path ? (
                  <div className="relative aspect-[16/9] bg-secondary">
                    <Image
                      src={eventImageUrl(event.image_path)}
                      alt=""
                      fill
                      sizes={
                        many
                          ? "(max-width: 640px) 85vw, 420px"
                          : "(max-width: 768px) 100vw, 736px"
                      }
                      className="object-cover"
                    />
                  </div>
                ) : many ? (
                  // Di baris geser, event tanpa gambar diberi motif ombak
                  // supaya tinggi kartunya sama dengan yang bergambar.
                  <WaveArt />
                ) : (
                  <div aria-hidden="true" className="h-1.5 bg-bs-pink" />
                )}
                <div className="space-y-1 p-4">
                  <p className="w-fit rounded-full bg-bs-pink/15 px-2 py-0.5 text-xs font-semibold">
                    Info event
                  </p>
                  <h2 className="text-lg font-semibold">{event.title}</h2>
                  {date ? <p className="text-sm">{date}</p> : null}
                  <p className="pt-1 text-sm font-semibold text-primary">
                    Lihat detail <span aria-hidden="true">→</span>
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function WaveArt() {
  return (
    <div
      aria-hidden="true"
      className="relative aspect-[16/9] bg-linear-to-br from-bs-sky to-bs-blue"
    >
      <svg
        viewBox="0 0 320 180"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
      >
        <circle cx="262" cy="48" r="20" className="fill-bs-yellow" />
        <path
          d="M0 112 q40 -26 80 0 t80 0 t80 0 t80 0 V180 H0 Z"
          fill="white"
          fillOpacity="0.2"
        />
        <path
          d="M0 138 q40 -26 80 0 t80 0 t80 0 t80 0 V180 H0 Z"
          fill="white"
          fillOpacity="0.3"
        />
      </svg>
    </div>
  );
}
