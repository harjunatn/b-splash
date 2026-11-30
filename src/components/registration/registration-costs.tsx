import { formatRupiah } from "@/lib/registrations";

export type CostPackage = {
  id: string;
  name: string;
  price: number;
  description: string;
};

/**
 * Rincian biaya pendaftaran, mengikuti form pendaftaran B-Splash. Rekening
 * hanya diberikan ke komponen ini untuk pengunjung yang sudah login.
 */
export function RegistrationCosts({
  registrationFee,
  packages,
  notes,
  bankAccount,
}: {
  registrationFee: number;
  packages: CostPackage[];
  notes: string;
  /** undefined: tidak ditampilkan. String kosong: belum diisi admin. */
  bankAccount?: string;
}) {
  const noteLines = notes
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <section aria-labelledby="registration-costs" className="space-y-3">
      <h2 id="registration-costs" className="text-base font-semibold">
        Rincian biaya
      </h2>

      <dl className="divide-y rounded-xl bg-secondary text-sm">
        <div className="flex items-baseline justify-between gap-3 px-3 py-2.5">
          <dt>Pendaftaran awal</dt>
          <dd className="font-semibold">{formatRupiah(registrationFee)}</dd>
        </div>
        {packages.map((item) => (
          <div key={item.id} className="space-y-0.5 px-3 py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <dt>{item.name}</dt>
              <dd className="shrink-0 font-semibold">
                {formatRupiah(item.price)} per bulan
              </dd>
            </div>
            {item.description ? (
              <p className="text-xs whitespace-pre-line text-muted-foreground">
                {item.description}
              </p>
            ) : null}
          </div>
        ))}
      </dl>

      {bankAccount !== undefined ? (
        <p className="text-sm">
          <span className="text-muted-foreground">Transfer ke rekening: </span>
          <span className="font-semibold">
            {bankAccount || "belum diisi admin. Tanyakan ke admin B-Splash."}
          </span>
        </p>
      ) : null}

      {noteLines.length > 0 ? (
        <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
          {noteLines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
