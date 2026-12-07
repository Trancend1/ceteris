import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const MOCK_API_PORT = 3199;

/**
 * The suite runs against a production build (`next build`, then the standalone server the Docker
 * image runs; W-04, Q-06), with the mock `/v1` API in `e2e/mock-api.mjs`. Set `E2E_SKIP_BUILD=1`
 * to reuse a `.next` build made just before (CI runs `pnpm build` as its own step).
 */
const build = process.env.E2E_SKIP_BUILD === "1" ? "" : "pnpm exec next build && ";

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
      command: `${build}node e2e/start-standalone.mjs ${PORT}`,
      url: `http://localhost:${PORT}/masuk`,
      env: {
        CETERIS_API_URL: `http://127.0.0.1:${MOCK_API_PORT}`,
        CETERIS_TEST_ROUTES: "1",
        CETERIS_INSECURE_COOKIE: "1",
      },
      reuseExistingServer: !process.env.CI,
      timeout: 600_000,
    },
  ],
});
