import { NextResponse } from "next/server";
import { apiError } from "@/lib/api-error";
import { getBriefConfig, saveBriefConfig } from "@/lib/store";
import type { BriefConfig } from "@/lib/types";
import { withUser } from "@/lib/request-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withUser(async () => {
  return NextResponse.json({ ok: true, config: await getBriefConfig() });
});

export const POST = withUser(async (req: Request) => {
  try {
    const body = (await req.json()) as BriefConfig;
    if (!Array.isArray(body.sources) || !body.cadence || !body.deliveryTime) {
      return NextResponse.json({ ok: false, error: "Invalid brief config" }, { status: 400 });
    }
    const saved = await saveBriefConfig(body);
    return NextResponse.json({ ok: true, config: saved });
  } catch (e) {
    const { status, body } = apiError("api/brief-config", e);
    return NextResponse.json(body, { status });
  }
});
