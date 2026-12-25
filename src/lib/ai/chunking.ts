export interface DocumentChunk {
  index: number;
  label: string;
  text: string;
  charCount: number;
}

/** Fast approximate token count (~4 chars per token for English/mixed docs) */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

/**
 * Splits a very long document into logical chunks preserving page/slide/paragraph boundaries
 * so callers can summarize or show accurate size estimates without cutting words mid-sentence.
 */
export function chunkDocumentText(
  text: string,
  maxCharsPerChunk = 60_000
): DocumentChunk[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxCharsPerChunk) {
    return [{ index: 0, label: "Full document", text: trimmed, charCount: trimmed.length }];
  }

  // Prefer splitting on explicit page/slide markers when present
  const sections = trimmed.split(/(?=(?:--- Page \d+ ---|## Slide \d+|## Sheet: ))/g);
  const units =
    sections.length > 1 ? sections : trimmed.split(/\n{2,}/g).map((p) => `${p}\n\n`);

  const chunks: DocumentChunk[] = [];
  let buffer = "";

  const flush = () => {
    const content = buffer.trim();
    if (!content) return;
    chunks.push({
      index: chunks.length,
      label: `Part ${chunks.length + 1}`,
      text: content,
      charCount: content.length,
    });
    buffer = "";
  };

  for (const unit of units) {
    if (buffer.length + unit.length > maxCharsPerChunk && buffer.length > 0) {
      flush();
    }
    if (unit.length > maxCharsPerChunk) {
      // Hard-split oversized single block safely at whitespace
      let offset = 0;
      while (offset < unit.length) {
        let end = Math.min(offset + maxCharsPerChunk, unit.length);
        if (end < unit.length) {
          const lastSpace = unit.lastIndexOf(" ", end);
          if (lastSpace > offset + maxCharsPerChunk * 0.6) end = lastSpace;
        }
        buffer = unit.slice(offset, end);
        flush();
        offset = end;
      }
    } else {
      buffer += unit;
    }
  }
  flush();

  return chunks;
}
