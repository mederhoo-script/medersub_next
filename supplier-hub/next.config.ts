import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: "standalone",
  // The parent repository has its own bun.lock and proxy.ts. Pin this app's
  // Turbopack root to this standalone service so it cannot absorb Medersub's
  // retail app files during a nested-root build.
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
