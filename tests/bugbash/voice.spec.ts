import { test, expect, hasSession, storageFor, closeDailyQuestion } from "./helpers";

// Bug bash K26: what the voice routes answer. Logs status codes and the
// error shape only, never a token.
test.describe("voice routes", () => {
  test.skip(!hasSession("A"), "no session file for A");
  test.use({ storageState: storageFor("A") });
  test("voice-token and voice-browser answer", async ({ page }) => {
    const tok = await page.request.post("/api/voice-token");
    const t = await tok.json();
    console.log("voice-token", tok.status(), "ok:", t.ok, "error:", t.error ?? "-", "hasToken:", Boolean(t.token));
    // One second of silence as a tiny WAV: the prerecorded path answers 422 (no words) when the key works.
    const rate = 8000, n = rate;
    const buf = Buffer.alloc(44 + n * 2);
    buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVE", 8); buf.write("fmt ", 12);
    buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24);
    buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
    const up = await page.request.post("/api/voice-browser", { multipart: { audio: { name: "r.wav", mimeType: "audio/wav", buffer: buf }, mode: "transcribe" } });
    const u = await up.json();
    console.log("voice-browser", up.status(), "ok:", u.ok, "error:", String(u.error ?? "-").slice(0, 120));
    // K26: no live token is a normal answer (no 502 in the console), and
    // silence says "no words" in plain words, never Deepgram's text.
    expect(tok.status()).toBe(200);
    if (!t.ok) expect(String(t.error)).not.toMatch(/deepgram|\b\d{3}\b/i);
    expect([200, 422]).toContain(up.status());
    if (up.status() === 422) expect(u.error).toBe("I didn't catch any words. Try again, or type it.");
  });
});

// K26 in the UI: the Add box's mic. A blocked mic and a recording with no
// words each say what to do, the box stays typeable, and no 502 is logged.
const VOICE_MESSAGES = /can't use your microphone|No microphone found|didn't catch any words|Voice isn't working|Couldn't catch that/;
test.describe("voice UI, mic blocked", () => {
  test.skip(!hasSession("A"), "no session file for A");
  test.use({ storageState: storageFor("A") });
  test("a blocked mic says what to do", async ({ page }) => {
    await closeDailyQuestion(page);
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Say it" }).first().click();
    await expect(page.getByText(VOICE_MESSAGES).first()).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: `docs/bugbash/raw/k26-mic-blocked-${test.info().project.name}.png` });
  });
});
