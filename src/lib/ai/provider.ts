import { GoogleGenAI, Type, type Schema } from "@google/genai";
import {
  CompareResultSchema,
  SimplifiedOutputSchema,
  type ChatMessage,
  type CompareResult,
  type OutputLanguage,
  type SimplificationMode,
  type SimplifiedOutput,
} from "../types";
import {
  buildChatSystemPrompt,
  buildCompareSystemPrompt,
  buildExplainSystemPrompt,
  buildSimplifySystemPrompt,
  buildSimplifyUserPrompt,
} from "./prompts";

export class AiConfigError extends Error {
  code = "MISSING_API_KEY";
  constructor(message = "GEMINI_API_KEY is not configured yet.") {
    super(message);
    this.name = "AiConfigError";
  }
}

export function getGeminiApiKey(): string | undefined {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || undefined;
}

export function isAiConfigured(): boolean {
  return Boolean(getGeminiApiKey());
}

export function getModelName(): string {
  return process.env.GEMINI_MODEL || "gemini-2.5-flash";
}

function getClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new AiConfigError(
      "Live AI requires a GEMINI_API_KEY in .env.local. You can still explore the 3 built-in sample documents right now."
    );
  }
  return new GoogleGenAI({ apiKey });
}

const SIMPLIFIED_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    detectedCategory: {
      type: Type.STRING,
      enum: ["legal", "medical", "research", "financial", "policy", "technical", "general"],
    },
    categoryLabel: { type: Type.STRING },
    readingDifficultyOriginal: {
      type: Type.STRING,
      enum: ["Simple", "Moderate", "Complex", "Very Technical"],
    },
    estimatedReadMinutesSaved: { type: Type.NUMBER },
    tldr: { type: Type.STRING },
    takeaways: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          reference: { type: Type.STRING },
          originalSnippet: { type: Type.STRING },
          simplified: { type: Type.STRING },
          keyPoints: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ["title", "reference", "simplified", "keyPoints"],
      },
    },
    actionItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          task: { type: Type.STRING },
          dueDateOrTiming: { type: Type.STRING },
          owner: { type: Type.STRING },
          priority: { type: Type.STRING, enum: ["high", "medium", "low"] },
          reference: { type: Type.STRING },
        },
        required: ["task", "priority"],
      },
    },
    risks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          explanation: { type: Type.STRING },
          severity: { type: Type.STRING, enum: ["high", "medium", "low"] },
          reference: { type: Type.STRING },
        },
        required: ["title", "explanation", "severity"],
      },
    },
    glossary: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          term: { type: Type.STRING },
          definition: { type: Type.STRING },
          analogy: { type: Type.STRING },
        },
        required: ["term", "definition"],
      },
    },
    keyMetrics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          value: { type: Type.STRING },
          context: { type: Type.STRING },
        },
        required: ["label", "value"],
      },
    },
    questionsToAsk: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    disclaimer: { type: Type.STRING },
  },
  required: [
    "detectedCategory",
    "categoryLabel",
    "readingDifficultyOriginal",
    "estimatedReadMinutesSaved",
    "tldr",
    "takeaways",
    "sections",
    "actionItems",
    "risks",
    "glossary",
    "keyMetrics",
    "questionsToAsk",
  ],
};

function safeParseJson(raw: string): unknown {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  return JSON.parse(cleaned);
}

interface DocumentPayload {
  title: string;
  mimeType: string;
  extractedText?: string;
  binaryBase64?: string;
}

function buildDocumentParts(doc: DocumentPayload, promptText: string) {
  const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];
  if (doc.binaryBase64 && (doc.mimeType === "application/pdf" || doc.mimeType.startsWith("image/"))) {
    parts.push({
      inlineData: {
        data: doc.binaryBase64,
        mimeType: doc.mimeType,
      },
    });
  }
  parts.push({ text: promptText });
  return parts;
}

