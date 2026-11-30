import type { ReactNode } from "react";
import { ActionForm, FormSubmit } from "@/components/action-form";
import { InviteLink } from "@/components/admin/invite-link";
import { Field, TextInput } from "@/components/form-parts";
import { createInvite, revokeInvite } from "@/lib/actions/admin";

export type PendingInvite = {
  id: string;
  token: string;
  recipient_name: string | null;
  recipient_phone: string | null;
};

/**
 * Undangan untuk satu coach atau satu murid: menampilkan link yang masih
 * menunggu, atau form untuk membuat yang baru.
 */
export function InviteSection({
  invite,
  target,
  extraFields,
}: {
  invite: PendingInvite | undefined;
  /** Input tersembunyi yang menentukan undangan ini untuk siapa. */
  target: ReactNode;
  extraFields?: ReactNode;
}) {
  if (invite) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Link undangan sudah dibuat dan belum diterima.
        </p>
        <InviteLink
          token={invite.token}
          recipientName={invite.recipient_name}
          recipientPhone={invite.recipient_phone}
        />
        <ActionForm action={revokeInvite} resetOnSuccess={false}>
          <input type="hidden" name="id" value={invite.id} />
          <FormSubmit variant="ghost" size="sm" pendingLabel="Membatalkan…">
            Batalkan undangan
          </FormSubmit>
        </ActionForm>
      </div>
    );
  }

  return (
    <ActionForm action={createInvite} className="space-y-3">
      {target}
      {extraFields}
      <Field label="Nomor WA" hint="opsional">
        <TextInput
          name="recipientPhone"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder="08xxxxxxxxxx"
        />
      </Field>
      <FormSubmit size="sm" pendingLabel="Membuat…">
        Buat link undangan
      </FormSubmit>
    </ActionForm>
  );
}
