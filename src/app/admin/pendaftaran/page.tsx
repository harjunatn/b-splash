import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm, FormSubmit } from "@/components/action-form";
import { RegistrationLink } from "@/components/admin/registration-link";
import { Notice } from "@/components/auth/auth-card";
import {
  Field,
  OptGroup,
  Option,
  Select,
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
import { WaButton } from "@/components/wa-button";
import {
  approveRegistration,
  linkRegistration,
  rejectRegistration,
  savePackage,
  saveRegistrationSettings,
} from "@/lib/actions/registration";
import { requireRole } from "@/lib/auth";
import {
  formatDateLong,
  formatDay,
  monthRange,
  todayInJakarta,
} from "@/lib/dates";
import { dayName, formatSessionTime, genderLabel } from "@/lib/format";
import {
  displayPhone,
  formatRupiah,
  isSimilarName,
  REGISTRATION_FILES_BUCKET,
  sessionChoiceLabel,
} from "@/lib/registrations";
import { mondayFirst } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pendaftaran" };

// Paling banyak sekian murid mirip yang ditampilkan per pendaftaran.
const MAX_MATCHES = 4;
// Tautan ke foto dan bukti transfer berlaku selama ini sejak halaman dibuka.
const FILE_LINK_SECONDS = 60 * 60;

const REGISTRATION_COLUMNS =
  "id, profile_id, status, parent_name, parent_phone, parent_address, child_name, child_gender, birth_date, age_group, occupation, jersey_size, preferred_day_of_week, preferred_start_time, schedule_request, goal, water_experience, special_needs, note, payment_proof_path, photo_path, decision_note, linked_existing, created_at, packages(name, price), students(name)";

export default function AdminRegistrationsPage() {
  return (
    <>
      <PageHeading
        title="Pendaftaran"
        description="Pendaftaran murid baru dari orang tua. Data murid baru dibuat setelah kamu menyetujui."
      />
      <Suspense fallback={<PanelsSkeleton count={3} />}>
        <RegistrationManager />
      </Suspense>
    </>
  );
}

type FileLinks = { photo?: string; proof?: string };

type RegistrationRow = {
  parent_name: string;
  parent_phone: string;
  parent_address: string | null;
  birth_date: string | null;
  age_group: string | null;
  occupation: string | null;
  jersey_size: string | null;
  goal: string | null;
  water_experience: string | null;
  special_needs: string | null;
  note: string | null;
  created_at: string;
  packages: { name: string; price: number } | null;
};

/** Isian satu pendaftaran. Baris yang kosong tidak ditampilkan. */
function RegistrationDetails({
  registration,
  schedule,
  scheduleWarning,
  registrationFee,
  files,
}: {
  registration: RegistrationRow;
  schedule: string;
  scheduleWarning?: string;
  registrationFee: number;
  files: FileLinks;
}) {
  const selectedPackage = registration.packages;
  const born = [
    registration.birth_date ? formatDateLong(registration.birth_date) : null,
    registration.age_group,
  ]
    .filter(Boolean)
    .join(" · ");
  const rows: Array<[string, string | null]> = [
    [
      "Orang tua atau wali",
      `${registration.parent_name} · ${displayPhone(registration.parent_phone)}`,
    ],
    ["Alamat", registration.parent_address],
    ["Tanggal lahir dan kelompok umur", born || null],
    ["Kelas, kuliah, atau pekerjaan", registration.occupation],
    ["Ukuran jersey", registration.jersey_size],
    ["Tujuan mengikuti les", registration.goal],
    ["Pengalaman bermain air", registration.water_experience],
    ["Kekhususan keadaan", registration.special_needs],
    ["Informasi tambahan", registration.note],
  ];

  return (
    <dl className="space-y-2 text-sm">
      <div>
        <dt className="text-muted-foreground">Paket</dt>
        <dd className="font-semibold">
          {selectedPackage
            ? `${selectedPackage.name}, ${formatRupiah(selectedPackage.price)} per bulan`
            : "Tidak tercatat"}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Pilihan jadwal</dt>
        <dd className="font-semibold">
          {schedule}
          {scheduleWarning ? (
            <span className="text-bs-red-ink"> · {scheduleWarning}</span>
          ) : null}
        </dd>
      </div>
      {rows.map(([label, value]) =>
        value ? (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="whitespace-pre-line">{value}</dd>
          </div>
        ) : null,
      )}
      <div>
        <dt className="text-muted-foreground">
          Berkas
          {selectedPackage
            ? ` (seharusnya ditransfer ${formatRupiah(registrationFee + selectedPackage.price)})`
            : ""}
        </dt>
        <dd className="flex flex-wrap gap-x-4 gap-y-1 font-semibold">
          {files.proof ? (
            <a
              href={files.proof}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary"
            >
              Lihat bukti transfer
            </a>
          ) : (
            <span className="text-bs-red-ink">Bukti transfer tidak ada</span>
          )}
          {files.photo ? (
            <a
              href={files.photo}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary"
            >
              Lihat foto peserta
            </a>
          ) : (
            <span className="text-bs-red-ink">Foto peserta tidak ada</span>
          )}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Didaftarkan</dt>
        <dd>{formatDay(registration.created_at)}</dd>
      </div>
    </dl>
  );
}

async function RegistrationManager() {
  await requireRole("admin");

  const supabase = await createClient();
  const [pending, decided, slots, students, invites, packages, settings] =
    await Promise.all([
      supabase
        .from("registrations")
        .select(REGISTRATION_COLUMNS)
        .eq("status", "pending")
        .order("created_at"),
      supabase
        .from("registrations")
        .select(REGISTRATION_COLUMNS)
        .in("status", ["approved", "rejected"])
        .order("decided_at", { ascending: false })
        .limit(20),
      supabase
        .from("slots")
        .select(
          "id, day_of_week, start_time, capacity, active, coaches(name, gender, active), enrollments(id)",
        )
        .is("enrollments.end_date", null),
      supabase
        .from("students")
        .select(
          "id, name, gender, active, guardians(profile_id, profiles(phone))",
        )
        .order("name"),
      supabase
        .from("invites")
        .select("recipient_phone, invite_students(student_id)")
        .eq("role", "parent")
        .not("recipient_phone", "is", null),
      supabase
        .from("packages")
        .select("id, name, price, description, active")
        .order("sort_order"),
      supabase
        .from("registration_settings")
        .select(
          "registration_fee, bank_account, notes, whatsapp_group_url, jersey_chart_url",
        )
        .maybeSingle(),
    ]);

  if (
    pending.error ||
    decided.error ||
    slots.error ||
    students.error ||
    packages.error ||
    !settings.data
  ) {
    return (
      <EmptyState>Pendaftaran tidak bisa dimuat. Coba muat ulang.</EmptyState>
    );
  }
  const registrationFee = settings.data.registration_fee;

  // Foto dan bukti transfer ada di bucket privat, jadi dibuka lewat tautan
  // sementara yang hanya bisa dibuat admin.
  const filePaths = [...pending.data, ...decided.data]
    .flatMap((row) => [row.payment_proof_path, row.photo_path])
    .filter((path) => path !== null);
  const signed =
    filePaths.length > 0
      ? await supabase.storage
          .from(REGISTRATION_FILES_BUCKET)
          .createSignedUrls(filePaths, FILE_LINK_SECONDS)
      : { data: [] };
  const linkByPath = new Map<string, string>();
  for (const item of signed.data ?? []) {
    if (item.path && item.signedUrl) linkByPath.set(item.path, item.signedUrl);
  }
  const filesOf = (row: {
    payment_proof_path: string | null;
    photo_path: string | null;
  }): FileLinks => ({
    proof: row.payment_proof_path
      ? linkByPath.get(row.payment_proof_path)
      : undefined,
    photo: row.photo_path ? linkByPath.get(row.photo_path) : undefined,
  });

  const slotOptions = slots.data
    .filter((slot) => slot.active && slot.coaches.active)
    .map((slot) => ({
      id: slot.id,
      day: slot.day_of_week,
      full: slot.enrollments.length >= slot.capacity,
      seatsLeft: slot.capacity - slot.enrollments.length,
      order: mondayFirst(slot.day_of_week),
      time: slot.start_time,
      coach: slot.coaches.name,
      label: `${dayName(slot.day_of_week)} ${formatSessionTime(slot.start_time)} · ${slot.coaches.name}, ${genderLabel(slot.coaches.gender).toLowerCase()} (${slot.enrollments.length}/${slot.capacity})`,
    }))
    .sort(
      (a, b) =>
        a.order - b.order ||
        a.time.localeCompare(b.time) ||
        a.coach.localeCompare(b.coach, "id"),
    );

  // Pendaftar memilih hari dan jam. Coach-nya ditentukan admin: slot di hari
  // dan jam itu ditawarkan lebih dulu, dan yang kursinya paling longgar
  // menjadi pilihan bawaan.
  const scheduleOf = (row: {
    preferred_day_of_week: number | null;
    preferred_start_time: string | null;
    schedule_request: string | null;
  }) => {
    const day = row.preferred_day_of_week;
    const time = row.preferred_start_time;
    if (day === null || !time) {
      return {
        text: row.schedule_request ?? "Belum memilih, minta dibantu admin",
        matching: [],
        others: slotOptions,
        suggested: undefined,
        warning: undefined,
      };
    }

    const matching = slotOptions.filter(
      (slot) => slot.day === day && slot.time === time,
    );
    const suggested = matching
      .filter((slot) => !slot.full)
      .sort((a, b) => b.seatsLeft - a.seatsLeft)[0];
    return {
      text: sessionChoiceLabel(day, time),
      matching,
      others: slotOptions.filter((slot) => !matching.includes(slot)),
      suggested,
      warning:
        matching.length === 0
          ? "tidak ada slot aktif di jam ini"
          : suggested
            ? undefined
            : "semua coach di jam ini penuh",
    };
  };

  // Nomor WA yang pernah dikaitkan dengan seorang murid: dari profil walinya
  // dan dari undangan orang tua yang dibuat admin.
  const phonesByStudent = new Map<string, Set<string>>();
  const addPhone = (studentId: string, phone: string | null | undefined) => {
    if (!phone) return;
    const phones = phonesByStudent.get(studentId) ?? new Set<string>();
    phones.add(phone);
    phonesByStudent.set(studentId, phones);
  };
  for (const student of students.data) {
    for (const guardian of student.guardians) {
      addPhone(student.id, guardian.profiles?.phone);
    }
  }
  for (const invite of invites.data ?? []) {
    for (const link of invite.invite_students) {
      addPhone(link.student_id, invite.recipient_phone);
    }
  }

  const matchesFor = (registration: (typeof pending.data)[number]) =>
    students.data
      .map((student) => {
        const reasons = [
          isSimilarName(registration.child_name, student.name)
            ? "nama mirip"
            : null,
          phonesByStudent.get(student.id)?.has(registration.parent_phone)
            ? "nomor WA sama"
            : null,
          student.guardians.some(
            (guardian) => guardian.profile_id === registration.profile_id,
          )
            ? "sudah terhubung ke akun pendaftar"
            : null,
        ].filter((reason) => reason !== null);
        return { student, reasons };
      })
      // Anak lain dari akun yang sama bukan tanda pendaftaran ganda.
      .filter(
        ({ reasons }) =>
          reasons.includes("nama mirip") || reasons.includes("nomor WA sama"),
      )
      .slice(0, MAX_MATCHES);

  const today = todayInJakarta();
  const nextMonth = monthRange(monthRange(today.slice(0, 7)).next);

  return (
    <div className="space-y-8">
      <Panel className="space-y-3">
        <h2 className="text-lg font-semibold">Link pendaftaran</h2>
        <p className="text-sm text-muted-foreground">
          Bagikan link ini ke calon orang tua murid, sebagai pengganti Google
          Form. Murid yang sudah les tetap diundang dari menu Murid.
        </p>
        <RegistrationLink />
        {settings.data.bank_account ? null : (
          <Notice tone="error">
            Rekening tujuan transfer belum diisi, jadi pendaftar belum tahu
            harus transfer ke mana. Isi di bagian di bawah ini.
          </Notice>
        )}

        <details className="border-t pt-3">
          <summary className="w-fit cursor-pointer rounded text-sm font-semibold text-primary select-none">
            Biaya, paket, dan rekening
          </summary>
          <div className="mt-3 space-y-6">
            <ActionForm
              action={saveRegistrationSettings}
              resetOnSuccess={false}
              className="space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
                <Field label="Biaya pendaftaran awal" hint="rupiah">
                  <TextInput
                    name="registrationFee"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1000}
                    required
                    defaultValue={registrationFee}
                  />
                </Field>
                <Field label="Rekening tujuan transfer">
                  <TextInput
                    name="bankAccount"
                    maxLength={200}
                    autoComplete="off"
                    defaultValue={settings.data.bank_account}
                    placeholder="Nama bank, nomor rekening, a.n. pemilik"
                  />
                </Field>
              </div>
              <Field label="Catatan di form" hint="satu baris satu catatan">
                <TextArea
                  name="notes"
                  maxLength={2000}
                  rows={4}
                  defaultValue={settings.data.notes}
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Link grup WhatsApp" hint="opsional">
                  <TextInput
                    name="whatsappGroupUrl"
                    type="url"
                    inputMode="url"
                    maxLength={500}
                    autoComplete="off"
                    defaultValue={settings.data.whatsapp_group_url ?? ""}
                    placeholder="https://chat.whatsapp.com/"
                  />
                </Field>
                <Field label="Link tabel ukuran jersey" hint="opsional">
                  <TextInput
                    name="jerseyChartUrl"
                    type="url"
                    inputMode="url"
                    maxLength={500}
                    autoComplete="off"
                    defaultValue={settings.data.jersey_chart_url ?? ""}
                    placeholder="https://"
                  />
                </Field>
              </div>
              <FormSubmit
                variant="outline"
                className="h-10"
                pendingLabel="Menyimpan…"
              >
                Simpan pengaturan
              </FormSubmit>
            </ActionForm>

            <section aria-labelledby="package-list" className="space-y-3">
              <h3 id="package-list" className="text-base font-semibold">
                Paket les
              </h3>
              <ul className="grid gap-4">
                {packages.data.map((item) => (
                  <li key={item.id} className="rounded-xl bg-secondary p-3">
                    <ActionForm
                      action={savePackage}
                      resetOnSuccess={false}
                      className="space-y-3"
                    >
                      <input type="hidden" name="id" value={item.id} />
                      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
                        <Field label="Nama paket">
                          <TextInput
                            name="name"
                            required
                            minLength={2}
                            maxLength={40}
                            autoComplete="off"
                            defaultValue={item.name}
                          />
                        </Field>
                        <Field label="Harga per bulan" hint="rupiah">
                          <TextInput
                            name="price"
                            type="number"
                            inputMode="numeric"
                            min={0}
                            step={1000}
                            required
                            defaultValue={item.price}
                          />
                        </Field>
                      </div>
                      <Field label="Keterangan">
                        <TextArea
                          name="description"
                          maxLength={500}
                          rows={2}
                          className="min-h-16"
                          defaultValue={item.description}
                        />
                      </Field>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            name="active"
                            defaultChecked={item.active}
                            className="size-4"
                          />
                          Bisa dipilih pendaftar
                        </label>
                        <FormSubmit
                          variant="outline"
                          size="sm"
                          className="bg-card"
                          pendingLabel="Menyimpan…"
                          aria-label={`Simpan ${item.name}`}
                        >
                          Simpan paket
                        </FormSubmit>
                      </div>
                    </ActionForm>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </details>
      </Panel>

      <section aria-labelledby="pending-heading" className="space-y-3">
        <h2 id="pending-heading" className="text-lg font-semibold">
          Menunggu keputusan ({pending.data.length})
        </h2>
        {pending.data.length === 0 ? (
          <EmptyState>Tidak ada pendaftaran yang menunggu.</EmptyState>
        ) : (
          <ul className="grid gap-3">
            {pending.data.map((registration) => {
              const child = registration.child_name;
              const schedule = scheduleOf(registration);
              const matches = matchesFor(registration);

              return (
                <li key={registration.id}>
                  <Panel className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading text-base font-semibold">
                        {child}
                      </h3>
                      <Badge variant="outline">
                        {genderLabel(registration.child_gender)}
                      </Badge>
                    </div>

                    <RegistrationDetails
                      registration={registration}
                      schedule={schedule.text}
                      scheduleWarning={schedule.warning}
                      registrationFee={registrationFee}
                      files={filesOf(registration)}
                    />

                    {matches.length > 0 ? (
                      <div className="space-y-2 rounded-xl bg-bs-yellow/25 p-3 text-sm">
                        <p className="font-semibold">
                          Mungkin sudah terdaftar sebagai murid
                        </p>
                        <ul className="space-y-2">
                          {matches.map(({ student, reasons }) => (
                            <li
                              key={student.id}
                              className="flex flex-wrap items-center justify-between gap-2"
                            >
                              <span>
                                <span className="font-semibold">
                                  {student.name}
                                </span>{" "}
                                ({genderLabel(student.gender).toLowerCase()}
                                {student.active ? "" : ", nonaktif"}) ·{" "}
                                {reasons.join(", ")}
                              </span>
                              <ActionForm
                                action={linkRegistration}
                                resetOnSuccess={false}
                                confirmMessage={`Hubungkan akun ${registration.parent_name} ke data ${student.name}? Murid baru tidak dibuat.`}
                              >
                                <input
                                  type="hidden"
                                  name="registrationId"
                                  value={registration.id}
                                />
                                <input
                                  type="hidden"
                                  name="studentId"
                                  value={student.id}
                                />
                                <FormSubmit
                                  variant="outline"
                                  size="sm"
                                  className="bg-card"
                                  pendingLabel="Menghubungkan…"
                                  aria-label={`Hubungkan pendaftaran ${child} ke murid ${student.name}`}
                                >
                                  Hubungkan ke murid ini
                                </FormSubmit>
                              </ActionForm>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    <div className="space-y-3 border-t pt-3">
                      <ActionForm
                        action={approveRegistration}
                        resetOnSuccess={false}
                        className="space-y-2"
                        confirmMessage={`Setujui ${child} sebagai murid baru?`}
                      >
                        <input
                          type="hidden"
                          name="registrationId"
                          value={registration.id}
                        />
                        <Select
                          name="slotId"
                          defaultValue={schedule.suggested?.id ?? ""}
                          aria-label={`Slot dan coach untuk ${child}`}
                        >
                          <Option value="">Tanpa slot, atur nanti</Option>
                          {schedule.matching.length > 0 ? (
                            <OptGroup label={`Sesuai pilihan: ${schedule.text}`}>
                              {schedule.matching.map((slot) => (
                                <Option
                                  key={slot.id}
                                  value={slot.id}
                                  disabled={slot.full}
                                >
                                  {slot.label}
                                  {slot.full ? ", penuh" : ""}
                                </Option>
                              ))}
                            </OptGroup>
                          ) : null}
                          <OptGroup
                            label={
                              schedule.matching.length > 0
                                ? "Jadwal lain"
                                : "Semua slot"
                            }
                          >
                            {schedule.others.map((slot) => (
                              <Option
                                key={slot.id}
                                value={slot.id}
                                disabled={slot.full}
                              >
                                {slot.label}
                                {slot.full ? ", penuh" : ""}
                              </Option>
                            ))}
                          </OptGroup>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                          Coach ditentukan di sini. Yang terpilih otomatis
                          adalah coach dengan kursi paling longgar di jam
                          pilihan pendaftar. Nanti bisa diganti dari menu Murid.
                        </p>
                        <div className="flex gap-2">
                          <Select
                            name="start"
                            defaultValue="next_month"
                            aria-label={`Mulai les ${child}`}
                          >
                            <Option value="next_month">
                              Mulai awal bulan depan ({nextMonth.label})
                            </Option>
                            <Option value="now">Mulai sekarang</Option>
                          </Select>
                          <FormSubmit
                            className="h-10"
                            pendingLabel="Menyimpan…"
                            aria-label={`Setujui pendaftaran ${child}`}
                          >
                            Setujui
                          </FormSubmit>
                        </div>
                        <label className="flex items-start gap-2 text-sm">
                          <input
                            type="checkbox"
                            name="markPaid"
                            defaultChecked
                            className="mt-0.5 size-4 shrink-0"
                          />
                          <span>
                            Bukti transfer sudah dicek. Tandai lunas untuk bulan
                            mulainya.
                          </span>
                        </label>
                      </ActionForm>

                      <ActionForm
                        action={rejectRegistration}
                        resetOnSuccess={false}
                      >
                        <input
                          type="hidden"
                          name="registrationId"
                          value={registration.id}
                        />
                        <div className="flex gap-2">
                          <TextInput
                            name="note"
                            maxLength={200}
                            autoComplete="off"
                            placeholder="Alasan menolak (opsional)"
                            aria-label={`Alasan menolak pendaftaran ${child}`}
                          />
                          <FormSubmit
                            variant="destructive"
                            className="h-10"
                            pendingLabel="Menyimpan…"
                            aria-label={`Tolak pendaftaran ${child}`}
                          >
                            Tolak
                          </FormSubmit>
                        </div>
                      </ActionForm>

                      <details>
                        <summary className="w-fit cursor-pointer rounded text-sm font-semibold text-primary select-none">
                          Hubungkan ke murid yang sudah ada
                        </summary>
                        <ActionForm
                          action={linkRegistration}
                          resetOnSuccess={false}
                          className="mt-3"
                          confirmMessage={`Hubungkan akun ${registration.parent_name} ke murid yang dipilih? Murid baru tidak dibuat.`}
                        >
                          <input
                            type="hidden"
                            name="registrationId"
                            value={registration.id}
                          />
                          <div className="flex gap-2">
                            <Select
                              name="studentId"
                              defaultValue=""
                              required
                              aria-label={`Murid yang dihubungkan ke pendaftaran ${child}`}
                            >
                              <Option value="" disabled>
                                Pilih murid
                              </Option>
                              {students.data.map((student) => (
                                <Option key={student.id} value={student.id}>
                                  {student.name} (
                                  {genderLabel(student.gender).toLowerCase()}
                                  {student.active ? "" : ", nonaktif"})
                                </Option>
                              ))}
                            </Select>
                            <FormSubmit
                              variant="outline"
                              className="h-10"
                              pendingLabel="Menghubungkan…"
                            >
                              Hubungkan
                            </FormSubmit>
                          </div>
                          <p className="mt-1.5 text-xs text-muted-foreground">
                            Pakai kalau pesertanya ternyata sudah les. Akun
                            pendaftar jadi wali murid itu, tanpa membuat murid
                            baru.
                          </p>
                        </ActionForm>
                      </details>

                      <WaButton
                        variant="outline"
                        size="sm"
                        phone={registration.parent_phone}
                        text={`Halo ${registration.parent_name}, kami dari B-Splash. Terkait pendaftaran ${child}: `}
                      >
                        Hubungi pendaftar via WA
                      </WaButton>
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
          <EmptyState>Belum ada pendaftaran yang diputuskan.</EmptyState>
        ) : (
          <ul className="grid gap-3">
            {decided.data.map((registration) => {
              const approved = registration.status === "approved";
              const student = registration.students?.name;
              const outcome = !approved
                ? "Ditolak"
                : registration.linked_existing
                  ? "Dihubungkan"
                  : "Disetujui";
              const message = !approved
                ? `Halo ${registration.parent_name}, mohon maaf pendaftaran ${registration.child_name} di B-Splash belum bisa kami terima${registration.decision_note ? ` (${registration.decision_note})` : ""}.`
                : registration.linked_existing
                  ? `Halo ${registration.parent_name}, akun kamu sudah terhubung ke data ${student ?? registration.child_name} di aplikasi B-Splash. Silakan buka aplikasinya untuk melihat jadwal dan kartu QR.`
                  : `Halo ${registration.parent_name}, pendaftaran ${registration.child_name} di B-Splash sudah disetujui. Silakan buka aplikasinya untuk melihat jadwal dan kartu QR.`;

              return (
                <li key={registration.id}>
                  <Panel className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading text-base font-semibold">
                        {registration.child_name}
                      </h3>
                      <Badge variant={approved ? "default" : "destructive"}>
                        {outcome}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {registration.parent_name} ·{" "}
                      {displayPhone(registration.parent_phone)}
                      {registration.linked_existing && student
                        ? ` · dihubungkan ke ${student}`
                        : ""}
                      {registration.decision_note
                        ? ` · Catatan: ${registration.decision_note}`
                        : ""}
                    </p>
                    <details>
                      <summary className="w-fit cursor-pointer rounded text-sm font-semibold text-primary select-none">
                        Lihat isian
                      </summary>
                      <div className="mt-3">
                        <RegistrationDetails
                          registration={registration}
                          schedule={scheduleOf(registration).text}
                          registrationFee={registrationFee}
                          files={filesOf(registration)}
                        />
                      </div>
                    </details>
                    <WaButton
                      variant="outline"
                      size="sm"
                      phone={registration.parent_phone}
                      text={message}
                    >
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
