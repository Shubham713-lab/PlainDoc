"use client";

import { useMemo, useRef, useState } from "react";
import type { GlossaryTerm } from "@/lib/types";

interface GlossaryTextProps {
  text: string;
  glossary: GlossaryTerm[];
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function GlossaryChip({
  label,
  entry,
}: {
  label: string;
  entry: GlossaryTerm;
}) {
  const [coords, setCoords] = useState<{ left: number; top: number; flipBelow: boolean } | null>(
    null
  );
  const btnRef = useRef<HTMLButtonElement>(null);

  const show = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 264;
    const clampedLeft = Math.max(
      12,
      Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12)
    );
    const flipBelow = rect.top < 140;
    setCoords({
      left: clampedLeft,
      top: flipBelow ? rect.bottom + 8 : rect.top - 8,
      flipBelow,
    });
  };

  const hide = () => setCoords(null);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={(e) => {
          e.stopPropagation();
          show();
        }}
        className="inline underline decoration-dotted decoration-[var(--accent)] underline-offset-[4px] cursor-help transition hover:text-[var(--accent)] focus:outline-none focus:text-[var(--accent)]"
        aria-expanded={Boolean(coords)}
      >
        {label}
      </button>
      {coords && (
        <span
          role="tooltip"
          style={{
            left: `${coords.left}px`,
            top: `${coords.top}px`,
            transform: coords.flipBelow ? "none" : "translateY(-100%)",
          }}
          className="fixed z-50 w-[264px] rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-left font-sans text-xs font-normal leading-relaxed text-[var(--text)] shadow-lg pointer-events-none"
        >
          <span className="block font-semibold text-[var(--text)] mb-0.5">{entry.term}</span>
          <span className="block text-[var(--text-muted)]">{entry.definition}</span>
          {entry.analogy && (
            <span className="block mt-1 italic text-[var(--text-subtle)]">
              Think of it as: {entry.analogy}
            </span>
          )}
        </span>
      )}
    </>
  );
}

/**
 * Renders plain text with subtle dotted underlines on terms found in the document's glossary.
 * Hovering or tapping a term reveals a concise viewport-clamped definition popover.
 */
export function GlossaryText({ text, glossary }: GlossaryTextProps) {
  const segments = useMemo(() => {
    if (!glossary || glossary.length === 0 || !text) {
      return [{ type: "text" as const, value: text }];
    }

    const candidates = glossary
      .filter((g) => g.term.trim().length >= 3)
      .sort((a, b) => b.term.length - a.term.length);

    if (candidates.length === 0) {
      return [{ type: "text" as const, value: text }];
    }

    const lookup = new Map<string, GlossaryTerm>();
    const patterns: string[] = [];
    for (const entry of candidates) {
      const full = entry.term.trim();
      const key = full.toLowerCase();
      if (!lookup.has(key)) {
        lookup.set(key, entry);
        patterns.push(escapeRegExp(full));
      }
      const shortBeforeParen = full.split("(")[0]?.trim();
      if (shortBeforeParen && shortBeforeParen.length >= 3 && !lookup.has(shortBeforeParen.toLowerCase())) {
        lookup.set(shortBeforeParen.toLowerCase(), entry);
        patterns.push(escapeRegExp(shortBeforeParen));
      }
      // Also match short acronym/prefix words like "LDL" from "LDL Cholesterol" or "A1c" from "Hemoglobin A1c"
      const tokens = full.split(/\s+/);
      for (const tok of tokens) {
        if (
          tok.length >= 3 &&
          (/^[A-Z0-9]{3,}$/.test(tok) || /\d/.test(tok)) &&
          !lookup.has(tok.toLowerCase())
        ) {
          lookup.set(tok.toLowerCase(), entry);
          patterns.push(escapeRegExp(tok));
        }
      }
    }

    if (patterns.length === 0) {
      return [{ type: "text" as const, value: text }];
    }

    const regex = new RegExp(`\\b(${patterns.join("|")})\\b`, "gi");
    const result: Array<
      { type: "text"; value: string } | { type: "term"; value: string; entry: GlossaryTerm }
    > = [];
    const seen = new Set<string>();
    let lastIndex = 0;
    let m: RegExpExecArray | null;

    while ((m = regex.exec(text)) !== null) {
      const matched = m[0];
      const entry = lookup.get(matched.toLowerCase());
      if (!entry || seen.has(entry.term.toLowerCase())) continue;

      if (m.index > lastIndex) {
        result.push({ type: "text", value: text.slice(lastIndex, m.index) });
      }
      result.push({ type: "term", value: matched, entry });
      seen.add(entry.term.toLowerCase());
      lastIndex = m.index + matched.length;
    }

    if (lastIndex < text.length) {
      result.push({ type: "text", value: text.slice(lastIndex) });
    }
    return result;
  }, [text, glossary]);

  return (
    <>
      {segments.map((seg, idx) =>
        seg.type === "term" ? (
          <GlossaryChip key={`${seg.entry.term}-${idx}`} label={seg.value} entry={seg.entry} />
        ) : (
          <span key={idx}>{seg.value}</span>
        )
      )}
    </>
  );
}
