import { defineConfig } from "@playwright/test";

const runningServer = process.env.PLAYWRIGHT_BASE_URL;
const baseURL = runningServer ?? "http://127.0.0.1:3191";

export default defineConfig({
  testDir: "./e2e",
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
  },
  webServer: runningServer ? undefined : {
    command: "node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3191",
    url: baseURL,
    env: { NEXT_TELEMETRY_DISABLED: "1", DATABASE_URL: "" },
    timeout: 60_000,
  },
});
