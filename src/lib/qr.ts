// Isi QR absensi: awalan "bsplash:" diikuti token acak murid. Awalan membuat
// scanner bisa langsung mengabaikan QR lain yang kebetulan tertangkap kamera.

const PREFIX = "bsplash:";

export function qrValue(token: string): string {
  return `${PREFIX}${token}`;
}

/** Token dari hasil scan, atau null kalau ini bukan QR B-Splash. */
export function parseQrValue(raw: string): string | null {
  const value = raw.trim();
  const token = value.toLowerCase().startsWith(PREFIX)
    ? value.slice(PREFIX.length)
    : value;
  return /^[a-f0-9]{16,64}$/.test(token) ? token : null;
}

export type ScanOutcome = {
  tone: "success" | "warning" | "error";
  title: string;
  detail?: string;
};

export function isGuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}
