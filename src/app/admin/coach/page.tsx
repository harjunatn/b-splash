import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm, FormSubmit } from "@/components/action-form";
import {
  InviteSection,
  type PendingInvite,
} from "@/components/admin/invite-section";
import {
  Field,
  GenderSelect,
  ManageDetails,
  ManageSection,
  TextInput,
  ToggleActiveForm,
} from "@/components/form-parts";
import {
  EmptyState,
  PageHeading,
  Panel,
  PanelsSkeleton,
} from "@/components/page-parts";
import { Badge } from "@/components/ui/badge";
import { createCoach, setCoachActive } from "@/lib/actions/admin";
import { requireRole } from "@/lib/auth";
import { genderLabel } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Coach" };

export default function AdminCoachesPage() {
  return (
    <>
      <PageHeading
        title="Coach"
        description="Tambah coach dan kirim undangan supaya mereka bisa login."
      />
      <Suspense fallback={<PanelsSkeleton count={3} />}>
        <CoachManager />
      </Suspense>
    </>
  );
}

async function CoachManager() {
  await requireRole("admin");

  const supabase = await createClient();
  const [coaches, invites] = await Promise.all([
    supabase
      .from("coaches")
      .select("id, name, gender, active, profile_id, slots(id, active)")
      .order("name"),
    supabase
      .from("invites")
      .select("id, token, coach_id, recipient_name, recipient_phone")
      .eq("role", "coach")
      .is("claimed_by", null)
      .gt("expires_at", new Date().toISOString()),
  ]);

  if (coaches.error) {
    return <EmptyState>Data coach tidak bisa dimuat. Coba muat ulang.</EmptyState>;
  }

  const inviteByCoach = new Map<string, PendingInvite>();
  for (const invite of invites.data ?? []) {
    if (invite.coach_id) inviteByCoach.set(invite.coach_id, invite);
  }

  return (
    <div className="space-y-6">
      <Panel>
        <h2 className="mb-3 text-lg font-semibold">Tambah coach</h2>
        <ActionForm
          action={createCoach}
          className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end"
        >
          <Field label="Nama">
            <TextInput name="name" required maxLength={80} autoComplete="off" />
          </Field>
          <Field label="Gender">
            <GenderSelect />
          </Field>
          <FormSubmit className="h-10" pendingLabel="Menyimpan…">
            Tambah
          </FormSubmit>
        </ActionForm>
      </Panel>

      <section aria-labelledby="coach-list" className="space-y-3">
        <h2 id="coach-list" className="text-lg font-semibold">
          Daftar coach ({coaches.data.length})
        </h2>
        {coaches.data.length === 0 ? (
          <EmptyState>Belum ada coach.</EmptyState>
        ) : (
          <ul className="grid gap-3">
            {coaches.data.map((coach) => {
              const invite = inviteByCoach.get(coach.id);
              const activeSlots = coach.slots.filter((s) => s.active).length;
              const account = coach.profile_id
                ? "Sudah punya akun"
                : invite
                  ? "Undangan belum diterima"
                  : "Belum punya akun";

              return (
                <li key={coach.id}>
                  <Panel className={coach.active ? undefined : "opacity-70"}>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading text-base font-semibold">
                        {coach.name}
                      </h3>
                      <Badge variant="outline">{genderLabel(coach.gender)}</Badge>
                      {coach.active ? null : (
                        <Badge variant="destructive">Nonaktif</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {activeSlots} slot mingguan · {account}
                    </p>

                    <ManageDetails>
                      <ManageSection title="Akun login">
                        {coach.profile_id ? (
                          <p className="text-sm text-muted-foreground">
                            Coach ini sudah bisa login.
                          </p>
                        ) : (
                          <InviteSection
                            invite={invite}
                            target={
                              <>
                                <input type="hidden" name="kind" value="coach" />
                                <input
                                  type="hidden"
                                  name="coachId"
                                  value={coach.id}
                                />
                              </>
                            }
                          />
                        )}
                      </ManageSection>

                      <ManageSection title="Status">
                        <ToggleActiveForm
                          action={setCoachActive}
                          id={coach.id}
                          active={coach.active}
                          note="Coach nonaktif tidak dibuatkan sesi baru. Sesi yang sudah ada tidak berubah."
                        />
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
