import { test, expect, hasSession, storageFor } from "./helpers";

// Bug bash B34: Calendar asks for short labels in the background on every
// visit. When the AI can't answer (the key's spend limit, a student's own
// budget), the route answered 502, so every Calendar visit logged a console
// error for a label the student never asked for. It now answers 200 with no
// labels and the page keeps the full titles. Request only, no browser; the AI
// call it makes is one small batch (counted in docs/bugbash/AI-SPEND.md).
test.describe("short titles", () => {
  test.beforeEach(({ }, info) => test.skip(info.project.name !== "laptop-light", "one project is enough"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });

  test("B34: a failed label batch is not an error response", async ({ request }) => {
    const r = await request.post("/api/short-titles", {
      data: { items: [{ id: "0", title: "1.14a Les relations personnelles PBA Summative Assessment" }] },
    });
    const body = (await r.json()) as { ok?: boolean; labels?: Record<string, string> };
    console.log(`short-titles: ${r.status()} ${JSON.stringify(body)}`);
    expect(r.status()).toBe(200);
    expect(typeof body.labels).toBe("object");
  });
});
