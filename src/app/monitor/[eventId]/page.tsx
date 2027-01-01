import { AppShell } from "@/components/AppShell";
import { SchoolEventView } from "@/components/school/SchoolEventView";

export const dynamic = "force-dynamic";

export default async function SchoolEventPage(props: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ team?: string; track?: string; tab?: string }>;
}) {
  const { eventId } = await props.params;
  const { team, track, tab } = await props.searchParams;
  return (
    <AppShell maxWidth="app" bare>
      <SchoolEventView
        key={`${eventId}:${track ?? ""}:${team ?? ""}`} // another event = a fresh screen
        eventId={Number(eventId)}
        team={team?.toUpperCase() ?? null}
        initialTab={tab ?? null}
        track={(track ?? "").split(",").map((n) => n.trim().toUpperCase()).filter(Boolean)}
      />
    </AppShell>
  );
}
