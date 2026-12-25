import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AiConfigError, explainSelectionWithAI } from "@/lib/ai/provider";
import { checkRateLimit } from "@/lib/security";
import { OUTPUT_LANGUAGES } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 30;

const ExplainRequestSchema = z.object({
  documentTitle: z.string().min(1).max(300),
  selection: z.string().min(2).max(2000),
  surroundingContext: z.string().optional(),
  language: z.enum(OUTPUT_LANGUAGES).default("English"),
});

export async function POST(req: NextRequest) {
  const clientKey = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local").trim();
  const rate = checkRateLimit(`explain:${clientKey}`, 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Too many explain requests. Please wait a second." }, { status: 429 });
  }

  try {
    const input = ExplainRequestSchema.parse(await req.json());
    const result = await explainSelectionWithAI(input);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof AiConfigError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err.code,
          hint: "Add GEMINI_API_KEY to .env.local to use Highlight-to-Explain.",
        },
        { status: 503 }
      );
    }
    const message = err instanceof Error ? err.message : "Could not explain selection.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
