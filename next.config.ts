import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  serverExternalPackages: ["better-sqlite3"],
  // Dev on 127.0.0.1 (localhost cookies from other apps hit HTTP 431).
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
