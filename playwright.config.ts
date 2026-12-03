import { defineConfig, devices } from "@playwright/test";

// Bug-bash regression suite (tests/bugbash). Run: npm run bugbash
// BUGBASH_URL points it at a deploy (default: a local `next start`).
// Accounts are chosen per test with storageState (.auth/student-a.json,
// .auth/student-b.json); signed-out tests use no storage state.

const baseURL = process.env.BUGBASH_URL || "http://localhost:3000";

const phone = { ...devices["iPhone 13"], viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, defaultBrowserType: "chromium" as const };
const laptop = { viewport: { width: 1440, height: 900 }, hasTouch: false, isMobile: false };

export default defineConfig({
  testDir: "tests/bugbash",
  outputDir: "test-results",
  // One headless browser at a time (the PC has little memory).
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: 0,
  reporter: [["list"], ["json", { outputFile: "docs/bugbash/raw/results.json" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    timezoneId: "America/New_York",
    locale: "en-US",
  },
  projects: [
    { name: "phone-light", use: { ...phone, colorScheme: "light" } },
    { name: "phone-dark", use: { ...phone, colorScheme: "dark" } },
    { name: "laptop-light", use: { ...laptop, colorScheme: "light" } },
    { name: "laptop-dark", use: { ...laptop, colorScheme: "dark" } },
  ],
});
