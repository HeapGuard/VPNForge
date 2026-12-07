import { defineConfig } from "@playwright/test";

const runningServer = process.env.PLAYWRIGHT_BASE_URL;
const baseURL = runningServer ?? "http://127.0.0.1:3191";

export default defineConfig({
  testDir: "./e2e",
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
  },
});
