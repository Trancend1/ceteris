import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const MOCK_API_PORT = 3199;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1, // the mock API keeps session state
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node e2e/mock-api.mjs",
      url: `http://127.0.0.1:${MOCK_API_PORT}/v1/health`,
      env: { MOCK_API_PORT: String(MOCK_API_PORT) },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `pnpm exec next dev -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      env: {
        CETERIS_API_URL: `http://127.0.0.1:${MOCK_API_PORT}`,
        CETERIS_TEST_ROUTES: "1",
        CETERIS_INSECURE_COOKIE: "1",
      },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
