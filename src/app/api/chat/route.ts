import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AiConfigError, askDocumentWithAI } from "@/lib/ai/provider";
import { checkRateLimit } from "@/lib/security";
import { OUTPUT_LANGUAGES } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const ChatRequestSchema = z.object({
  title: z.string().min(1).max(300),
  mimeType: z.string().default("text/plain"),
  extractedText: z.string().optional(),
  binaryBase64: z.string().optional(),
  question: z.string().min(2).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    )
    .default([]),
  language: z.enum(OUTPUT_LANGUAGES).default("English"),
});

export async function POST(req: NextRequest) {
  const clientKey = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local").trim();
  const rate = checkRateLimit(`chat:${clientKey}`, 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many questions right now. Please pause for a moment." },
      { status: 429 }
    );
  }

  try {
    const input = ChatRequestSchema.parse(await req.json());
    const result = await askDocumentWithAI({
      document: {
        title: input.title,
        mimeType: input.mimeType,
        extractedText: input.extractedText,
        binaryBase64: input.binaryBase64,
      },
      question: input.question,
      history: input.history,
      language: input.language,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof AiConfigError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err.code,
          hint: "Add GEMINI_API_KEY to .env.local to ask custom questions about any document.",
        },
        { status: 503 }
      );
    }
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Please enter a valid question." }, { status: 400 });
    }
    const message = err instanceof Error ? err.message : "Failed to answer question.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
