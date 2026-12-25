import { NextResponse } from "next/server";
import { getModelName, isAiConfigured } from "@/lib/ai/provider";
import { MAX_UPLOAD_MB } from "@/lib/security";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    aiConfigured: isAiConfigured(),
    model: isAiConfigured() ? getModelName() : null,
    maxUploadMb: MAX_UPLOAD_MB,
  });
}
