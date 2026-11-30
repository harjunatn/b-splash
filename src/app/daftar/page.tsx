import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { FormSubmit } from "@/components/action-form";
import {
  AuthCard,
  AuthCardSkeleton,
  Notice,
} from "@/components/auth/auth-card";
import { DemoLogin } from "@/components/auth/demo-login";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { SignOutForm } from "@/components/auth/sign-out-form";
import {
  Field,
  GenderSelect,
  Option,
  Select,
  TextArea,
  TextInput,
} from "@/components/form-parts";
import { OwnRegistrations } from "@/components/registration/own-registrations";
import { PackageFields } from "@/components/registration/package-fields";
import { RegistrationCosts } from "@/components/registration/registration-costs";
import { RegistrationForm } from "@/components/registration/registration-form";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import { isGoogleLoginEnabled } from "@/lib/auth-settings";
import { isDemoLoginEnabled } from "@/lib/demo";
import { dayName, formatSessionTime, roleLabel } from "@/lib/format";
import { AGE_GROUPS, displayPhone } from "@/lib/registrations";
import { homeFor } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pendaftaran murid baru" };

const REGISTER_PATH = "/daftar";

const PACKAGE_COLUMNS = "id, name, price, description, picks_slot";

export default function RegisterPage() {
  return (
    <AuthCard
      title="Pendaftaran murid baru"
      description="Untuk peserta yang belum pernah les renang di B-Splash."
    >
      <Suspense fallback={<AuthCardSkeleton />}>
        <RegisterPanel />
      </Suspense>
    </AuthCard>
  );
}

async function RegisterPanel() {
  const user = await getCurrentUser();
  if (!user) return <SignedOutPanel />;

  if (user.role === "admin" || user.role === "coach") {
    return (
      <div className="space-y-4">
        <Notice>
          Akun ini terdaftar sebagai {roleLabel(user.role)}, jadi tidak bisa
          dipakai mendaftarkan peserta. Pendaftaran yang masuk ada di menu
          Pendaftaran milik admin.
        </Notice>
        <Link
          href={homeFor(user.role)}
          className={buttonVariants({ size: "lg", className: "h-11 w-full" })}
        >
          Buka aplikasi
        </Link>
      </div>
    );
  }

  return <RegistrantPanel user={user} />;
}

async function SignedOutPanel() {
  const supabase = await createClient();
  const [googleEnabled, { data: packages }, { data: settings }] =
    await Promise.all([
      isGoogleLoginEnabled(),
      supabase
        .from("packages")
        .select(PACKAGE_COLUMNS)
        .eq("active", true)
        .order("sort_order"),
      // Pengunjung yang belum login tidak boleh membaca rekening.
      supabase
        .from("registration_settings")
        .select("registration_fee, notes")
        .maybeSingle(),
    ]);
  const demoEnabled = isDemoLoginEnabled();

  return (
    <div className="space-y-6">
      <section aria-labelledby="register-steps" className="space-y-2">
        <h2 id="register-steps" className="text-base font-semibold">
          Alur pendaftaran
        </h2>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Masuk dengan akun Google.</li>
          <li>Pilih paket, lalu hari dan jam yang masih tersedia.</li>
          <li>Transfer sesuai paket yang dipilih.</li>
          <li>Isi form, lalu unggah foto peserta dan bukti transfer.</li>
          <li>
            Tunggu konfirmasi admin. Admin menentukan coach, lalu jadwal dan
            kartu QR muncul di aplikasi.
          </li>
        </ol>
      </section>

      {settings ? (
        <RegistrationCosts
          registrationFee={settings.registration_fee}
          packages={packages ?? []}
          notes={settings.notes}
        />
      ) : null}

      {googleEnabled ? (
        <GoogleSignInButton
          next={REGISTER_PATH}
          label="Masuk dengan Google untuk mendaftar"
        />
      ) : (
        <Notice>
          Login Google belum diaktifkan di project Supabase ini, jadi
          pendaftaran baru bisa dicoba lewat akun demo.
        </Notice>
      )}
      {demoEnabled ? <DemoLogin next={REGISTER_PATH} /> : null}

      <p className="text-sm text-muted-foreground">
        Sudah les di B-Splash? Tidak perlu mendaftar lagi. Minta link undangan
        ke admin.
      </p>
    </div>
  );
}

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="space-y-3 border-t pt-4">
      <h3 className="text-base font-semibold">{title}</h3>
      {children}
    </div>
  );
}

