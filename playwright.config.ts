import { defineConfig } from "@playwright/test";
import { SITE_URL } from "./tests/e2e/env.mjs";

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: "list",
  use: { baseURL: SITE_URL, trace: "retain-on-failure" },
  webServer: {
    command: "node tests/e2e/serve.mjs",
    url: `${SITE_URL}/robots.txt`,
    timeout: 600_000,
    stdout: "pipe",
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
  },
});
