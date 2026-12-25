export interface CitationMatchResult {
  before: string;
  match: string;
  after: string;
  found: boolean;
}

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "that",
  "this",
  "into",
  "about",
  "your",
  "note",
]);

/**
 * Splits `text` into `{ before, match, after }` around the paragraph/block that best
 * corresponds to a citation reference like "Section 2", "Page 3", "Lipid Panel", or "Paragraph 2".
 */
export function findCitationMatch(text: string, reference: string): CitationMatchResult {
  const cleanRef = reference.trim();
  if (!text || !cleanRef) {
    return { before: text, match: "", after: "", found: false };
  }

  // Split into paragraph blocks while preserving exact character offsets
  const blocks: Array<{ start: number; end: number; content: string }> = [];
  const regex = /[^\n]+(?:\n(?!\n)[^\n]+)*/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    blocks.push({ start: m.index, end: m.index + m[0].length, content: m[0] });
  }
  if (blocks.length === 0) {
    return { before: text, match: "", after: "", found: false };
  }

  let bestBlock: (typeof blocks)[number] | null = null;

  // 1) "Page N" / "Slide N" explicit marker match
  const pageOrSlide = cleanRef.match(/\b(page|slide|p\.?)\s*(\d+)\b/i);
  if (pageOrSlide) {
    const num = pageOrSlide[2];
    const kind = pageOrSlide[1].toLowerCase().startsWith("s") ? "slide" : "page";
    const markerRe = new RegExp(`(?:---|##)?\\s*${kind}\\s*${num}\\b`, "i");
    bestBlock = blocks.find((b) => markerRe.test(b.content)) ?? null;
  }

  // 2) "Section N" / "Clause N" numbered heading match
  if (!bestBlock) {
    const secMatch = cleanRef.match(/\b(?:section|sec\.?|clause|article)\s*(\d+(?:\.\d+)?)\b/i);
    if (secMatch) {
      const num = secMatch[1].replace(/\./g, "\\.");
      const headingRe = new RegExp(`^\\s*(?:section\\s+)?${num}[.)\\s:]`, "i");
      bestBlock =
        blocks.find((b) => headingRe.test(b.content)) ??
        blocks.find((b) => new RegExp(`\\b${num}\\.`, "i").test(b.content)) ??
        null;
    }
  }

  // 3) "Paragraph N" positional match (1-based, skipping short title header if present)
  if (!bestBlock) {
    const paraMatch = cleanRef.match(/\bparagraph\s*(\d+)\b/i);
    if (paraMatch) {
      const idx = Number(paraMatch[1]);
      const contentBlocks = blocks.filter((b) => b.content.trim().length > 60);
      const list = contentBlocks.length >= idx ? contentBlocks : blocks;
      if (idx >= 1 && idx <= list.length) {
        bestBlock = list[idx - 1];
      }
    }
  }

  // 4) Direct substring match (e.g., "Lipid Panel", "Physician Note", "Sheet: Summary")
  if (!bestBlock) {
    const needle = cleanRef.replace(/^sheet:\s*/i, "").toLowerCase();
    bestBlock =
      blocks.find((b) => b.content.toLowerCase().includes(needle)) ?? null;
  }

  // 5) Best token-overlap fallback
  if (!bestBlock) {
    const tokens = cleanRef
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
    if (tokens.length > 0) {
      let bestScore = 0;
      for (const b of blocks) {
        const lower = b.content.toLowerCase();
        const score = tokens.reduce((acc, tok) => acc + (lower.includes(tok) ? 1 : 0), 0);
        if (score > bestScore) {
          bestScore = score;
          bestBlock = b;
        }
      }
      if (bestScore === 0) bestBlock = null;
    }
  }

  if (!bestBlock) {
    return { before: text, match: "", after: "", found: false };
  }

  return {
    before: text.slice(0, bestBlock.start),
    match: text.slice(bestBlock.start, bestBlock.end),
    after: text.slice(bestBlock.end),
    found: true,
  };
}
