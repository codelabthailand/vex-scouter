import { readTeamLink, teamLinkQuery } from "@/lib/team-link";

/**
 * PWA manifest — opens on "My teams". ?iq=…&v5=… puts the followed teams into
 * start_url, so the app added to an iPhone home screen (own storage, empty)
 * starts with the same teams. `id` stays the old start_url: same app for
 * phones that installed it before.
 */
export function GET(req: Request) {
  const query = teamLinkQuery(readTeamLink(new URL(req.url).searchParams).teams);
  return Response.json(
    {
      id: "/monitor",
      name: "VEX Hub",
      short_name: "VEX Hub",
      description: "Live monitor for VEX teams — next match, queue, scores and alerts.",
      start_url: query ? `/?start=1&${query}` : "/",
      scope: "/",
      display: "standalone",
      orientation: "portrait",
      background_color: "#f5f1ef",
      theme_color: "#d73428",
      icons: [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "content-type": "application/manifest+json" } },
  );
}
