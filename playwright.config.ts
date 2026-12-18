import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against the app wired to a LOCAL Supabase stack
 * (`npx supabase start`). See e2e/README.md for how to run them.
 *
 * Set E2E_BASE_URL to test an app you already started; otherwise Playwright
 * runs `npm run start` (a production build must exist: `npm run build`).
 */
const PORT = Number(process.env.E2E_PORT ?? 3001);
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  // Tests share one local database, so keep them in a single worker.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // E2E_BROWSER_CHANNEL=chrome uses an installed Chrome instead of
        // Playwright's own download (for machines that can't fetch it).
        ...(process.env.E2E_BROWSER_CHANNEL ? { channel: process.env.E2E_BROWSER_CHANNEL } : {}),
      },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run start -- --port ${PORT}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
