import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: { "/api": "http://localhost:5000" },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/setupTests.js",
    coverage: {
      enabled: true,
      provider: "v8",
      reporter: ["text"],
      // The critical paths: the three required components plus the logic they depend on
      include: [
        "src/components/{PropertyFilters,Pagination,PropertyCard,ErrorBoundary}.jsx",
        "src/hooks/**/*.js",
        "src/utils/**/*.js",
        "src/api/**/*.js",
      ],
      exclude: ["**/*.test.{js,jsx}"],
      thresholds: { statements: 70, lines: 70 },
    },
  },
});