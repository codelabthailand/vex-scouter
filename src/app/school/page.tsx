import { AppShell, PageHeader } from "@/components/AppShell";
import { SchoolView } from "@/components/SchoolView";
import { SCHOOL_NAME } from "@/lib/school";

export const dynamic = "force-dynamic";

export default function SchoolPage() {
  return (
    <AppShell maxWidth="5xl">
      <PageHeader
        title={`${SCHOOL_NAME} teams`}
        subtitle="Live monitor — next match, field, partners and last score for every team."
      />
      <SchoolView />
    </AppShell>
  );
}
