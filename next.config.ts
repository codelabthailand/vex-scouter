import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  serverExternalPackages: ["better-sqlite3"],
  // Dev on 127.0.0.1 (localhost cookies from other apps hit HTTP 431).
  allowedDevOrigins: ["127.0.0.1"],
  // Monitor used to live at /school — old installs, push links and bookmarks.
  async redirects() {
    return [
      { source: "/school", destination: "/monitor", permanent: true },
      { source: "/school/:path*", destination: "/monitor/:path*", permanent: true },
    ];
  },
};

export default nextConfig;
