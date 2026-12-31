import { AppShell } from "@/components/AppShell";
import { PickTeamsView } from "@/components/school/PickTeamsView";

export default function PickTeamsPage() {
  return (
    <AppShell maxWidth="app" bare>
      <PickTeamsView />
    </AppShell>
  );
}