export async function simplifyDocumentWithAI(params: {
  document: DocumentPayload;
  mode: SimplificationMode;
  language: OutputLanguage;
}): Promise<SimplifiedOutput> {
  const ai = getClient();
  const hasBinary = Boolean(
    params.document.binaryBase64 &&
      (params.document.mimeType === "application/pdf" || params.document.mimeType.startsWith("image/"))
  );

  const userPrompt = buildSimplifyUserPrompt(
    params.document.title,
    params.document.extractedText,
    hasBinary
  );

  const response = await ai.models.generateContent({
    model: getModelName(),
    contents: [
      {
        role: "user",
        parts: buildDocumentParts(params.document, userPrompt),
      },
    ],
    config: {
      systemInstruction: buildSimplifySystemPrompt(params.mode, params.language),
      responseMimeType: "application/json",
      responseSchema: SIMPLIFIED_RESPONSE_SCHEMA,
      temperature: params.mode === "eli5" ? 0.45 : 0.25,
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error("The AI returned an empty response. Please try again.");
  }

  const parsed = safeParseJson(text);
  return SimplifiedOutputSchema.parse(parsed);
}

export async function askDocumentWithAI(params: {
  document: DocumentPayload;
  question: string;
  history: Pick<ChatMessage, "role" | "content">[];
  language: OutputLanguage;
}): Promise<{ answer: string; citations: string[] }> {
  const ai = getClient();
  const hasBinary = Boolean(
    params.document.binaryBase64 &&
      (params.document.mimeType === "application/pdf" || params.document.mimeType.startsWith("image/"))
  );

  const recentHistory = params.history
    .slice(-8)
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n");

  const prompt = `Document title: "${params.document.title}"
${
  !hasBinary && params.document.extractedText
    ? `<document_text>\n${params.document.extractedText.slice(0, 180000)}\n</document_text>`
    : "The full document is attached above."
}
${recentHistory ? `\nConversation so far:\n${recentHistory}\n` : ""}
User question: ${params.question}`;

  const response = await ai.models.generateContent({
    model: getModelName(),
    contents: [{ role: "user", parts: buildDocumentParts(params.document, prompt) }],
    config: {
      systemInstruction: buildChatSystemPrompt(params.language),
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: { type: Type.STRING },
          citations: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ["answer", "citations"],
      },
      temperature: 0.2,
    },
  });

  const parsed = safeParseJson(response.text ?? "{}") as { answer?: string; citations?: string[] };
  return {
    answer: parsed.answer?.trim() || "I couldn't find that information in this document.",
    citations: Array.isArray(parsed.citations) ? parsed.citations : [],
  };
}

export async function explainSelectionWithAI(params: {
  documentTitle: string;
  selection: string;
  surroundingContext?: string;
  language: OutputLanguage;
}): Promise<{ plainMeaning: string; analogy: string; whyItMatters: string }> {
  const ai = getClient();

  const prompt = `Document: "${params.documentTitle}"
Selected text to explain:
<selection>
${params.selection.slice(0, 2000)}
</selection>
${
  params.surroundingContext
    ? `Surrounding context:\n<context>\n${params.surroundingContext.slice(0, 4000)}\n</context>`
    : ""
}`;

  const response = await ai.models.generateContent({
    model: getModelName(),
    contents: prompt,
    config: {
      systemInstruction: buildExplainSystemPrompt(params.language),
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          plainMeaning: { type: Type.STRING },
          analogy: { type: Type.STRING },
          whyItMatters: { type: Type.STRING },
        },
        required: ["plainMeaning", "analogy", "whyItMatters"],
      },
      temperature: 0.35,
    },
  });

  const parsed = safeParseJson(response.text ?? "{}") as {
    plainMeaning?: string;
    analogy?: string;
    whyItMatters?: string;
  };
  return {
    plainMeaning: parsed.plainMeaning ?? "Could not generate an explanation.",
    analogy: parsed.analogy ?? "",
    whyItMatters: parsed.whyItMatters ?? "",
  };
}

export async function compareDocumentsWithAI(params: {
  docA: DocumentPayload;
  docB: DocumentPayload;
  language: OutputLanguage;
}): Promise<CompareResult> {
  const ai = getClient();
  const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];

  const aIsBinary = Boolean(
    params.docA.binaryBase64 &&
      (params.docA.mimeType === "application/pdf" || params.docA.mimeType.startsWith("image/"))
  );
  const bIsBinary = Boolean(
    params.docB.binaryBase64 &&
      (params.docB.mimeType === "application/pdf" || params.docB.mimeType.startsWith("image/"))
  );

  parts.push({ text: `DOCUMENT A (Original / v1): "${params.docA.title}"` });
  if (aIsBinary && params.docA.binaryBase64) {
    parts.push({ inlineData: { data: params.docA.binaryBase64, mimeType: params.docA.mimeType } });
  } else {
    parts.push({
      text: `<document_a>\n${(params.docA.extractedText ?? "").slice(0, 120000)}\n</document_a>`,
    });
  }

  parts.push({ text: `DOCUMENT B (New / v2): "${params.docB.title}"` });
  if (bIsBinary && params.docB.binaryBase64) {
    parts.push({ inlineData: { data: params.docB.binaryBase64, mimeType: params.docB.mimeType } });
  } else {
    parts.push({
      text: `<document_b>\n${(params.docB.extractedText ?? "").slice(0, 120000)}\n</document_b>`,
    });
  }

  parts.push({ text: "Compare Document A and Document B and return the structured JSON diff." });

  const response = await ai.models.generateContent({
    model: getModelName(),
    contents: [{ role: "user", parts }],
    config: {
      systemInstruction: buildCompareSystemPrompt(params.language),
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          verdict: { type: Type.STRING, enum: ["favorable", "neutral", "caution", "unfavorable"] },
          verdictLabel: { type: Type.STRING },
          changedMetrics: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                before: { type: Type.STRING },
                after: { type: Type.STRING },
                impact: { type: Type.STRING, enum: ["better", "worse", "neutral"] },
              },
              required: ["label", "before", "after", "impact"],
            },
          },
          changes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                category: { type: Type.STRING, enum: ["added", "removed", "modified"] },
                impact: { type: Type.STRING, enum: ["better", "worse", "neutral"] },
                before: { type: Type.STRING },
                after: { type: Type.STRING },
                explanation: { type: Type.STRING },
                reference: { type: Type.STRING },
              },
              required: ["title", "category", "impact", "explanation"],
            },
          },
          unchangedHighlights: { type: Type.ARRAY, items: { type: Type.STRING } },
          recommendation: { type: Type.STRING },
          disclaimer: { type: Type.STRING },
        },
        required: ["summary", "verdict", "verdictLabel", "changedMetrics", "changes", "unchangedHighlights"],
      },
      temperature: 0.2,
    },
  });

  const parsed = safeParseJson(response.text ?? "{}");
  return CompareResultSchema.parse(parsed);
}
