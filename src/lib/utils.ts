import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type {
  CompareResult,
  IngestedDocument,
  OutputLanguage,
  SimplifiedOutput,
  SimplificationMode,
} from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function estimateReadingMinutes(wordCount: number): number {
  return Math.max(1, Math.round(wordCount / 220));
}

export function makeSimplificationKey(mode: SimplificationMode, language: OutputLanguage): string {
  return `${mode}:${language}`;
}

export function makeId(prefix = "doc"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function buildMarkdownReport(
  doc: IngestedDocument,
  output: SimplifiedOutput,
  mode: SimplificationMode,
  language: OutputLanguage,
  options?: { checkedActions?: Record<number, boolean>; notes?: string }
): string {
  const lines: string[] = [];
  lines.push(`# ${doc.title}`);
  lines.push("");
  lines.push(`> **Type:** ${output.categoryLabel} | **Mode:** ${mode.toUpperCase()} | **Language:** ${language}`);
  lines.push("");
  lines.push("## TL;DR");
  lines.push(output.tldr);
  lines.push("");

  if (output.keyMetrics.length > 0) {
    lines.push("## Key Numbers & Facts");
    for (const m of output.keyMetrics) {
      lines.push(`- **${m.label}:** ${m.value}${m.context ? ` _(${m.context})_` : ""}`);
    }
    lines.push("");
  }

  lines.push("## Key Takeaways");
  for (const item of output.takeaways) {
    lines.push(`- ${item}`);
  }
  lines.push("");

  lines.push("## Section-by-Section Breakdown");
  for (const sec of output.sections) {
    lines.push(`### ${sec.title} (${sec.reference})`);
    lines.push(sec.simplified);
    if (sec.keyPoints.length > 0) {
      lines.push("");
      for (const kp of sec.keyPoints) {
        lines.push(`- ${kp}`);
      }
    }
    lines.push("");
  }

  if (output.actionItems.length > 0) {
    lines.push("## Action Items & Deadlines");
    output.actionItems.forEach((a, idx) => {
      const done = Boolean(options?.checkedActions?.[idx]);
      const meta = [a.priority.toUpperCase(), a.dueDateOrTiming, a.owner, a.reference]
        .filter(Boolean)
        .join(" · ");
      lines.push(`- [${done ? "x" : " "}] **${a.task}**${meta ? ` _(${meta})_` : ""}`);
    });
    lines.push("");
  }

  if (options?.notes?.trim()) {
    lines.push("## Personal Notes");
    lines.push(options.notes.trim());
    lines.push("");
  }

  if (output.risks.length > 0) {
    lines.push("## Watch-Outs & Red Flags");
    for (const r of output.risks) {
      lines.push(`- **[${r.severity.toUpperCase()}] ${r.title}:** ${r.explanation}${r.reference ? ` (${r.reference})` : ""}`);
    }
    lines.push("");
  }

  if (output.glossary.length > 0) {
    lines.push("## Jargon Glossary");
    for (const g of output.glossary) {
      lines.push(`- **${g.term}:** ${g.definition}${g.analogy ? ` _Analogy: ${g.analogy}_` : ""}`);
    }
    lines.push("");
  }

  if (output.questionsToAsk.length > 0) {
    lines.push("## Smart Follow-Up Questions");
    for (const q of output.questionsToAsk) {
      lines.push(`- ${q}`);
    }
    lines.push("");
  }

  if (output.disclaimer) {
    lines.push("---");
    lines.push(`*${output.disclaimer}*`);
  }

  return lines.join("\n");
}

export function buildCompareMarkdownReport(
  titleA: string,
  titleB: string,
  result: CompareResult,
  language: OutputLanguage
): string {
  const lines: string[] = [];
  lines.push(`# Comparison: ${titleA} → ${titleB}`);
  lines.push("");
  lines.push(`> **Verdict:** ${result.verdictLabel} | **Language:** ${language}`);
  lines.push("");
  lines.push("## Summary");
  lines.push(result.summary);
  lines.push("");

  if (result.changedMetrics.length > 0) {
    lines.push("## Numbers That Changed");
    lines.push("| Item | Before | After | Impact |");
    lines.push("| --- | --- | --- | --- |");
    for (const m of result.changedMetrics) {
      lines.push(`| ${m.label} | ${m.before} | ${m.after} | ${m.impact} |`);
    }
    lines.push("");
  }

  lines.push("## Substantive Changes");
  for (const c of result.changes) {
    lines.push(`### ${c.title} _(${c.category} · ${c.impact}${c.reference ? ` · ${c.reference}` : ""})_`);
    lines.push(c.explanation);
    if (c.before) lines.push(`- **Before:** ${c.before}`);
    if (c.after) lines.push(`- **After:** ${c.after}`);
    lines.push("");
  }

  if (result.unchangedHighlights.length > 0) {
    lines.push("## What Stayed the Same");
    for (const u of result.unchangedHighlights) {
      lines.push(`- ${u}`);
    }
    lines.push("");
  }

  if (result.recommendation) {
    lines.push("## Suggested Next Step");
    lines.push(result.recommendation);
    lines.push("");
  }

  if (result.disclaimer) {
    lines.push("---");
    lines.push(`*${result.disclaimer}*`);
  }

  return lines.join("\n");
}
