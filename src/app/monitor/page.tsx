import { AppShell } from "@/components/AppShell";
import { SchoolEventsView } from "@/components/school/SchoolEventsView";

export const dynamic = "force-dynamic";

export default function SchoolPage() {
  return (
    <AppShell maxWidth="app" bare>
      <SchoolEventsView />
    </AppShell>
  );
}
