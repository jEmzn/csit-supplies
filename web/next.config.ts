import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Client-side SPA-style app: auth lives in localStorage, so no server caching features are needed.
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
