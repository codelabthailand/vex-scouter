import { AppShell } from "@/components/AppShell";
import { SchoolEventView } from "@/components/school/SchoolEventView";

export const dynamic = "force-dynamic";

export default async function SchoolEventPage(props: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ team?: string; mine?: string }>;
}) {
  const { eventId } = await props.params;
  const { team, mine } = await props.searchParams;
  return (
    <AppShell maxWidth="app" bare>
      <SchoolEventView eventId={Number(eventId)} team={team?.toUpperCase() ?? null} mine={mine === "1"} />
    </AppShell>
  );
}
