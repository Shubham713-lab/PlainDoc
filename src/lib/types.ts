import { z } from "zod";

export const SIMPLIFICATION_MODES = [
  {
    id: "eli5",
    label: "ELI5",
    fullLabel: "Explain Like I'm 10",
    description: "Everyday analogies, zero jargon, short easy sentences.",
  },
  {
    id: "plain",
    label: "Plain English",
    fullLabel: "Plain English",
    description: "Clear, faithful rewrite keeping every important fact.",
  },
  {
    id: "executive",
    label: "Executive",
    fullLabel: "Executive Summary",
    description: "Bottom line first, key numbers, decisions, and risks.",
  },
  {
    id: "study",
    label: "Study Notes",
    fullLabel: "Student Study Notes",
    description: "Structured concepts, definitions, and memory hooks.",
  },
] as const;

export type SimplificationMode = (typeof SIMPLIFICATION_MODES)[number]["id"];

export const OUTPUT_LANGUAGES = [
  "English",
  "Hindi",
  "Spanish",
  "French",
  "German",
  "Portuguese",
  "Japanese",
  "Chinese (Simplified)",
  "Arabic",
  "Korean",
] as const;

export type OutputLanguage = (typeof OUTPUT_LANGUAGES)[number];

export const DOC_CATEGORIES = [
  "legal",
  "medical",
  "research",
  "financial",
  "policy",
  "technical",
  "general",
] as const;

export type DocCategory = (typeof DOC_CATEGORIES)[number];

export const SectionBreakdownSchema = z.object({
  title: z.string(),
  reference: z.string().describe("Page number or section heading, e.g. 'Page 2' or 'Section 3.1'"),
  originalSnippet: z.string().optional().describe("Short excerpt of original text if helpful"),
  simplified: z.string().describe("Plain-language explanation of this section"),
  keyPoints: z.array(z.string()).default([]),
});

export const ActionItemSchema = z.object({
  task: z.string(),
  dueDateOrTiming: z.string().optional(),
  owner: z.string().optional(),
  priority: z.enum(["high", "medium", "low"]).default("medium"),
  reference: z.string().optional(),
});

export const RiskFlagSchema = z.object({
  title: z.string(),
  explanation: z.string(),
  severity: z.enum(["high", "medium", "low"]).default("medium"),
  reference: z.string().optional(),
});

export const GlossaryTermSchema = z.object({
  term: z.string(),
  definition: z.string(),
  analogy: z.string().optional(),
});

export type GlossaryTerm = z.infer<typeof GlossaryTermSchema>;

export const KeyMetricSchema = z.object({
  label: z.string(),
  value: z.string(),
  context: z.string().optional(),
});

export const SimplifiedOutputSchema = z.object({
  detectedCategory: z.enum(DOC_CATEGORIES).default("general"),
  categoryLabel: z.string().describe("Human-friendly label, e.g. 'Rental Lease Agreement'"),
  readingDifficultyOriginal: z.enum(["Simple", "Moderate", "Complex", "Very Technical"]).default("Complex"),
  estimatedReadMinutesSaved: z.number().min(0).max(240).default(5),
  tldr: z.string().describe("A clear 1-2 sentence bottom-line summary"),
  takeaways: z.array(z.string()).min(1).max(10),
  sections: z.array(SectionBreakdownSchema).min(1),
  actionItems: z.array(ActionItemSchema).default([]),
  risks: z.array(RiskFlagSchema).default([]),
  glossary: z.array(GlossaryTermSchema).default([]),
  keyMetrics: z.array(KeyMetricSchema).default([]),
  questionsToAsk: z.array(z.string()).default([]),
  disclaimer: z.string().optional(),
});

export type SimplifiedOutput = z.infer<typeof SimplifiedOutputSchema>;

export interface IngestedDocument {
  id: string;
  title: string;
  sourceType: "file" | "text" | "url" | "sample";
  mimeType: string;
  fileName?: string;
  fileSizeBytes?: number;
  pageCount?: number;
  wordCount: number;
  extractedText: string;
  /** Base64 payload sent natively to multimodal AI for PDFs & images */
  binaryBase64?: string;
  /** Data URL for browser preview of images/PDFs */
  previewDataUrl?: string;
  url?: string;
  sampleId?: string;
  warnings?: string[];
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: string[];
  createdAt: string;
}

export interface HistoryEntry {
  document: IngestedDocument;
  simplifications: Record<string, SimplifiedOutput>; // key = `${mode}:${language}`
  activeMode: SimplificationMode;
  activeLanguage: OutputLanguage;
  chatMessages: ChatMessage[];
  isSamplePreview?: boolean;
  /** Distinguishes single-document simplifications from saved comparisons */
  entryType?: "document" | "comparison";
  comparison?: {
    titleA: string;
    titleB: string;
    result: CompareResult;
  };
  updatedAt: string;
}

export interface ApiErrorBody {
  error: string;
  code?: string;
  hint?: string;
}

export const CompareMetricSchema = z.object({
  label: z.string(),
  before: z.string(),
  after: z.string(),
  impact: z.enum(["better", "worse", "neutral"]).default("neutral"),
});

export const CompareChangeSchema = z.object({
  title: z.string(),
  category: z.enum(["added", "removed", "modified"]),
  impact: z.enum(["better", "worse", "neutral"]).default("neutral"),
  before: z.string().optional(),
  after: z.string().optional(),
  explanation: z.string(),
  reference: z.string().optional(),
});

export const CompareResultSchema = z.object({
  summary: z.string(),
  verdict: z.enum(["favorable", "neutral", "caution", "unfavorable"]).default("neutral"),
  verdictLabel: z.string(),
  changedMetrics: z.array(CompareMetricSchema).default([]),
  changes: z.array(CompareChangeSchema).min(1),
  unchangedHighlights: z.array(z.string()).default([]),
  recommendation: z.string().optional(),
  disclaimer: z.string().optional(),
});

export type CompareResult = z.infer<typeof CompareResultSchema>;

