import Link from "next/link";
import { ActionForm, FormSubmit } from "@/components/action-form";
import { QrScanner } from "@/components/attendance/qr-scanner";
import { Notice } from "@/components/auth/auth-card";
import { EmptyState, PageHeading, Panel } from "@/components/page-parts";
import { Badge } from "@/components/ui/badge";
import { checkInManual, undoCheckIn } from "@/lib/actions/attendance";
import { requireRole } from "@/lib/auth";
import { formatClock, formatDateLong, todayInJakarta } from "@/lib/dates";
import { formatTime } from "@/lib/format";
import { isGuid } from "@/lib/qr";
import { createClient } from "@/lib/supabase/server";

/**
 * Satu sesi beserta daftar hadirnya. Dipakai coach (hanya bisa mengabsen pada
 * hari sesi) dan admin (juga bisa mengoreksi sesi yang sudah lewat).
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
          "id, session_date, start_time, status, coaches(name), bookings(id, status, checked_in_at, check_in_method, students(name))",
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

  const roster = session.bookings
    .filter((b) => ["booked", "attended", "missed"].includes(b.status))
    .sort((a, b) => a.students.name.localeCompare(b.students.name, "id"));
  const present = roster.filter((b) => b.status === "attended").length;

  return (
    <>
      {back}
      <PageHeading
        title={`${formatDateLong(session.session_date)}, ${formatTime(session.start_time)}`}
        description={`${session.coaches.name} · ${present} dari ${roster.length} anak hadir`}
      />

      <div className="space-y-5">
        {cancelled ? (
          <Notice tone="error">Sesi ini dibatalkan.</Notice>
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
                  return (
                    <li
                      key={booking.id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold">{booking.students.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {attended
                            ? [
                                "Hadir",
                                booking.checked_in_at
                                  ? formatClock(booking.checked_in_at)
                                  : null,
                                booking.check_in_method === "manual"
                                  ? "manual"
                                  : "QR",
                              ]
                                .filter(Boolean)
                                .join(" · ")
                            : booking.status === "missed"
                              ? "Tidak hadir"
                              : "Belum hadir"}
                        </p>
                      </div>

                      {canMark ? (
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
      </div>
    </>
  );
}
