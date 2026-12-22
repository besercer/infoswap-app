import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  // Serial, locally as well as in CI. Every spec talks to the same database and
  // the same login rate-limit bucket (all workers reach the app without a proxy
  // header, so they share one key), which makes parallel runs fight each other:
  // seven workers signing in at once blow the 10-per-minute login limit and the
  // shared temp directory gets removed out from under a still-running worker.
  // The whole suite takes about 20 seconds serially — not worth the flakiness.
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 1,
  workers: 1,
  reporter: "html",

  use: {
    baseURL: "http://localhost:3000",
    screenshot: "only-on-failure",
    trace: "on-first-retry",
  },

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],

  webServer: [
    {
      // Stands in for OpenAI so the Megaprompt specs run offline and for free.
      command: "node tests/e2e/openai-stub.mjs",
      url: "http://127.0.0.1:4010",
      reuseExistingServer: true,
      timeout: 10_000,
    },
    {
      command: "npm run dev",
      url: "http://localhost:3000",
      reuseExistingServer: true,
      timeout: 30_000,
      env: {
        // Nearly every spec signs in, so a full run makes ~30 login requests in a
        // couple of minutes — well past the production limit of 10 per minute.
        // They all land in the same bucket, because Playwright reaches the app
        // directly and there is no proxy header to tell the callers apart, so the
        // suite was rate-limiting itself and failing at waitForURL with no hint
        // as to why. Raised for the test server only; production keeps its 10.
        RATE_LIMIT_LOGIN_PER_MIN: "1000",
        OPENAI_API_KEY: "e2e-stub",
        OPENAI_BASE_URL: "http://127.0.0.1:4010/v1",
        RATE_LIMIT_MEGAPROMPT_PER_HOUR: "1000",
      },
    },
  ],
});
