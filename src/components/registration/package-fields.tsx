"use client";

import { useEffect, useRef, useState } from "react";
import {
  Field,
  OptGroup,
  Option,
  Select,
  TextInput,
} from "@/components/form-parts";
import { formatRupiah } from "@/lib/registrations";

export type PackageChoice = {
  id: string;
  name: string;
  price: number;
  description: string;
  picksSlot: boolean;
};

/** Satu pilihan hari dan jam, dengan sisa kursi dari semua coach di jam itu. */
export type SessionChoice = {
  /** "<hari>-<jam>", misalnya "6-08:00". */
  value: string;
  day: string;
  label: string;
  full: boolean;
};

/**
 * Pilihan paket beserta jadwalnya. Paket grup memilih hari dan jam yang masih
 * punya kursi; paket lain menuliskan jadwal yang diinginkan dan diatur admin.
 * Jumlah yang harus ditransfer dihitung dari paket yang dipilih.
 */
export function PackageFields({
  packages,
  sessions,
  registrationFee,
}: {
  packages: PackageChoice[];
  sessions: SessionChoice[];
  registrationFee: number;
}) {
  const [packageId, setPackageId] = useState("");
  const selectRef = useRef<HTMLSelectElement>(null);
  const selected = packages.find((item) => item.id === packageId);

  // Setelah pendaftaran terkirim, form dikosongkan browser. Pilihan paket di
  // sini ikut dikosongkan supaya rincian di bawahnya tidak tertinggal.
  useEffect(() => {
    const form = selectRef.current?.form;
    if (!form) return;
    const reset = () => setPackageId("");
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, []);

  const days = [...new Set(sessions.map((session) => session.day))];

  return (
    <>
      <Field label="Pilihan paket">
        <Select
          ref={selectRef}
          name="packageId"
          required
          value={packageId}
          onChange={(event) => setPackageId(event.target.value)}
        >
          <Option value="" disabled>
            Pilih
          </Option>
          {packages.map((item) => (
            <Option key={item.id} value={item.id}>
              {item.name}, {formatRupiah(item.price)} per bulan
            </Option>
          ))}
        </Select>
      </Field>

      {selected ? (
        <p className="text-xs whitespace-pre-line text-muted-foreground">
          {selected.description}
        </p>
      ) : null}

      {selected?.picksSlot ? (
        <>
          <Field label="Sesi yang dipilih">
            <Select name="preferredSession" defaultValue="">
              <Option value="">Belum tahu, minta dibantu admin</Option>
              {days.map((day) => (
                <OptGroup key={day} label={day}>
                  {sessions
                    .filter((session) => session.day === day)
                    .map((session) => (
                      <Option
                        key={session.value}
                        value={session.value}
                        disabled={session.full}
                      >
                        {session.label}
                      </Option>
                    ))}
                </OptGroup>
              ))}
            </Select>
          </Field>
          <p className="text-xs text-muted-foreground">
            Yang bisa dipilih hanya sesi yang masih punya kursi. Coach
            ditentukan admin sesuai jadwal yang tersedia, dan bisa diganti
            nanti sesuai kebutuhan.
          </p>
        </>
      ) : selected ? (
        <Field label="Jadwal yang diinginkan" hint="opsional">
          <TextInput
            name="scheduleRequest"
            maxLength={200}
            autoComplete="off"
            placeholder="Misalnya Selasa sore"
          />
        </Field>
      ) : null}

      <div
        role="status"
        className="rounded-xl bg-secondary p-3 text-sm"
        aria-label="Jumlah yang ditransfer"
      >
        {selected ? (
          <>
            <p className="font-semibold">
              Total transfer: {formatRupiah(registrationFee + selected.price)}
            </p>
            <p className="text-muted-foreground">
              Pendaftaran awal {formatRupiah(registrationFee)} + {selected.name}{" "}
              {formatRupiah(selected.price)}
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">
            Pilih paket untuk melihat jumlah yang ditransfer.
          </p>
        )}
      </div>
    </>
  );
}
