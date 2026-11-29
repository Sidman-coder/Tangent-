// Bug bash K26: what a student reads when voice can't work. Never a raw
// Deepgram status, a key name or a file name; always a way forward (type it).
// Pure; safe on the server and in the client.

export const VOICE_UNAVAILABLE = "Voice isn't working right now. Type it instead.";
export const VOICE_NO_WORDS = "I didn't catch any words. Try again, or type it.";
export const VOICE_FAILED = "Couldn't catch that. Try again, or type it.";
export const MIC_BLOCKED = "Tangent can't use your microphone. Allow it in your browser's site settings, or type instead.";
export const MIC_MISSING = "No microphone found. Type it instead.";

export type VoiceFailure = { status: number; code: "voice_unavailable" | "voice_failed"; error: string };

/** The upload route's answer for a transcription error. A missing key or a key
 *  Deepgram refuses (401/403) is "voice unavailable" (503); anything else is a
 *  retryable failure (502). The raw text stays in the server log. */
export function voiceFailure(raw: string): VoiceFailure {
  if (/DEEPGRAM_API_KEY|\b(?:401|403)\b/.test(raw)) return { status: 503, code: "voice_unavailable", error: VOICE_UNAVAILABLE };
  return { status: 502, code: "voice_failed", error: VOICE_FAILED };
}

/** A browser error from getUserMedia or MediaRecorder, as a student reads it. */
export function micErrorMessage(e: unknown): string {
  const name = e && typeof e === "object" && "name" in e ? String((e as { name: unknown }).name) : "";
  const message = e instanceof Error ? e.message : "";
  if (/NotAllowed|Security|PermissionDenied/i.test(name) || /permission|denied|not allowed/i.test(message)) return MIC_BLOCKED;
  if (/NotFound|DevicesNotFound|Overconstrained/i.test(name) || /requested device not found/i.test(message)) return MIC_MISSING;
  return VOICE_FAILED;
}

/** The message for an upload answer the route sent back. */
export function uploadErrorMessage(status: number, error: string | undefined): string {
  if (status === 422) return VOICE_NO_WORDS;
  if (status === 503) return VOICE_UNAVAILABLE;
  // Older servers sent the raw Deepgram text; never show it.
  if (!error || /deepgram|DEEPGRAM|\.env|\b\d{3}\b/.test(error)) return VOICE_FAILED;
  return error;
}
