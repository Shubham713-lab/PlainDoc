import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AiConfigError, isAiConfigured, simplifyDocumentWithAI } from "@/lib/ai/provider";
import { getSampleById } from "@/lib/samples";
import { checkRateLimit } from "@/lib/security";
import { OUTPUT_LANGUAGES, SIMPLIFICATION_MODES } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const SimplifyRequestSchema = z.object({
  title: z.string().min(1).max(300),
  mimeType: z.string().default("text/plain"),
  extractedText: z.string().optional(),
  binaryBase64: z.string().optional(),
  sampleId: z.string().optional(),
  mode: z.enum(["eli5", "plain", "executive", "study"]).default("plain"),
  language: z.enum(OUTPUT_LANGUAGES).default("English"),
});

export async function POST(req: NextRequest) {
  const clientKey = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local").trim();
  const rate = checkRateLimit(`simplify:${clientKey}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit reached. Please wait a moment before simplifying again." },
      { status: 429 }
    );
  }

  try {
    const raw = await req.json();
    const input = SimplifyRequestSchema.parse(raw);

    // If this is a built-in sample and no live AI key is configured (or English default), serve instant preview
    if (input.sampleId && !isAiConfigured()) {
      const sample = getSampleById(input.sampleId);
      if (sample) {
        return NextResponse.json({
          output: sample.precomputed[input.mode],
          isSamplePreview: true,
          modeLabel: SIMPLIFICATION_MODES.find((m) => m.id === input.mode)?.fullLabel,
        });
      }
    }

    if (!input.extractedText?.trim() && !input.binaryBase64) {
      return NextResponse.json(
        { error: "Document content is missing. Please re-upload your document." },
        { status: 400 }
      );
    }

    const output = await simplifyDocumentWithAI({
      document: {
        title: input.title,
        mimeType: input.mimeType,
        extractedText: input.extractedText,
        binaryBase64: input.binaryBase64,
      },
      mode: input.mode,
      language: input.language,
    });

    return NextResponse.json({
      output,
      isSamplePreview: false,
    });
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
      return NextResponse.json({ error: "Invalid request parameters." }, { status: 400 });
    }
    const message = err instanceof Error ? err.message : "Failed to simplify document.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