async function RegistrantPanel({ user }: { user: CurrentUser }) {
  const supabase = await createClient();
  const [{ data: slots }, { data: profile }, { data: packages }, { data: settings }] =
    await Promise.all([
      supabase.rpc("slot_availability"),
      supabase.from("profiles").select("phone").eq("id", user.id).maybeSingle(),
      supabase
        .from("packages")
        .select(PACKAGE_COLUMNS)
        .eq("active", true)
        .order("sort_order"),
      supabase
        .from("registration_settings")
        .select("registration_fee, bank_account, notes, jersey_chart_url")
        .maybeSingle(),
    ]);

  const account = (
    <p className="text-sm text-muted-foreground">
      Kamu masuk sebagai{" "}
      <span className="font-semibold text-foreground">
        {user.email ?? user.fullName}
      </span>
      .
    </p>
  );
  const footer = (
    <div className="space-y-2 border-t pt-4">
      {user.role === "parent" ? (
        <Link
          href="/"
          className={buttonVariants({
            variant: "outline",
            className: "h-11 w-full",
          })}
        >
          Kembali ke aplikasi
        </Link>
      ) : null}
      <SignOutForm variant="ghost" className="w-full" />
    </div>
  );

  if (!settings || !packages || packages.length === 0) {
    return (
      <div className="space-y-6">
        {account}
        <OwnRegistrations userId={user.id} />
        <Notice tone="error">
          Pendaftaran belum bisa dibuka. Hubungi admin B-Splash.
        </Notice>
        {footer}
      </div>
    );
  }

  // Pendaftar memilih hari dan jam saja, jadi sisa kursi semua coach di jam
  // yang sama dijumlahkan. Urutan dari database sudah per hari lalu per jam.
  const seatsBySession = new Map<
    string,
    { day: number; time: string; seats: number }
  >();
  for (const slot of slots ?? []) {
    const value = `${slot.day_of_week}-${slot.start_time.slice(0, 5)}`;
    const session = seatsBySession.get(value) ?? {
      day: slot.day_of_week,
      time: slot.start_time,
      seats: 0,
    };
    session.seats += slot.seats_left;
    seatsBySession.set(value, session);
  }
  const sessionChoices = [...seatsBySession].map(([value, session]) => ({
    value,
    day: dayName(session.day),
    full: session.seats === 0,
    label: `${formatSessionTime(session.time)}, ${
      session.seats === 0 ? "penuh" : `sisa ${session.seats} kursi`
    }`,
  }));

  return (
    <div className="space-y-6">
      {account}

      <OwnRegistrations userId={user.id} />

      <RegistrationCosts
        registrationFee={settings.registration_fee}
        packages={packages}
        notes={settings.notes}
        bankAccount={settings.bank_account}
      />

      <section aria-labelledby="register-form" className="space-y-3">
        <h2 id="register-form" className="text-base font-semibold">
          Form pendaftaran
        </h2>
        <p className="text-sm text-muted-foreground">
          Lakukan pembayaran dulu, lalu isi form ini. Satu form untuk satu
          peserta.
        </p>

        <RegistrationForm userId={user.id} className="space-y-5">
          <FormSection title="Peserta">
            <Field label="Nama lengkap peserta">
              <TextInput
                name="childName"
                required
                minLength={2}
                maxLength={80}
                autoComplete="off"
              />
            </Field>
            <Field label="Jenis kelamin">
              <GenderSelect />
            </Field>
            <Field label="Tanggal lahir" hint="opsional">
              <TextInput name="birthDate" type="date" />
            </Field>
            <Field label="Kelompok umur">
              <Select name="ageGroup" required defaultValue="">
                <Option value="" disabled>
                  Pilih
                </Option>
                {AGE_GROUPS.map((group) => (
                  <Option key={group} value={group}>
                    {group}
                  </Option>
                ))}
              </Select>
            </Field>
            <Field label="Kelas, kuliah, atau pekerjaan">
              <TextInput
                name="occupation"
                required
                minLength={2}
                maxLength={80}
                autoComplete="off"
                placeholder="Misalnya SD kelas 2, mahasiswa, karyawan"
              />
            </Field>
            <Field label="Ukuran jersey seragam les" hint="opsional">
              <TextInput
                name="jerseySize"
                maxLength={40}
                autoComplete="off"
                placeholder="Tulis Anak atau Dewasa dan ukurannya"
              />
            </Field>
            {settings.jersey_chart_url ? (
              <p className="text-xs text-muted-foreground">
                <a
                  href={settings.jersey_chart_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-primary"
                >
                  Lihat tabel ukuran jersey
                </a>
              </p>
            ) : null}
            <Field label="Foto diri peserta">
              <TextInput
                name="photo"
                type="file"
                accept="image/*"
                required
                className="h-auto py-1.5"
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              Dipakai untuk kartu masuk pendamping.
            </p>
          </FormSection>

          <FormSection title="Orang tua atau wali">
            <Field label="Nama orang tua atau wali">
              <TextInput
                name="parentName"
                required
                minLength={2}
                maxLength={80}
                autoComplete="name"
                defaultValue={user.fullName}
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              Kalau pesertanya sudah dewasa, isi dengan data peserta sendiri.
            </p>
            <Field label="Alamat">
              <TextInput
                name="parentAddress"
                required
                minLength={5}
                maxLength={200}
                autoComplete="street-address"
              />
            </Field>
            <Field label="Nomor HP (WhatsApp)">
              <TextInput
                name="parentPhone"
                type="tel"
                inputMode="tel"
                required
                autoComplete="tel"
                placeholder="08xxxxxxxxxx"
                defaultValue={profile?.phone ? displayPhone(profile.phone) : ""}
              />
            </Field>
          </FormSection>

          <FormSection title="Paket dan jadwal">
            <PackageFields
              packages={packages.map((item) => ({
                id: item.id,
                name: item.name,
                price: item.price,
                description: item.description,
                picksSlot: item.picks_slot,
              }))}
              sessions={sessionChoices}
              registrationFee={settings.registration_fee}
            />
          </FormSection>

          <FormSection title="Tentang peserta">
            <Field label="Tujuan mengikuti les" hint="opsional">
              <TextInput
                name="goal"
                maxLength={200}
                autoComplete="off"
                placeholder="Prestasi, pengembangan skill, atau lainnya"
              />
            </Field>
            <Field label="Pengalaman bermain air selama ini" hint="opsional">
              <TextInput
                name="waterExperience"
                maxLength={200}
                autoComplete="off"
                placeholder="Trauma, takut air, berani menyelam, atau lainnya"
              />
            </Field>
            <Field label="Kekhususan keadaan" hint="opsional">
              <TextInput
                name="specialNeeds"
                maxLength={200}
                autoComplete="off"
                placeholder="Normal, hiperaktif, ADHD, atau lainnya"
              />
            </Field>
            <Field label="Informasi tambahan" hint="opsional">
              <TextArea name="note" maxLength={500} rows={3} />
            </Field>
          </FormSection>

          <FormSection title="Pembayaran">
            <Field label="Bukti transfer">
              <TextInput
                name="paymentProof"
                type="file"
                accept="image/*,application/pdf"
                required
                className="h-auto py-1.5"
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              Gambar atau PDF. Jumlahnya sesuai total di bagian Paket dan
              jadwal.
            </p>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                name="consent"
                required
                className="mt-0.5 size-4 shrink-0"
              />
              <span>
                Saya setuju data dan foto ini disimpan B-Splash untuk keperluan
                les. Hanya admin B-Splash yang bisa melihatnya.
              </span>
            </label>
          </FormSection>

          <FormSubmit
            size="lg"
            className="h-11 w-full text-base"
            pendingLabel="Mengirim…"
          >
            Kirim pendaftaran
          </FormSubmit>
        </RegistrationForm>
      </section>

      {footer}
    </div>
  );
}
