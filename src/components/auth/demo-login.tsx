import { SubmitButton } from "@/components/submit-button";
import { demoLogin } from "@/lib/actions/auth";
import { DEMO_ACCOUNTS } from "@/lib/demo";

/** Daftar akun demo. Hanya dirender kalau login demo diaktifkan lewat env. */
export function DemoLogin({ next }: { next?: string | null }) {
  return (
    <section aria-labelledby="demo-login-heading" className="space-y-3">
      <div className="flex items-center gap-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        <span className="h-px flex-1 bg-border" />
        <h2 id="demo-login-heading" className="font-sans">
          Mode demo
        </h2>
        <span className="h-px flex-1 bg-border" />
      </div>

      <ul className="grid gap-2">
        {DEMO_ACCOUNTS.map((account) => (
          <li key={account.key}>
            <form action={demoLogin}>
              <input type="hidden" name="account" value={account.key} />
              {next ? <input type="hidden" name="next" value={next} /> : null}
              <SubmitButton
                variant="outline"
                className="h-auto w-full justify-between gap-3 px-3 py-2.5 text-left"
                pendingLabel="Sedang masuk…"
              >
                <span className="font-semibold">{account.label}</span>
                <span className="truncate font-normal text-muted-foreground">
                  {account.description}
                </span>
              </SubmitButton>
            </form>
          </li>
        ))}
      </ul>

      <p className="text-xs text-muted-foreground">
        Akun demo memakai data contoh. Matikan mode ini sebelum ada data nyata.
      </p>
    </section>
  );
}
