import { AppShell } from "@/components/AppShell";
import { SchoolEventsView } from "@/components/school/SchoolEventsView";

export const dynamic = "force-dynamic";

export default async function SchoolPage(props: { searchParams: Promise<{ list?: string }> }) {
  const { list } = await props.searchParams;
  return (
    <AppShell maxWidth="app" bare>
      <SchoolEventsView list={list === "1"} />
    </AppShell>
  );
}
