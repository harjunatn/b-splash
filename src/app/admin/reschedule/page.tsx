import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm, FormSubmit } from "@/components/action-form";
import { TextInput } from "@/components/form-parts";
import {
  EmptyState,
  PageHeading,
  Panel,
  PanelsSkeleton,
} from "@/components/page-parts";
import { Badge } from "@/components/ui/badge";
import { WaButton } from "@/components/wa-button";
import { decideReschedule } from "@/lib/actions/reschedule";
import { requireRole } from "@/lib/auth";
import { formatDateLong } from "@/lib/dates";
import { formatSessionTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Reschedule" };

const REQUEST_COLUMNS =
  "id, status, note, from_booking:bookings!reschedule_requests_from_booking_id_fkey(status, students(name), sessions(session_date, start_time, coaches(name))), to_session:sessions!reschedule_requests_to_session_id_fkey(session_date, start_time, coaches(name))";

export default function AdminReschedulePage() {
  return (
    <>
      <PageHeading
        title="Reschedule"
        description="Pengajuan pindah jadwal dari orang tua. Kursi di sesi tujuan sudah ditahan sampai kamu memutuskan."
      />
      <Suspense fallback={<PanelsSkeleton count={3} />}>
        <RequestList />
      </Suspense>
    </>
  );
}

function sessionLabel(session: {
  session_date: string;
  start_time: string;
  coaches: { name: string };
}) {
  return `${formatDateLong(session.session_date)}, ${formatSessionTime(session.start_time)} (${session.coaches.name})`;
}

async function RequestList() {
  await requireRole("admin");

  const supabase = await createClient();
  const [pending, decided] = await Promise.all([
    supabase
      .from("reschedule_requests")
      .select(REQUEST_COLUMNS)
      .eq("status", "pending")
      .order("created_at"),
    supabase
      .from("reschedule_requests")
      .select(REQUEST_COLUMNS)
      .in("status", ["approved", "rejected"])
      .order("decided_at", { ascending: false })
      .limit(10),
  ]);

  if (pending.error || decided.error) {
    return <EmptyState>Pengajuan tidak bisa dimuat. Coba muat ulang.</EmptyState>;
  }

  return (
    <div className="space-y-8">
      <section aria-labelledby="pending-heading" className="space-y-3">
        <h2 id="pending-heading" className="text-lg font-semibold">
          Menunggu keputusan ({pending.data.length})
        </h2>
        {pending.data.length === 0 ? (
          <EmptyState>Tidak ada pengajuan yang menunggu.</EmptyState>
        ) : (
          <ul className="grid gap-3">
            {pending.data.map((request) => {
              const student = request.from_booking.students.name;
              return (
                <li key={request.id}>
                  <Panel className="space-y-3">
                    <h3 className="font-heading text-base font-semibold">
                      {student}
                    </h3>
                    <dl className="space-y-2 text-sm">
                      <div>
                        <dt className="text-muted-foreground">
                          Dari
                          {request.from_booking.status === "cancelled"
                            ? " (sesi dibatalkan B-Splash)"
                            : ""}
                        </dt>
                        <dd className="font-semibold">
                          {sessionLabel(request.from_booking.sessions)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Ke</dt>
                        <dd className="font-semibold">
                          {sessionLabel(request.to_session)}
                        </dd>
                      </div>
                    </dl>

                    <div className="flex flex-wrap items-start gap-3 border-t pt-3">
                      <ActionForm action={decideReschedule} resetOnSuccess={false}>
                        <input type="hidden" name="requestId" value={request.id} />
                        <input type="hidden" name="decision" value="approve" />
                        <FormSubmit
                          className="h-10"
                          pendingLabel="Menyimpan…"
                          aria-label={`Setujui pengajuan ${student}`}
                        >
                          Setujui
                        </FormSubmit>
                      </ActionForm>

                      <ActionForm
                        action={decideReschedule}
                        resetOnSuccess={false}
                        className="min-w-0 flex-1"
                      >
                        <input type="hidden" name="requestId" value={request.id} />
                        <input type="hidden" name="decision" value="reject" />
                        <div className="flex gap-2">
                          <TextInput
                            name="note"
                            maxLength={200}
                            autoComplete="off"
                            placeholder="Alasan menolak (opsional)"
                            aria-label={`Alasan menolak pengajuan ${student}`}
                          />
                          <FormSubmit
                            variant="destructive"
                            className="h-10"
                            pendingLabel="Menyimpan…"
                            aria-label={`Tolak pengajuan ${student}`}
                          >
                            Tolak
                          </FormSubmit>
                        </div>
                      </ActionForm>
                    </div>
                  </Panel>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="decided-heading" className="space-y-3">
        <h2 id="decided-heading" className="text-lg font-semibold">
          Baru diputuskan
        </h2>
        {decided.data.length === 0 ? (
          <EmptyState>Belum ada pengajuan yang diputuskan.</EmptyState>
        ) : (
          <ul className="grid gap-3">
            {decided.data.map((request) => {
              const student = request.from_booking.students.name;
              const fromLabel = sessionLabel(request.from_booking.sessions);
              const toLabel = sessionLabel(request.to_session);
              const approved = request.status === "approved";
              const message = approved
                ? `Pengajuan pindah jadwal ${student} disetujui. Jadwal barunya ${toLabel}.`
                : `Pengajuan pindah jadwal ${student} ke ${toLabel} belum bisa disetujui${request.note ? ` (${request.note})` : ""}. Jadwal asalnya tetap berlaku: ${fromLabel}.`;

              return (
                <li key={request.id}>
                  <Panel className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading text-base font-semibold">
                        {student}
                      </h3>
                      <Badge variant={approved ? "default" : "destructive"}>
                        {approved ? "Disetujui" : "Ditolak"}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {fromLabel} → {toLabel}
                      {request.note ? ` · Catatan: ${request.note}` : ""}
                    </p>
                    <WaButton variant="outline" size="sm" text={message}>
                      Kabari orang tua via WA
                    </WaButton>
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
