import type { ComponentProps, ReactNode } from "react";
import { ActionForm, FormSubmit } from "@/components/action-form";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "@/components/ui/native-select";
import type { FormAction } from "@/lib/action-result";
import { cn } from "@/lib/utils";

/** Label yang membungkus kontrolnya, jadi tidak perlu pasangan id/htmlFor. */
export function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="block text-sm font-semibold">
        {label}
        {hint ? (
          <span className="font-normal text-muted-foreground"> ({hint})</span>
        ) : null}
      </span>
      {children}
    </label>
  );
}

export function TextInput(props: ComponentProps<typeof Input>) {
  return <Input {...props} className={cn("h-10 bg-card", props.className)} />;
}

export function TextArea({
  className,
  ...props
}: ComponentProps<"textarea">) {
  return (
    <textarea
      {...props}
      className={cn(
        "block min-h-24 w-full rounded-lg border border-input bg-card px-2.5 py-2 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm",
        className,
      )}
    />
  );
}

export function Select({
  className,
  ...props
}: ComponentProps<typeof NativeSelect>) {
  return (
    <NativeSelect
      {...props}
      className={cn("w-full [&_select]:h-10 [&_select]:bg-card", className)}
    />
  );
}

export { NativeSelectOptGroup as OptGroup, NativeSelectOption as Option };

export function GenderSelect() {
  return (
    <Select name="gender" required defaultValue="" aria-label="Gender">
      <NativeSelectOption value="" disabled>
        Pilih
      </NativeSelectOption>
      <NativeSelectOption value="male">Laki-laki</NativeSelectOption>
      <NativeSelectOption value="female">Perempuan</NativeSelectOption>
    </Select>
  );
}

/** Bagian "Kelola" yang bisa dibuka-tutup di tiap baris daftar admin. */
export function ManageDetails({ children }: { children: ReactNode }) {
  return (
    <details className="mt-3 border-t pt-3">
      <summary className="w-fit cursor-pointer rounded text-sm font-semibold text-primary select-none">
        Kelola
      </summary>
      <div className="mt-3 space-y-5">{children}</div>
    </details>
  );
}

export function ManageSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h4 className="text-sm font-semibold">{title}</h4>
      {children}
    </section>
  );
}

/** Tombol aktifkan atau nonaktifkan satu baris data. */
export function ToggleActiveForm({
  action,
  id,
  active,
  note,
}: {
  action: FormAction;
  id: string;
  active: boolean;
  note?: string;
}) {
  return (
    <ActionForm action={action} resetOnSuccess={false}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <FormSubmit
        variant={active ? "destructive" : "outline"}
        size="sm"
        pendingLabel="Menyimpan…"
      >
        {active ? "Nonaktifkan" : "Aktifkan lagi"}
      </FormSubmit>
      {note ? (
        <p className="mt-1.5 text-xs text-muted-foreground">{note}</p>
      ) : null}
    </ActionForm>
  );
}
