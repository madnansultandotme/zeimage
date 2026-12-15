import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Emits .next/standalone, a self-contained server, only when NEXT_OUTPUT=standalone (the Docker build sets it).
  // Vercel and `npm run start` use the default build output.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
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
