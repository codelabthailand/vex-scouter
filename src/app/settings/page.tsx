import { AppShell } from "@/components/AppShell";
import { SchoolSettingsView } from "@/components/school/SchoolSettingsView";

export default function SchoolSettingsPage() {
  return (
    <AppShell maxWidth="app" bare>
      <SchoolSettingsView />
    </AppShell>
  );
}
