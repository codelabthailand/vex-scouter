import { AppShell } from "@/components/AppShell";
import { SchoolTeamView } from "@/components/school/SchoolTeamView";

export const dynamic = "force-dynamic";

export default async function SchoolTeamPage(props: {
  params: Promise<{ eventId: string; number: string }>;
  searchParams: Promise<{ program?: string; season?: string }>;
}) {
  const { eventId, number } = await props.params;
  const { program, season } = await props.searchParams;
  return (
    <AppShell maxWidth="app" bare>
      <SchoolTeamView
        eventId={Number(eventId)}
        number={decodeURIComponent(number).toUpperCase()}
        program={(program ?? "V5RC").toUpperCase()}
        seasonId={season ? Number(season) : null}
      />
    </AppShell>
  );
}
