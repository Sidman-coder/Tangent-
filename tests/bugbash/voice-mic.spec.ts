import { test, expect, hasSession, storageFor, closeDailyQuestion } from "./helpers";

// K26 with a working (fake) microphone: Chromium's test tone has no words, so
// the recording is uploaded (no live token) and the student is told so.
test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } });
const VOICE_MESSAGES = /can't use your microphone|No microphone found|didn't catch any words|Voice isn't working|Couldn't catch that/;
test.describe("voice UI, fake mic", () => {
  test.skip(!hasSession("A"), "no session file for A");
  test.use({ storageState: storageFor("A"), permissions: ["microphone"] });
  test("a recording with no words falls back to upload and says so", async ({ page }) => {
    const bad: string[] = [];
    page.on("response", (r) => {
      if (r.url().includes("/api/voice") && r.status() >= 500) bad.push(`${r.status()} ${r.url()}`);
    });
    await closeDailyQuestion(page);
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Say it" }).first().click();
    await page.waitForTimeout(2500);
    // The mic button animates while listening, so it never "settles".
    await page.getByRole("button", { name: "Stop and send" }).first().click({ force: true });
    await expect(page.getByText(VOICE_MESSAGES).first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: `docs/bugbash/raw/k26-fake-mic-${test.info().project.name}.png` });
    expect(bad).toEqual([]);
  });
});
