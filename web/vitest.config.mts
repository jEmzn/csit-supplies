import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      include: ["src/lib/**", "src/api/client.ts", "src/api/endpoints.ts", "src/components/**", "src/features/**", "src/providers/**"],
      exclude: ["src/**/*.test.*", "src/test/**"],
      reporter: ["text-summary", "text", "html"],
    },
  },
});
