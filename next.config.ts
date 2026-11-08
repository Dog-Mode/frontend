import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone server for the container image (Dockerfile copies .next/standalone).
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  // Dev only: lets the e2e browser on 127.0.0.1 load HMR resources.
  allowedDevOrigins: ["127.0.0.1"],
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
