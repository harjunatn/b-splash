import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm, FormSubmit } from "@/components/action-form";
import {
  Field,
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
import { SessionCard } from "@/components/session-card";
import { createSlot, setSlotActive } from "@/lib/actions/admin";
import { requireRole } from "@/lib/auth";
import { dayName, formatSessionTime, genderLabel } from "@/lib/format";
import { groupBy, mondayFirst } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Slot mingguan" };

// Senin sampai Minggu, sebagai nilai day_of_week di database.
const DAY_CHOICES = [1, 2, 3, 4, 5, 6, 0];

// Sesi selalu mulai tepat di jam. Pilihannya dari 05.00 sampai 20.00.
const START_HOURS = Array.from({ length: 16 }, (_, index) =>
  String(index + 5).padStart(2, "0"),
);

export default function AdminSlotsPage() {
  return (
    <>
      <PageHeading
        title="Slot mingguan"
        description="Pola jadwal tetap tiap coach. Sesi per tanggal dibuat otomatis dari sini."
      />
      <Suspense fallback={<PanelsSkeleton count={3} />}>
        <SlotManager />
      </Suspense>
    </>
  );
}

async function SlotManager() {
  await requireRole("admin");

  const supabase = await createClient();
  const [slots, coaches] = await Promise.all([
    supabase
      .from("slots")
      .select(
        "id, day_of_week, start_time, capacity, active, coaches(name, active), enrollments(id, students(name))",
      )
      .is("enrollments.end_date", null),
    supabase
      .from("coaches")
      .select("id, name, gender")
      .eq("active", true)
      .order("name"),
  ]);

  if (slots.error || coaches.error) {
    return <EmptyState>Data slot tidak bisa dimuat. Coba muat ulang.</EmptyState>;
  }

  const sorted = [...slots.data].sort(
    (a, b) =>
      mondayFirst(a.day_of_week) - mondayFirst(b.day_of_week) ||
      a.start_time.localeCompare(b.start_time) ||
      a.coaches.name.localeCompare(b.coaches.name, "id"),
  );
  const byDay = groupBy(sorted, (slot) => String(slot.day_of_week));

  return (
    <div className="space-y-6">
      <Panel>
        <h2 className="mb-3 text-lg font-semibold">Tambah slot</h2>
        {coaches.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Tambah coach dulu sebelum membuat slot.
          </p>
        ) : (
          <ActionForm
            action={createSlot}
            className="grid gap-3 sm:grid-cols-2 sm:items-end"
          >
            <Field label="Coach">
              <Select name="coachId" required defaultValue="" aria-label="Coach">
                <Option value="" disabled>
                  Pilih coach
                </Option>
                {coaches.data.map((coach) => (
                  <Option key={coach.id} value={coach.id}>
                    {coach.name} ({genderLabel(coach.gender).toLowerCase()})
                  </Option>
                ))}
              </Select>
            </Field>
            <Field label="Hari">
              <Select name="dayOfWeek" required defaultValue="6" aria-label="Hari">
                {DAY_CHOICES.map((day) => (
                  <Option key={day} value={day}>
                    {dayName(day)}
                  </Option>
                ))}
              </Select>
            </Field>
            <Field label="Jam" hint="satu sesi satu jam">
              <Select name="startTime" required defaultValue="08:00" aria-label="Jam mulai">
                {START_HOURS.map((hour) => (
                  <Option key={hour} value={`${hour}:00`}>
                    {formatSessionTime(`${hour}:00`)}
                  </Option>
                ))}
              </Select>
            </Field>
            <Field label="Kapasitas">
              <TextInput
                name="capacity"
                type="number"
                inputMode="numeric"
                min={1}
                max={20}
                defaultValue={5}
                required
              />
            </Field>
            <FormSubmit
              className="h-10 sm:col-span-2 sm:w-fit"
              pendingLabel="Menyimpan…"
            >
              Tambah slot
            </FormSubmit>
          </ActionForm>
        )}
      </Panel>

      {byDay.length === 0 ? (
        <EmptyState>Belum ada slot.</EmptyState>
      ) : (
        byDay.map(([day, daySlots]) => (
          <section
            key={day}
            aria-labelledby={`day-${day}`}
            className="space-y-3"
          >
            <h2 id={`day-${day}`} className="text-lg font-semibold">
              {dayName(Number(day))} ({daySlots.length})
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {daySlots.map((slot) => (
                <li key={slot.id}>
                  <SessionCard
                    startTime={slot.start_time}
                    title={
                      slot.active
                        ? slot.coaches.name
                        : `${slot.coaches.name} (nonaktif)`
                    }
                    names={slot.enrollments.map((e) => e.students.name)}
                    capacity={slot.capacity}
                    emptyText="Belum ada murid tetap."
                    muted={!slot.active}
                  >
                    <ToggleActiveForm
                      action={setSlotActive}
                      id={slot.id}
                      active={slot.active}
                    />
                  </SessionCard>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
