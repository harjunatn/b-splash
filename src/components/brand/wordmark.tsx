import { cn } from "@/lib/utils";

const LETTERS: Array<{ char: string; className: string }> = [
  { char: "B", className: "text-bs-blue" },
  { char: "-", className: "text-bs-red" },
  { char: "S", className: "text-bs-red" },
  { char: "P", className: "text-bs-green" },
  { char: "L", className: "text-bs-blue" },
  { char: "A", className: "text-bs-sky" },
  { char: "S", className: "text-bs-pink" },
  { char: "H", className: "text-bs-blue" },
];

const SIZES = {
  sm: "text-xl",
  md: "text-3xl",
  lg: "text-5xl",
} as const;

/**
 * Wordmark teks "B-SPLASH" berwarna-warni. Ini bukan logo resmi; ganti dengan
 * file logo dari B-Splash kalau sudah ada.
 */
export function Wordmark({
  size = "md",
  className,
}: {
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      role="img"
      aria-label="B-Splash"
      className={cn(
        "inline-flex items-center gap-2 font-heading leading-none font-semibold tracking-tight select-none",
        SIZES[size],
        className,
      )}
    >
      <span aria-hidden="true">
        {LETTERS.map((letter, index) => (
          <span key={index} className={letter.className}>
            {letter.char}
          </span>
        ))}
      </span>
      <Waves className="h-[0.7em] w-auto text-bs-sky" />
    </span>
  );
}

export function Waves({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 28"
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M2 5c3-4 6-4 9 0s6 4 9 0 6-4 9 0 6 4 9 0" />
      <path d="M2 14c3-4 6-4 9 0s6 4 9 0 6-4 9 0 6 4 9 0" />
      <path d="M2 23c3-4 6-4 9 0s6 4 9 0 6-4 9 0 6 4 9 0" />
    </svg>
  );
}
