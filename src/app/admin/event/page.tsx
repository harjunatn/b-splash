import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { ActionForm, FormSubmit } from "@/components/action-form";
import { EventForm } from "@/components/admin/event-form";
import {
  Field,
  ManageDetails,
  ManageSection,
  TextArea,
  TextInput,
} from "@/components/form-parts";
import {
  EmptyState,
  PageHeading,
  Panel,
  PanelsSkeleton,
} from "@/components/page-parts";
import { Badge } from "@/components/ui/badge";
import { deleteEvent, setEventPublished } from "@/lib/actions/events";
import { requireRole } from "@/lib/auth";
import { formatDateLong, todayInJakarta } from "@/lib/dates";
import {
  eventDateLabel,
  eventImageUrl,
  eventVisibility,
  type EventVisibility,
} from "@/lib/events";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Event" };

export default function AdminEventsPage() {
  return (
    <>
      <PageHeading
        title="Event"
        description="Info seperti lomba renang. Tampil sebagai banner di halaman awal orang tua dan coach."
      />
      <Suspense fallback={<PanelsSkeleton count={3} />}>
        <EventManager />
      </Suspense>
    </>
  );
}

type EventValues = {
  id: string;
  title: string;
  body: string;
  starts_on: string | null;
  ends_on: string | null;
  show_until: string;
  link_url: string | null;
  link_label: string | null;
  image_path: string | null;
};

const VISIBILITY: Record<
  EventVisibility,
  { label: string; variant: "default" | "secondary" | "outline" }
> = {
  visible: { label: "Tampil", variant: "default" },
  hidden: { label: "Disembunyikan", variant: "secondary" },
  expired: { label: "Sudah lewat", variant: "outline" },
};

/** Isian event, dipakai form tambah dan form ubah. */
function EventFields({ event }: { event?: EventValues }) {
  return (
    <>
      {event ? <input type="hidden" name="id" value={event.id} /> : null}
      <Field label="Judul">
        <TextInput
          name="title"
          required
          minLength={2}
          maxLength={80}
          autoComplete="off"
          defaultValue={event?.title}
          placeholder="Lomba renang antar murid"
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Tanggal event" hint="opsional">
          <TextInput
            name="startsOn"
            type="date"
            defaultValue={event?.starts_on ?? ""}
          />
        </Field>
        <Field label="Sampai tanggal" hint="opsional">
          <TextInput
            name="endsOn"
            type="date"
            defaultValue={event?.ends_on ?? ""}
          />
        </Field>
        <Field label="Banner tampil sampai" hint="opsional">
          <TextInput
            name="showUntil"
            type="date"
            defaultValue={event?.show_until ?? ""}
          />
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">
        Kalau &quot;tampil sampai&quot; dikosongkan, banner hilang sendiri
        setelah tanggal event. Event tanpa tanggal tampil 30 hari.
      </p>
      <Field label="Deskripsi" hint="opsional">
        <TextArea
          name="body"
          maxLength={2000}
          rows={4}
          defaultValue={event?.body}
          placeholder="Kategori, biaya, cara mendaftar, dan info lain."
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <Field label="Link" hint="opsional">
          <TextInput
            name="linkUrl"
            type="url"
            inputMode="url"
            maxLength={500}
            autoComplete="off"
            defaultValue={event?.link_url ?? ""}
            placeholder="https://"
          />
        </Field>
        <Field label="Teks tombol link" hint="opsional">
          <TextInput
            name="linkLabel"
            maxLength={30}
            autoComplete="off"
            defaultValue={event?.link_label ?? ""}
            placeholder="Daftar lomba"
          />
        </Field>
      </div>
      <Field
        label={event?.image_path ? "Ganti gambar" : "Gambar"}
        hint="opsional"
      >
        <TextInput
          name="image"
          type="file"
          accept="image/*"
          className="h-auto py-1.5"
        />
      </Field>
      <p className="text-xs text-muted-foreground">
        Di banner, gambar dipotong mendatar (16:9). Gambar utuhnya tampil di
        halaman detail event.
      </p>
      {event?.image_path ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="removeImage" className="size-4" />
          Hapus gambar yang sekarang
        </label>
      ) : null}
    </>
  );
}

