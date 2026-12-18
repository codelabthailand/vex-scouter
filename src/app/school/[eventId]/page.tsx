import { AppShell } from "@/components/AppShell";
import { SchoolEventView } from "@/components/school/SchoolEventView";

export const dynamic = "force-dynamic";

export default async function SchoolEventPage(props: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ team?: string }>;
}) {
  const { eventId } = await props.params;
  const { team } = await props.searchParams;
  return (
    <AppShell maxWidth="app" bare>
      <SchoolEventView eventId={Number(eventId)} team={team?.toUpperCase() ?? null} />
    </AppShell>
  );
}
