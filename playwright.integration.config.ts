import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/integration", fullyParallel: false, workers: 1, retries: 0,
  outputDir: ".integration/results",
  timeout: 120_000, expect: { timeout: 30_000 }, reporter: "list",
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3101", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
