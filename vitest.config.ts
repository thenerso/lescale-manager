import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { environment: "node", fileParallelism: false, testTimeout: 30000, env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://postgres@localhost:5432/lescale_test", AUTH_SECRET: "test-secret-test-secret-test-secret-123456" }, hookTimeout: 60000 },
});
