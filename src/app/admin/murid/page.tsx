import type { Metadata } from "next";
import Link from "next/link";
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
  Option,
  Select,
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
import { buttonVariants } from "@/components/ui/button";
import {
  createStudent,
  regenerateQrToken,
  setStudentActive,
  setStudentSlot,
} from "@/lib/actions/admin";
import { requireRole } from "@/lib/auth";
import { dayName, formatSessionTime, genderLabel } from "@/lib/format";
import { mondayFirst } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Murid" };

const PAGE_LIMIT = 100;

type Props = PageProps<"/admin/murid">;

export default function AdminStudentsPage({ searchParams }: Props) {
  return (
    <>
      <PageHeading
        title="Murid"
        description="Tambah murid, atur slot tetapnya, dan undang orang tuanya."
      />
      <Suspense fallback={<PanelsSkeleton count={3} />}>
        <StudentManager searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function StudentManager({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";

  await requireRole("admin");
  const supabase = await createClient();

  let studentsQuery = supabase
    .from("students")
    .select(
      "id, name, gender, active, packages(name), enrollments(slot_id), guardians(profile_id)",
    )
    .is("enrollments.end_date", null)
    .order("name")
    .limit(PAGE_LIMIT);
  if (search) {
    // % dan _ adalah wildcard di ILIKE, jadi di-escape supaya dicari apa adanya.
    studentsQuery = studentsQuery.ilike(
      "name",
      `%${search.replace(/[%_\\]/g, "\\$&")}%`,
    );
  }

  const [students, slots, invites] = await Promise.all([
    studentsQuery,
    supabase
      .from("slots")
      .select(
        "id, day_of_week, start_time, capacity, active, coaches(name, gender, active), enrollments(id)",
      )
      .is("enrollments.end_date", null),
    supabase
      .from("invites")
      .select(
        "id, token, recipient_name, recipient_phone, invite_students(student_id)",
      )
      .eq("role", "parent")
      .is("claimed_by", null)
      .gt("expires_at", new Date().toISOString()),
  ]);

  if (students.error || slots.error) {
    return <EmptyState>Data murid tidak bisa dimuat. Coba muat ulang.</EmptyState>;
  }

  const slotOptions = slots.data
    .map((slot) => ({
      id: slot.id,
      gender: slot.coaches.gender,
      usable: slot.active && slot.coaches.active,
      full: slot.enrollments.length >= slot.capacity,
      order: mondayFirst(slot.day_of_week),
      time: slot.start_time,
      coach: slot.coaches.name,
      summary: `${dayName(slot.day_of_week)} ${formatSessionTime(slot.start_time)} · ${slot.coaches.name}`,
      seats: `${slot.enrollments.length}/${slot.capacity}`,
    }))
    .sort(
      (a, b) =>
        a.order - b.order ||
        a.time.localeCompare(b.time) ||
        a.coach.localeCompare(b.coach, "id"),
    );
  const slotById = new Map(slotOptions.map((slot) => [slot.id, slot]));

  const inviteByStudent = new Map<string, PendingInvite>();
  for (const invite of invites.data ?? []) {
    for (const link of invite.invite_students) {
      inviteByStudent.set(link.student_id, invite);
    }
  }

  return (
    <div className="space-y-6">
      <Panel>
        <h2 className="mb-3 text-lg font-semibold">Tambah murid</h2>
        <ActionForm
          action={createStudent}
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

      <section aria-labelledby="student-list" className="space-y-3">
        <h2 id="student-list" className="text-lg font-semibold">
          Daftar murid ({students.data.length}
          {students.data.length === PAGE_LIMIT ? "+" : ""})
        </h2>

        <form role="search" className="flex gap-2">
          <TextInput
            name="q"
            type="search"
            defaultValue={search}
            placeholder="Cari nama murid"
            aria-label="Cari nama murid"
          />
          <button
            type="submit"
            className={buttonVariants({ variant: "outline", className: "h-10" })}
          >
            Cari
          </button>
          {search ? (
            <Link
              href="/admin/murid"
              className={buttonVariants({ variant: "ghost", className: "h-10" })}
            >
              Hapus
            </Link>
          ) : null}
        </form>

        {students.data.length === PAGE_LIMIT ? (
          <p className="text-sm text-muted-foreground">
            Hanya {PAGE_LIMIT} murid pertama yang tampil. Pakai pencarian untuk
            menemukan yang lain.
          </p>
        ) : null}

        {students.data.length === 0 ? (
          <EmptyState>
            {search ? `Tidak ada murid bernama "${search}".` : "Belum ada murid."}
          </EmptyState>
        ) : (
          <ul className="grid gap-3">
            {students.data.map((student) => {
              const currentSlotId = student.enrollments[0]?.slot_id ?? "";
              const currentSlot = slotById.get(currentSlotId);
              const guardianCount = student.guardians.length;
              const choices = slotOptions.filter(
                (slot) => slot.id === currentSlotId || slot.usable,
              );

              return (
                <li key={student.id}>
                  <Panel className={student.active ? undefined : "opacity-70"}>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading text-base font-semibold">
                        {student.name}
                      </h3>
                      <Badge variant="outline">
                        {genderLabel(student.gender)}
                      </Badge>
                      {student.packages ? (
                        <Badge variant="secondary">{student.packages.name}</Badge>
                      ) : null}
                      {student.active ? null : (
                        <Badge variant="destructive">Nonaktif</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm">
                      {currentSlot ? (
                        currentSlot.summary
                      ) : (
                        <span className="font-semibold text-bs-red-ink">
                          Belum punya slot tetap
                        </span>
                      )}
                      <span className="text-muted-foreground">
                        {" "}
                        ·{" "}
                        {guardianCount > 0
                          ? `${guardianCount} wali terhubung`
                          : "Belum ada wali"}
                      </span>
                    </p>

                    <ManageDetails>
                      <ManageSection title="Slot tetap">
                        <ActionForm
                          action={setStudentSlot}
                          resetOnSuccess={false}
                          className="space-y-2"
                        >
                          <input
                            type="hidden"
                            name="studentId"
                            value={student.id}
                          />
                          <div className="flex gap-2">
                            <Select
                              name="slotId"
                              defaultValue={currentSlotId}
                              aria-label={`Slot tetap ${student.name}`}
                            >
                              <Option value="">Tanpa slot tetap</Option>
                              {choices.map((slot) => (
                                <Option
                                  key={slot.id}
                                  value={slot.id}
                                  disabled={slot.full && slot.id !== currentSlotId}
                                >
                                  {slot.summary},{" "}
                                  {genderLabel(slot.gender).toLowerCase()} (
                                  {slot.seats}
                                  {slot.full ? ", penuh" : ""})
                                </Option>
                              ))}
                            </Select>
                            <FormSubmit
                              variant="outline"
                              className="h-10"
                              pendingLabel="Menyimpan…"
                            >
                              Simpan
                            </FormSubmit>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Slot menentukan coach-nya. Perubahan berlaku mulai
                            hari ini, atau mulai tanggal mulai les kalau murid
                            belum mulai.
                          </p>
                        </ActionForm>
                      </ManageSection>

                      <ManageSection title="Undangan orang tua">
                        <InviteSection
                          invite={inviteByStudent.get(student.id)}
                          target={
                            <>
                              <input type="hidden" name="kind" value="parent" />
                              <input
                                type="hidden"
                                name="studentId"
                                value={student.id}
                              />
                            </>
                          }
                          extraFields={
                            <Field label="Nama orang tua" hint="opsional">
                              <TextInput
                                name="recipientName"
                                maxLength={80}
                                autoComplete="off"
                              />
                            </Field>
                          }
                        />
                      </ManageSection>

                      <ManageSection title="Kartu QR">
                        <ActionForm
                          action={regenerateQrToken}
                          resetOnSuccess={false}
                          confirmMessage={`Buat QR baru untuk ${student.name}? QR lama tidak bisa dipakai lagi.`}
                        >
                          <input type="hidden" name="id" value={student.id} />
                          <FormSubmit
                            variant="outline"
                            size="sm"
                            pendingLabel="Membuat…"
                          >
                            Buat QR baru
                          </FormSubmit>
                          <p className="mt-1.5 text-xs text-muted-foreground">
                            Pakai kalau kartu hilang. Orang tua melihat QR baru di
                            aplikasinya.
                          </p>
                        </ActionForm>
                      </ManageSection>

                      <ManageSection title="Status">
                        <ToggleActiveForm
                          action={setStudentActive}
                          id={student.id}
                          active={student.active}
                          note="Murid nonaktif dikeluarkan dari sesi mendatang."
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
