import { defineConfig, devices } from "@playwright/test";

const porta = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${porta}`;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Mock mode: the flows run on the challenge data, with no backend.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run start:standalone",
        url: `${baseURL}/health`,
        reuseExistingServer: true,
        timeout: 120_000,
        env: { FRONTEND_DATA_MODE: "mock", PORT: String(porta), HOSTNAME: "127.0.0.1" },
      },
});
