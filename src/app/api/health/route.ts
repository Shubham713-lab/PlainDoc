import { NextResponse } from "next/server";
import { getModelName, isAiConfigured } from "@/lib/ai/provider";
import { MAX_UPLOAD_MB } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      service: "plaindoc",
      aiConfigured: isAiConfigured(),
      model: isAiConfigured() ? getModelName() : null,
      maxUploadMb: MAX_UPLOAD_MB,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
