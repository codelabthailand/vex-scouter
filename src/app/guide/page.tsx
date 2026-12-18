import { AppShell } from "@/components/AppShell";
import { GuideView } from "@/components/school/GuideView";

export default function GuidePage() {
  return (
    <AppShell maxWidth="app" bare>
      <GuideView />
    </AppShell>
  );
}
