import { AppShell } from "@/components/AppShell";
import { SchoolTeamView } from "@/components/school/SchoolTeamView";

export const dynamic = "force-dynamic";

export default async function SchoolTeamPage(props: {
  params: Promise<{ eventId: string; number: string }>;
  searchParams: Promise<{ program?: string; season?: string; back?: string }>;
}) {
  const { eventId, number } = await props.params;
  const { program, season, back } = await props.searchParams;
  return (
    <AppShell maxWidth="app" bare>
      <SchoolTeamView
        key={`${eventId}:${number}`} // another event of the team opens on "This event"
        eventId={Number(eventId)}
        number={decodeURIComponent(number).toUpperCase()}
        program={(program ?? "V5RC").toUpperCase()}
        seasonId={season ? Number(season) : null}
        // Same-site paths only (never an outside URL from the query string).
        back={back && back.startsWith("/") && !back.startsWith("//") ? back : undefined}
      />
    </AppShell>
  );
}
