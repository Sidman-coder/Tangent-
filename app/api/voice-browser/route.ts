import { NextResponse } from "next/server";
import { transcribeAudio } from "@/lib/deepgram";
import { handleVoiceText } from "@/lib/voice-handler";
import { withUser } from "@/lib/request-context";
import { VOICE_NO_WORDS, voiceFailure } from "@/lib/voice-errors";
import { TANGENT_PIPELINE_V2 } from "@/lib/pipeline/flags";
import { handleRequest } from "@/lib/pipeline/intake";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Browser voice path runs the same tool loop.
export const maxDuration = 60;

export const POST = withUser(async (req: Request) => {
  try {
    const formData = await req.formData();
    const audioFile = formData.get("audio") as File | null;
    if (!audioFile) {
      return NextResponse.json({ ok: false, error: "Missing audio file" }, { status: 400 });
    }

    const arrayBuffer = await audioFile.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const mimeType = audioFile.type || "audio/webm";

    console.log("[api/voice-browser] Received audio:", buffer.length, "bytes,", mimeType);

    const text = await transcribeAudio(buffer, mimeType);

    if (!text) {
      return NextResponse.json({ ok: false, code: "no_words", error: VOICE_NO_WORDS }, { status: 422 });
    }

    // Browser capture only transcribes: the text goes back into an editable
    // input so the student can fix mishearings before anything is submitted.
    if (formData.get("mode") === "transcribe") {
      return NextResponse.json({ ok: true, text });
    }

    // Pipeline V2: the same intake and preview as typed chat (the browser has a
    // screen). Flag off: acts directly, as before.
    if (TANGENT_PIPELINE_V2) {
      return NextResponse.json({ ...(await handleRequest([{ role: "user", content: text }], { source: "voice" })), text });
    }
    return handleVoiceText(text);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    console.error("[api/voice-browser] Error:", message);
    // Bug bash K26: the student gets a way forward, never Deepgram's raw text.
    const { status, code, error } = voiceFailure(message);
    return NextResponse.json({ ok: false, code, error }, { status });
  }
});
