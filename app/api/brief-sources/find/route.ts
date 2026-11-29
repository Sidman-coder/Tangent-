import { NextResponse } from "next/server";
import { apiError } from "@/lib/api-error";
import { findSuggestedSources } from "@/lib/brief-sources";
import { withUser } from "@/lib/request-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Fetches and classifies candidate feeds.
export const maxDuration = 60;

export const POST = withUser(async (req: Request) => {
  try {
    const body = (await req.json()) as { query?: string };
    if (!body.query || !body.query.trim()) {
      return NextResponse.json({ ok: false, error: "Missing query" }, { status: 400 });
    }
    const suggestions = await findSuggestedSources(body.query);
    return NextResponse.json({ ok: true, suggestions });
  } catch (e) {
    const { status, body } = apiError("api/brief-sources/find", e);
    return NextResponse.json(body, { status });
  }
});
