import { AppShell } from "@/components/AppShell";
import { AgeCheckScreen } from "@/components/AgeCheckScreen";

export default function AgeCheckPage() {
  return (
    <AppShell maxWidth="app" bare>
      <AgeCheckScreen />
    </AppShell>
  );
}
