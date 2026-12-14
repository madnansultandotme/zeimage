import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Emits .next/standalone, a self-contained server used by the Docker image. Vercel and `next start` ignore it.
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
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
