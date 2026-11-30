import Link from "next/link";
import { ActionForm, FormSubmit } from "@/components/action-form";
import { QrScanner } from "@/components/attendance/qr-scanner";
import { Notice } from "@/components/auth/auth-card";
import { Field, TextInput } from "@/components/form-parts";
import { EmptyState, PageHeading, Panel } from "@/components/page-parts";
import { Badge } from "@/components/ui/badge";
import { WaButton } from "@/components/wa-button";
import { checkInManual, undoCheckIn } from "@/lib/actions/attendance";
import { cancelSession } from "@/lib/actions/reschedule";
import { requireRole } from "@/lib/auth";
import { formatClock, formatDateLong, todayInJakarta } from "@/lib/dates";
import { formatSessionTime } from "@/lib/format";
import { isGuid } from "@/lib/qr";
import { createClient } from "@/lib/supabase/server";

const ROSTER_STATUSES = ["booked", "pending", "attended", "missed", "cancelled"];

/**
 * Satu sesi beserta daftar hadirnya. Dipakai coach (hanya bisa mengabsen pada
 * hari sesi) dan admin (juga bisa mengoreksi sesi yang sudah lewat dan
 * membatalkan sesi).
 */
export async function SessionRoster({
  sessionId,
  role,
  backHref,
}: {
  sessionId: string;
  role: "admin" | "coach";
  backHref: string;
}) {
  await requireRole(role);

  const back = (
    <Link
      href={backHref}
      className="mb-3 inline-block text-sm font-semibold text-primary"
    >
      ← Semua sesi
    </Link>
  );

  const supabase = await createClient();
  const { data: session } = isGuid(sessionId)
    ? await supabase
        .from("sessions")
        .select(
          "id, session_date, start_time, status, cancel_reason, coaches(name), bookings(id, status, kind, checked_in_at, check_in_method, students(name))",
        )
        .eq("id", sessionId)
        .maybeSingle()
    : { data: null };

  if (!session) {
    return (
      <>
        {back}
        <EmptyState>Sesi tidak ditemukan.</EmptyState>
      </>
    );
  }

  const today = todayInJakarta();
  const isToday = session.session_date === today;
  const isPast = session.session_date < today;
  const cancelled = session.status === "cancelled";
  const canMark = !cancelled && (isToday || (isPast && role === "admin"));
  const canCancel = role === "admin" && !cancelled && !isPast;

  const roster = session.bookings
    .filter((b) => ROSTER_STATUSES.includes(b.status))
    .sort((a, b) => a.students.name.localeCompare(b.students.name, "id"));
  const expected = roster.filter((b) => b.status !== "pending").length;
  const present = roster.filter((b) => b.status === "attended").length;
  const sessionLabel = `${formatDateLong(session.session_date)}, ${formatSessionTime(session.start_time)}`;

  return (
    <>
      {back}
      <PageHeading
        title={sessionLabel}
        description={
          cancelled
            ? `${session.coaches.name} · dibatalkan`
            : `${session.coaches.name} · ${present} dari ${expected} anak hadir`
        }
      />

      <div className="space-y-5">
        {cancelled ? (
          <div className="space-y-3">
            <Notice tone="error">
              Sesi ini dibatalkan
              {session.cancel_reason ? ` (${session.cancel_reason})` : ""}. Anak
              yang terjadwal mendapat hak ganti jadwal.
            </Notice>
            {role === "admin" ? (
              <WaButton
                variant="outline"
                className="h-10"
                text={`Sesi les renang B-Splash ${sessionLabel} dengan ${session.coaches.name} dibatalkan${session.cancel_reason ? `: ${session.cancel_reason}` : ""}. Silakan pilih jadwal pengganti di aplikasi, di menu Jadwal.`}
              >
                Kabari orang tua via WA
              </WaButton>
            ) : null}
          </div>
        ) : !canMark ? (
          <Notice>
            {isPast
              ? "Sesi ini sudah lewat. Koreksi absensi hanya bisa dilakukan admin."
              : "Absensi dibuka pada hari sesi."}
          </Notice>
        ) : null}

        {canMark && isToday ? <QrScanner sessionId={session.id} /> : null}

        <section aria-labelledby="roster-heading" className="space-y-3">
          <h2 id="roster-heading" className="text-lg font-semibold">
            Daftar anak
          </h2>
          {roster.length === 0 ? (
            <EmptyState>Belum ada anak di sesi ini.</EmptyState>
          ) : (
            <Panel className="p-0">
              <ul className="divide-y">
                {roster.map((booking) => {
                  const attended = booking.status === "attended";
                  const waiting = booking.status === "pending";
                  const detail = attended
                    ? [
                        "Hadir",
                        booking.checked_in_at
                          ? formatClock(booking.checked_in_at)
                          : null,
                        booking.check_in_method === "manual" ? "manual" : "QR",
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : waiting
                      ? "Pindahan, menunggu approval admin"
                      : booking.status === "cancelled"
                        ? "Mendapat hak ganti jadwal"
                        : booking.status === "missed"
                          ? "Tidak hadir"
                          : "Belum hadir";

                  return (
                    <li
                      key={booking.id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-semibold">
                          {booking.students.name}
                          {booking.kind === "makeup" && !waiting ? (
                            <Badge variant="secondary">Pengganti</Badge>
                          ) : null}
                        </p>
                        <p className="text-sm text-muted-foreground">{detail}</p>
                      </div>

                      {canMark && !waiting ? (
                        <ActionForm
                          action={attended ? undoCheckIn : checkInManual}
                          resetOnSuccess={false}
                          className="shrink-0 text-right"
                        >
                          <input
                            type="hidden"
                            name="bookingId"
                            value={booking.id}
                          />
                          <FormSubmit
                            variant={attended ? "ghost" : "outline"}
                            className="h-10"
                            pendingLabel="Menyimpan…"
                            aria-label={
                              attended
                                ? `Batalkan kehadiran ${booking.students.name}`
                                : `Tandai ${booking.students.name} hadir`
                            }
                          >
                            {attended ? "Batalkan" : "Tandai hadir"}
                          </FormSubmit>
                        </ActionForm>
                      ) : attended ? (
                        <Badge>Hadir</Badge>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
        </section>

        {canCancel ? (
          <details className="rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
            <summary className="w-fit cursor-pointer rounded text-sm font-semibold text-bs-red-ink select-none">
              Batalkan sesi ini
            </summary>
            <ActionForm
              action={cancelSession}
              resetOnSuccess={false}
              className="mt-3 space-y-3"
              confirmMessage={`Batalkan sesi ${sessionLabel}? Semua anak yang terjadwal mendapat hak ganti jadwal, dan ini tidak bisa diurungkan.`}
            >
              <input type="hidden" name="sessionId" value={session.id} />
              <Field label="Alasan pembatalan">
                <TextInput
                  name="reason"
                  required
                  maxLength={200}
                  autoComplete="off"
                  placeholder="Misalnya: coach sakit, hujan petir"
                />
              </Field>
              <p className="text-sm text-muted-foreground">
                Alasan ini terlihat oleh orang tua. Anak yang terjadwal bisa
                memilih sesi pengganti sampai 14 hari setelah tanggal ini.
              </p>
              <FormSubmit
                variant="destructive"
                className="h-10"
                pendingLabel="Membatalkan…"
              >
                Batalkan sesi
              </FormSubmit>
            </ActionForm>
          </details>
        ) : null}
      </div>
    </>
  );
}
