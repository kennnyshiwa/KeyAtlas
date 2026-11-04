import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  test: {
    // Auth.js uses Next subpaths resolved by the bundler, not native Node ESM.
    server: { deps: { inline: ["next-auth"] } },
    include: ["src/**/*.test.ts"],
  },
});
