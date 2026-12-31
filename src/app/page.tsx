import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import { MyTeamsView } from "@/components/school/MyTeamsView";
import { manifestHref, readTeamLink, teamLinkQuery } from "@/lib/team-link";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Opened with teams in the address → the manifest carries them from the first byte (iPhone home-screen app). */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) if (typeof v === "string") qs.set(k, v);
  return { manifest: manifestHref(teamLinkQuery(readTeamLink(qs).teams)) };
}

export default function HomePage() {
  return (
    <AppShell maxWidth="app" bare>
      <MyTeamsView />
    </AppShell>
  );
}
