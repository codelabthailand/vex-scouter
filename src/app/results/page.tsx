import { AppShell } from "@/components/AppShell";
import { ResultsView } from "@/components/school/ResultsView";

export default async function ResultsPage(props: { searchParams: Promise<{ team?: string }> }) {
  const { team } = await props.searchParams;
  return (
    <AppShell maxWidth="app" bare>
      <ResultsView team={team?.toUpperCase() ?? null} />
    </AppShell>
  );
}
