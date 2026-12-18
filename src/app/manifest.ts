import type { MetadataRoute } from "next";

/** PWA manifest — installable app that opens on the Monitor tab. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VEX Hub",
    short_name: "VEX Hub",
    description: "Live monitor for VEX teams — next match, queue, scores and alerts.",
    start_url: "/monitor",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
