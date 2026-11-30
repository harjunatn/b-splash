import type { Metadata } from "next";
import { Suspense } from "react";
import { SessionRoster } from "@/components/attendance/session-roster";
import { PanelsSkeleton } from "@/components/page-parts";

export const metadata: Metadata = { title: "Absensi sesi" };

type Props = PageProps<"/admin/jadwal/[id]">;

export default function AdminSessionPage({ params }: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton count={3} />}>
      <Roster params={params} />
    </Suspense>
  );
}

async function Roster({ params }: Pick<Props, "params">) {
  const { id } = await params;
  return <SessionRoster sessionId={id} role="admin" backHref="/admin/jadwal" />;
}
