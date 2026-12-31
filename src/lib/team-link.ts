/*
 * Links that carry the teams to follow, so nobody has to know a team number:
 *   /?iq=2999A,2999C&v5=2989A         from the CodeLab apps → added to the list
 *   /?start=1&iq=…                    start_url of the installed app → only when
 *                                     this device has no teams yet (an iPhone
 *                                     home-screen app does not share Safari's
 *                                     storage; later edits must not be undone)
 * The CodeLab apps build the same address (codelab-school-supa lib/vex/hub-link.ts).
 * Server-safe: no "use client", no window.
 */

import type { ProgramCode } from "@/lib/robotevents/programs";

const PARAMS: { key: string; program: ProgramCode }[] = [
  { key: "iq", program: "VIQRC" },
  { key: "v5", program: "V5RC" },
];
const MAX_TEAMS = 40;

export type LinkTeam = { teamNumber: string; program: ProgramCode };

export function readTeamLink(qs: URLSearchParams): { teams: LinkTeam[]; startOnly: boolean } {
  const teams = PARAMS.flatMap(({ key, program }) =>
    (qs.get(key) ?? "")
      .split(",")
      .map((n) => n.trim().toUpperCase())
      .filter((n) => /^[0-9]{1,6}[A-Z]?$/.test(n))
      .map((teamNumber) => ({ teamNumber, program })),
  ).slice(0, MAX_TEAMS);
  return { teams, startOnly: qs.get("start") === "1" };
}

/** "iq=2999A,2999C&v5=2989A" ("" without teams). */
export function teamLinkQuery(teams: { teamNumber: string; program: string }[]): string {
  return PARAMS.map(({ key, program }) => {
    const list = teams.filter((t) => t.program === program).map((t) => encodeURIComponent(t.teamNumber));
    return list.length ? `${key}=${list.join(",")}` : "";
  })
    .filter(Boolean)
    .join("&");
}

/** Drop the link's parameters from an address (after they were used). */
export function withoutTeamLink(url: URL): string {
  for (const k of ["start", "openExternalBrowser", ...PARAMS.map((p) => p.key)]) url.searchParams.delete(k);
  return url.pathname + url.search + url.hash;
}

/** Manifest address whose installed app opens with these teams. */
export function manifestHref(query: string): string {
  return query ? `/manifest.webmanifest?${query}` : "/manifest.webmanifest";
}
