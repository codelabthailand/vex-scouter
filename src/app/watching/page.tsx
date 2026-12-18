import { AppShell } from "@/components/AppShell";
import { FavoritesView } from "@/components/school/FavoritesView";

export const dynamic = "force-dynamic";

export default function WatchingPage() {
  return (
    <AppShell maxWidth="app" bare>
      <FavoritesView />
    </AppShell>
  );
}
