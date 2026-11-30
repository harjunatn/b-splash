import Image from "next/image";
import Link from "next/link";
import { EmptyState, Panel } from "@/components/page-parts";
import { buttonVariants } from "@/components/ui/button";
import { todayInJakarta } from "@/lib/dates";
import { eventDateLabel, eventImageUrl } from "@/lib/events";
import { isGuid } from "@/lib/qr";
import { createClient } from "@/lib/supabase/server";

/** Isi lengkap satu event. RLS hanya mengembalikan event yang sedang tampil. */
export async function EventDetail({
  id,
  backHref,
  backLabel,
}: {
  id: string;
  backHref: string;
  backLabel: string;
}) {
  const supabase = await createClient();
  const { data: event } = isGuid(id)
    ? await supabase
        .from("events")
        .select(
          "title, body, starts_on, ends_on, link_url, link_label, image_path, image_width, image_height",
        )
        .eq("id", id)
        .eq("published", true)
        .gte("show_until", todayInJakarta())
        .maybeSingle()
    : { data: null };

  const back = (
    <Link
      href={backHref}
      className="mb-3 inline-block text-sm font-semibold text-primary"
    >
      ← {backLabel}
    </Link>
  );

  if (!event) {
    return (
      <>
        {back}
        <EmptyState>Event tidak ditemukan atau sudah tidak tampil.</EmptyState>
      </>
    );
  }

  const date = eventDateLabel(event.starts_on, event.ends_on);

  return (
    <>
      {back}
      <article className="space-y-4">
        <div className="space-y-1">
          <p className="w-fit rounded-full bg-bs-pink/15 px-2 py-0.5 text-xs font-semibold">
            Info event
          </p>
          <h1 className="text-2xl font-semibold">{event.title}</h1>
          {date ? <p className="font-semibold">{date}</p> : null}
        </div>

        {event.image_path && event.image_width && event.image_height ? (
          <Image
            src={eventImageUrl(event.image_path)}
            alt={`Poster ${event.title}`}
            width={event.image_width}
            height={event.image_height}
            sizes="(max-width: 768px) 100vw, 736px"
            className="h-auto w-full rounded-2xl ring-1 ring-foreground/10"
          />
        ) : null}

        {event.body ? (
          <Panel>
            <p className="text-sm leading-relaxed whitespace-pre-line">
              {event.body}
            </p>
          </Panel>
        ) : null}

        {event.link_url ? (
          <a
            href={event.link_url}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({
              size: "lg",
              className: "h-11 w-full text-base",
            })}
          >
            {event.link_label ?? "Buka link"}
          </a>
        ) : null}
      </article>
    </>
  );
}
