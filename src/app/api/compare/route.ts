import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AiConfigError, compareDocumentsWithAI, isAiConfigured } from "@/lib/ai/provider";
import { SAMPLE_COMPARISON } from "@/lib/samples";
import { checkRateLimit } from "@/lib/security";
import { OUTPUT_LANGUAGES } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const DocInputSchema = z.object({
  title: z.string().min(1).max(300),
  mimeType: z.string().default("text/plain"),
  extractedText: z.string().optional(),
  binaryBase64: z.string().optional(),
});

const CompareRequestSchema = z.object({
  docA: DocInputSchema,
  docB: DocInputSchema,
  language: z.enum(OUTPUT_LANGUAGES).default("English"),
  sampleId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const clientKey = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local").trim();
  const rate = checkRateLimit(`compare:${clientKey}`, 15, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit reached. Please wait a moment before comparing again." },
      { status: 429 }
    );
  }

  try {
    const input = CompareRequestSchema.parse(await req.json());

    if (input.sampleId === SAMPLE_COMPARISON.id && !isAiConfigured()) {
      return NextResponse.json({
        result: SAMPLE_COMPARISON.result,
        isSamplePreview: true,
      });
    }

    const result = await compareDocumentsWithAI({
      docA: input.docA,
      docB: input.docB,
      language: input.language,
    });

    return NextResponse.json({ result, isSamplePreview: false });
  } catch (err) {
    if (err instanceof AiConfigError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err.code,
          hint: "Add GEMINI_API_KEY=your_key to .env.local and restart the dev server.",
        },
        { status: 503 }
      );
    }
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Please attach two valid documents to compare." }, { status: 400 });
    }
    const message = err instanceof Error ? err.message : "Failed to compare documents.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
