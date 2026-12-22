import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  // Registration is handled by PwaRegistration so legacy workers can be
  // removed safely before the generated Workbox worker is installed.
  register: false,
  // When a page cannot be reached, show the locally precached offline shell.
  // Do not cache authenticated API responses or transaction mutations.
  fallbacks: {
    document: "/~offline",
  },
  workboxOptions: {
    cleanupOutdatedCaches: true,
    clientsClaim: true,
    skipWaiting: true,
  },
});

const nextConfig: NextConfig = {
  turbopack: {},
};

export default withPWA(nextConfig);
