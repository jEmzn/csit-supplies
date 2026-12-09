import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev only: lets a second tab on 127.0.0.1 load dev assets, so two accounts can be tested side by side.
  allowedDevOrigins: ["127.0.0.1"],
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