async function EventManager() {
  await requireRole("admin");

  const supabase = await createClient();
  const { data: events, error } = await supabase
    .from("events")
    .select(
      "id, title, body, starts_on, ends_on, show_until, link_url, link_label, image_path, published",
    )
    .order("show_until", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return <EmptyState>Event tidak bisa dimuat. Coba muat ulang.</EmptyState>;
  }

  const today = todayInJakarta();

  return (
    <div className="space-y-6">
      <Panel>
        <h2 className="mb-3 text-lg font-semibold">Tambah event</h2>
        <EventForm className="space-y-3">
          <EventFields />
          <FormSubmit className="h-10" pendingLabel="Menyimpan…">
            Tambah event
          </FormSubmit>
        </EventForm>
      </Panel>

      <section aria-labelledby="event-list" className="space-y-3">
        <h2 id="event-list" className="text-lg font-semibold">
          Daftar event ({events.length})
        </h2>
        {events.length === 0 ? (
          <EmptyState>Belum ada event.</EmptyState>
        ) : (
          <ul className="grid gap-3">
            {events.map((event) => {
              const visibility = eventVisibility(event, today);
              const date = eventDateLabel(event.starts_on, event.ends_on);

              return (
                <li key={event.id}>
                  <Panel className={visibility === "visible" ? undefined : "opacity-80"}>
                    <div className="flex items-start gap-3">
                      {event.image_path ? (
                        <Image
                          src={eventImageUrl(event.image_path)}
                          alt=""
                          width={96}
                          height={54}
                          className="h-[54px] w-24 shrink-0 rounded-lg object-cover ring-1 ring-foreground/10"
                        />
                      ) : null}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-heading text-base font-semibold">
                            {event.title}
                          </h3>
                          <Badge variant={VISIBILITY[visibility].variant}>
                            {VISIBILITY[visibility].label}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {date ?? "Tanpa tanggal"} · banner sampai{" "}
                          {formatDateLong(event.show_until)}
                        </p>
                        {event.body ? (
                          <p className="line-clamp-2 text-sm">{event.body}</p>
                        ) : null}
                      </div>
                    </div>

                    <ManageDetails>
                      <ManageSection title="Ubah isi">
                        <EventForm className="space-y-3" resetOnSuccess={false}>
                          <EventFields event={event} />
                          <FormSubmit
                            variant="outline"
                            className="h-10"
                            pendingLabel="Menyimpan…"
                          >
                            Simpan perubahan
                          </FormSubmit>
                        </EventForm>
                      </ManageSection>

                      <ManageSection title="Banner">
                        <ActionForm
                          action={setEventPublished}
                          resetOnSuccess={false}
                        >
                          <input type="hidden" name="id" value={event.id} />
                          <input
                            type="hidden"
                            name="published"
                            value={String(!event.published)}
                          />
                          <FormSubmit
                            variant="outline"
                            size="sm"
                            pendingLabel="Menyimpan…"
                          >
                            {event.published
                              ? "Sembunyikan banner"
                              : "Tampilkan lagi"}
                          </FormSubmit>
                        </ActionForm>
                      </ManageSection>

                      <ManageSection title="Hapus">
                        <ActionForm
                          action={deleteEvent}
                          resetOnSuccess={false}
                          confirmMessage={`Hapus event "${event.title}"? Ini tidak bisa dibatalkan.`}
                        >
                          <input type="hidden" name="id" value={event.id} />
                          <FormSubmit
                            variant="destructive"
                            size="sm"
                            pendingLabel="Menghapus…"
                          >
                            Hapus event
                          </FormSubmit>
                        </ActionForm>
                      </ManageSection>
                    </ManageDetails>
                  </Panel>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
