import type { Metadata } from "next";
import { Suspense } from "react";
import { EventDetail } from "@/components/events/event-detail";
import { PanelsSkeleton } from "@/components/page-parts";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Info event" };

type Props = PageProps<"/event/[id]">;

export default function ParentEventPage({ params }: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton count={2} />}>
      <EventPanel params={params} />
    </Suspense>
  );
}

async function EventPanel({ params }: Pick<Props, "params">) {
  const { id } = await params;
  await requireRole("parent");
  return <EventDetail id={id} backHref="/" backLabel="Anak saya" />;
}
