import { AppShell } from "@/components/AppShell";
import { WelcomeView } from "@/components/school/WelcomeView";

export default function WelcomePage() {
  return (
    <AppShell maxWidth="app" bare>
      <WelcomeView />
    </AppShell>
  );
}
