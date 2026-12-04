// Round 8: a first reply keeps to the days and hours the student just named.
import * as nodeModule from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

type Resolve = (specifier: string, context: unknown, next: (s: string, c: unknown) => unknown) => unknown;
(nodeModule as unknown as { registerHooks: (h: { resolve: Resolve }) => void }).registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      try { return next(`${specifier}.ts`, context); } catch { /* fall through */ }
    }
    return next(specifier, context);
  },
});

void (import("./limits") as Promise<typeof import("./limits")>).then(({ limitsNote, keepLimits }) => {
  const BIO = ["Help me study for my biology final. I'm only free weekdays after 4"];

  test("live check: 'weekdays only' never gets 'weekends are probably free'", () => {
    // The reply from docs/tangent/round8/live/first-run/weekdays.md.
    const reply = "Biology final, weekdays after 4 only. Got it.\n\n- Keep sessions focused. Two solid hours beats four tired ones.\n\nWeekends are probably free for catching up if weekdays run short, but I'll hold off on assuming that until you tell me more.";
    const kept = keepLimits(reply, BIO);
    assert.doesNotMatch(kept, /weekends/i);
    assert.equal(kept, "Biology final, weekdays after 4 only. Got it.\n\n- Keep sessions focused. Two solid hours beats four tired ones.");
  });

  test("other offers outside the limits go too", () => {
    for (const bad of ["Save Saturday for a full practice test.", "Do an hour on Sunday.", "- Start at 3:30 PM with flashcards.", "Try 7 AM before school.", "Mornings are good for recall.", "If you can, add a weekend session."])
      assert.equal(keepLimits(`Start with genetics.\n${bad}`, BIO), "Start with genetics.", bad);
  });

  test("a line that respects the limits, or names an event, stays", () => {
    for (const good of ["I'll keep weekends free.", "No weekends, then.", "Weekends are off the table.", "Since weekends don't work, weekdays carry it.", "Aim for 4:30 PM on Tuesday.", "5 to 6 PM is plenty.", "The final is on Saturday.", "Because your exam's Saturday, Friday is a light day.", "School ends at 3 PM, so you get a break first.", "We'll stick to weekdays after 4."])
      assert.equal(keepLimits(good, BIO), good, good);
  });

  test("no limits named: nothing changes and no note", () => {
    const reply = "Weekends are great for long sessions. Start at 9 AM.";
    assert.equal(keepLimits(reply, ["help me study for bio"]), reply);
    assert.equal(limitsNote(["help me study for bio"]), "");
  });

  test("other ways to say it: not on weekends, only weekends, nothing after 9pm", () => {
    assert.equal(keepLimits("Go over notes. Use Sunday for review.", ["I want to learn guitar, not on weekends"]), "Go over notes.");
    assert.equal(keepLimits("Go over notes. Try 20 minutes on Tuesday.", ["I'm only free on weekends"]), "Go over notes.");
    assert.equal(keepLimits("Go over notes. Try 10:30 PM once the house is quiet.", ["help me with my essay, nothing after 9pm"]), "Go over notes.");
  });

  test("a day they later offer, or ask about, is open again", () => {
    const line = "Saturday works for a long block.";
    assert.equal(keepLimits(line, [...BIO, "Saturday works too"]), line);
    assert.equal(keepLimits(line, [...BIO, "what about Saturday?"]), line);
    assert.equal(keepLimits(`Start small. ${line}`, [...BIO, "sounds good"]), "Start small.");
  });

  test("days added to an 'only', and a short session, are not ruled out", () => {
    const bake = "Split the helpers around weekends and Wednesday lunch.";
    for (const own of ["i'm only free on weekends, and wednesday lunch when we meet", "I'm only free on weekends, plus lunch on Wednesdays when we meet."])
      assert.equal(keepLimits(bake, [own]), bake, own);
    assert.equal(keepLimits(`${bake} Use Tuesday for flyers.`, ["I'm only free on weekends, plus lunch on Wednesdays when we meet."]), bake);
    const frq = "Weekends get longer timed FRQ sets.";
    assert.equal(keepLimits(frq, ["Probably about 2 hours on weekends. Weeknights I can only do like 45 minutes."]), frq);
  });

  test("a reply is never emptied", () => {
    assert.equal(keepLimits("Use Saturday.", BIO), "Use Saturday.");
  });

  test("the prompt is told the limits in words", () => {
    const note = limitsNote(BIO);
    assert.match(note, /weekdays/);
    assert.match(note, /4:00 PM/);
    assert.match(note, /never suggest/i);
    assert.match(limitsNote(["help me with my essay, nothing after 9pm"]), /9:00 PM/);
  });

  test("the talk reply uses both", () => {
    const src = readFileSync(new URL("../chat-reply.ts", import.meta.url), "utf8");
    assert.match(src, /limitsNote\(/);
    assert.match(src, /keepLimits\(/);
  });
});
