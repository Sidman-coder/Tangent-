// Run with `npm test`.
import * as nodeModule from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

type Resolve = (specifier: string, context: unknown, next: (s: string, c: unknown) => unknown) => unknown;
(nodeModule as unknown as { registerHooks: (h: { resolve: Resolve }) => void }).registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      try {
        return next(`${specifier}.ts`, context);
      } catch {
        /* fall through */
      }
    }
    return next(specifier, context);
  },
});

// Bug bash K26: voice failures read as a way forward, never a raw Deepgram error.
void (import("./voice-errors") as Promise<typeof import("./voice-errors")>).then(
  ({ voiceFailure, micErrorMessage, uploadErrorMessage, VOICE_UNAVAILABLE, VOICE_NO_WORDS, VOICE_FAILED, MIC_BLOCKED, MIC_MISSING }) => {
    test("K26: a refused or missing key is 'voice unavailable', anything else retryable", () => {
      assert.deepEqual(voiceFailure('Deepgram transcription failed: 403 {"err_code":"FORBIDDEN"}'), { status: 503, code: "voice_unavailable", error: VOICE_UNAVAILABLE });
      assert.equal(voiceFailure("Deepgram transcription failed: 401 bad key").code, "voice_unavailable");
      assert.equal(voiceFailure("Voice capture isn't set up yet — DEEPGRAM_API_KEY is missing from .env.local.").status, 503);
      assert.deepEqual(voiceFailure("Deepgram transcription failed: 500 oops"), { status: 502, code: "voice_failed", error: VOICE_FAILED });
      assert.equal(voiceFailure("fetch failed").status, 502);
    });
    test("K26: the student never sees a status code, key name or file name", () => {
      assert.equal(uploadErrorMessage(422, "Could not transcribe audio"), VOICE_NO_WORDS);
      assert.equal(uploadErrorMessage(503, VOICE_UNAVAILABLE), VOICE_UNAVAILABLE);
      assert.equal(uploadErrorMessage(500, "Deepgram transcription failed: 403 {}"), VOICE_FAILED);
      assert.equal(uploadErrorMessage(500, "DEEPGRAM_API_KEY is missing from .env.local"), VOICE_FAILED);
      assert.equal(uploadErrorMessage(500, undefined), VOICE_FAILED);
      assert.equal(uploadErrorMessage(400, "Missing audio file"), "Missing audio file");
    });
    test("K26: a blocked or missing mic says what to do", () => {
      assert.equal(micErrorMessage(Object.assign(new Error("Permission denied"), { name: "NotAllowedError" })), MIC_BLOCKED);
      assert.equal(micErrorMessage(Object.assign(new Error("Requested device not found"), { name: "NotFoundError" })), MIC_MISSING);
      assert.equal(micErrorMessage(new Error("something odd")), VOICE_FAILED);
    });
  }
);
