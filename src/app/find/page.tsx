import { AppShell } from "@/components/AppShell";
import { FindTeamView } from "@/components/school/FindTeamView";

export default function FindTeamPage() {
  return (
    <AppShell maxWidth="app" bare>
      <FindTeamView />
    </AppShell>
  );
}
