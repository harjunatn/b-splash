import { ActionForm, FormSubmit } from "@/components/action-form";
import { buttonVariants } from "@/components/ui/button";
import { WaButton } from "@/components/wa-button";
import { withdrawRegistration } from "@/lib/actions/registration";
import { adminWhatsApp } from "@/lib/env";
import {
  registrationStatusLabel,
  sessionChoiceLabel,
  type RegistrationStatus,
} from "@/lib/registrations";
import { createClient } from "@/lib/supabase/server";

const STATUS_STYLES: Record<RegistrationStatus, string> = {
  pending: "bg-bs-yellow text-bs-ink",
  approved: "bg-bs-green/15 text-bs-green-ink",
  rejected: "bg-bs-red/10 text-bs-red-ink",
  withdrawn: "bg-muted text-muted-foreground",
};

/**
 * Pendaftaran murid baru milik akun yang sedang login beserta statusnya.
 * Tidak merender apa pun kalau akun ini belum pernah mendaftar.
 */
export async function OwnRegistrations({ userId }: { userId: string }) {
  const supabase = await createClient();
  const [{ data: registrations }, { data: settings }] = await Promise.all([
    supabase
      .from("registrations")
      .select(
        "id, child_name, status, decision_note, linked_existing, preferred_day_of_week, preferred_start_time, schedule_request, packages(name), students(name)",
      )
      .eq("profile_id", userId)
      .neq("status", "withdrawn")
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("registration_settings")
      .select("whatsapp_group_url")
      .maybeSingle(),
  ]);

  if (!registrations || registrations.length === 0) return null;
  const groupUrl = settings?.whatsapp_group_url;

  return (
    <section aria-labelledby="own-registrations" className="space-y-2">
      <h2 id="own-registrations" className="text-base font-semibold">
        Pendaftaran kamu
      </h2>
      <ul className="space-y-2">
        {registrations.map((registration) => {
          const schedule =
            registration.preferred_day_of_week !== null &&
            registration.preferred_start_time
              ? `Pilihan jadwal: ${sessionChoiceLabel(registration.preferred_day_of_week, registration.preferred_start_time)}. Coach ditentukan admin.`
              : registration.schedule_request
                ? `Jadwal yang diinginkan: ${registration.schedule_request}.`
                : "Jadwal akan dibantu admin.";
          const packageName = registration.packages?.name;
          const detail = {
            pending: `${packageName ? `${packageName}. ` : ""}${schedule} Menunggu konfirmasi admin.`,
            approved: registration.linked_existing
              ? `Akun ini sudah dihubungkan ke data ${registration.students?.name ?? "anak"} di B-Splash.`
              : "Sudah terdaftar sebagai murid B-Splash.",
            rejected: registration.decision_note
              ? `Belum bisa diterima: ${registration.decision_note}`
              : "Belum bisa diterima. Hubungi admin B-Splash untuk info lebih lanjut.",
            withdrawn: "Pendaftaran ini dibatalkan.",
          }[registration.status];

          return (
            <li
              key={registration.id}
              className="space-y-2 rounded-xl bg-secondary p-3 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{registration.child_name}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLES[registration.status]}`}
                >
                  {registrationStatusLabel(registration.status)}
                </span>
              </div>
              <p className="text-muted-foreground">{detail}</p>
              {groupUrl &&
              (registration.status === "pending" ||
                registration.status === "approved") ? (
                <a
                  href={groupUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({
                    size: "sm",
                    variant: "outline",
                    className: "bg-card",
                  })}
                >
                  Gabung grup WhatsApp B-Splash
                </a>
              ) : null}
              {registration.status === "pending" ? (
                <div className="flex flex-wrap gap-2">
                  <WaButton
                    size="sm"
                    phone={adminWhatsApp}
                    text={`Halo Admin B-Splash, saya mendaftarkan ${registration.child_name} sebagai murid baru lewat aplikasi dan sudah mengunggah bukti transfernya. Mohon dicek.`}
                  >
                    Kabari admin via WA
                  </WaButton>
                  <ActionForm
                    action={withdrawRegistration}
                    resetOnSuccess={false}
                    confirmMessage={`Batalkan pendaftaran ${registration.child_name}?`}
                  >
                    <input
                      type="hidden"
                      name="registrationId"
                      value={registration.id}
                    />
                    <FormSubmit
                      variant="outline"
                      size="sm"
                      className="bg-card"
                      pendingLabel="Membatalkan…"
                    >
                      Batalkan
                    </FormSubmit>
                  </ActionForm>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
