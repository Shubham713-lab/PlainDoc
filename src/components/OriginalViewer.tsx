"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import { findCitationMatch } from "@/lib/citation";
import type { IngestedDocument, OutputLanguage } from "@/lib/types";
import { cn, formatBytes } from "@/lib/utils";

interface OriginalViewerProps {
  document: IngestedDocument;
  language: OutputLanguage;
  onExplainSelection: (selection: string) => Promise<{
    plainMeaning: string;
    analogy: string;
    whyItMatters: string;
  }>;
  highlightedRef: { reference: string; nonce: number } | null;
  onClearHighlight: () => void;
  onSaveNoteFromSelection?: (selection: string) => void;
  onAddActionFromSelection?: (selection: string) => void;
}

export function OriginalViewer({
  document,
  language,
  onExplainSelection,
  highlightedRef,
  onClearHighlight,
  onSaveNoteFromSelection,
  onAddActionFromSelection,
}: OriginalViewerProps) {
  const isPdf = document.mimeType === "application/pdf";
  const isImage = document.mimeType.startsWith("image/");
  const canShowEmbedded = Boolean(document.previewDataUrl && (isPdf || isImage));

  const [viewMode, setViewMode] = useState<"preview" | "text">(canShowEmbedded ? "preview" : "text");
  const [selectedText, setSelectedText] = useState<string>("");
  const [explaining, setExplaining] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<{
    text: string;
    plainMeaning: string;
    analogy: string;
    whyItMatters: string;
  } | null>(null);

  const highlightRef = useRef<HTMLElement>(null);
  const viewerScrollRef = useRef<HTMLDivElement>(null);

  const citationMatch = useMemo(() => {
    if (!highlightedRef?.reference || !document.extractedText) {
      return null;
    }
    return findCitationMatch(document.extractedText, highlightedRef.reference);
  }, [document.extractedText, highlightedRef]);

  useEffect(() => {
    if (!highlightedRef) return;
    if (document.extractedText && viewMode !== "text") {
      setViewMode("text");
    }
    const timer = setTimeout(() => {
      const container = viewerScrollRef.current;
      const mark = highlightRef.current;
      if (!container || !mark) return;
      const containerRect = container.getBoundingClientRect();
      const markRect = mark.getBoundingClientRect();
      const targetTop =
        container.scrollTop + (markRect.top - containerRect.top) - container.clientHeight * 0.3;
      container.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
    }, 60);
    return () => clearTimeout(timer);
  }, [highlightedRef, document.extractedText, viewMode]);

  const handleTextSelection = () => {
    const sel = window.getSelection()?.toString().trim() ?? "";
    if (sel.length >= 6 && sel.length <= 1500) {
      setSelectedText(sel);
      setExplainError(null);
    } else if (sel.length === 0) {
      setSelectedText("");
    }
  };

  const handleExplain = async () => {
    if (!selectedText || explaining) return;
    setExplaining(true);
    setExplainError(null);
    try {
      const result = await onExplainSelection(selectedText);
      setExplanation({ text: selectedText, ...result });
      setSelectedText("");
    } catch (err) {
      setExplainError(err instanceof Error ? err.message : "Could not explain this selection.");
    } finally {
      setExplaining(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-[var(--surface)]">
      {/* Quiet sub-header */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-2.5">
        <div className="flex items-center gap-2 min-w-0 text-xs">
          <span className="font-medium text-[var(--text-muted)]">Original</span>
          <span className="hidden sm:inline text-[var(--text-subtle)] tabular-nums truncate">
            {document.pageCount ? `${document.pageCount} pg · ` : ""}
            {document.wordCount.toLocaleString()} words
            {document.fileSizeBytes ? ` · ${formatBytes(document.fileSizeBytes)}` : ""}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {highlightedRef && (
            <button
              type="button"
              onClick={onClearHighlight}
              className="inline-flex items-center gap-1 rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:opacity-85 cursor-pointer"
              title="Clear highlight"
            >
              <span className="max-w-[110px] truncate">{highlightedRef.reference}</span>
              <X className="h-3 w-3" />
            </button>
          )}

          {canShowEmbedded && (
            <div className="inline-flex items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => setViewMode("preview")}
                className={cn(
                  "rounded px-2 py-0.5 font-medium transition cursor-pointer",
                  viewMode === "preview"
                    ? "bg-[var(--surface-subtle)] text-[var(--text)]"
                    : "text-[var(--text-subtle)] hover:text-[var(--text)]"
                )}
              >
                Visual
              </button>
              <button
                type="button"
                onClick={() => setViewMode("text")}
                className={cn(
                  "rounded px-2 py-0.5 font-medium transition cursor-pointer",
                  viewMode === "text"
                    ? "bg-[var(--surface-subtle)] text-[var(--text)]"
                    : "text-[var(--text-subtle)] hover:text-[var(--text)]"
                )}
              >
                Text
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Ingestion notices & large-doc estimate */}
      {((document.warnings && document.warnings.length > 0) ||
        (document.pageCount && document.pageCount >= 40) ||
        document.wordCount >= 18_000) && (
        <div className="border-b border-[var(--border)] bg-[var(--warn-soft)] px-5 py-2 text-xs text-[var(--warn)]">
          {[
            ...(document.warnings ?? []),
            (document.pageCount && document.pageCount >= 40) || document.wordCount >= 18_000
              ? `Large document (~${Math.round((document.extractedText.length || 0) / 4).toLocaleString()} est. tokens). Processing may take a bit longer.`
              : "",
          ]
            .filter(Boolean)
            .join(" ")}
        </div>
      )}

      {/* Quiet Highlight-to-Explain / Note / Action bar */}
      {(selectedText || explaining || explainError) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--accent-soft)] px-4 py-2 text-xs">
          <div className="min-w-0 truncate text-[var(--text)] flex-1">
            {explainError ? (
              <span className="text-[var(--danger)]">{explainError}</span>
            ) : (
              <span className="italic text-[var(--text-muted)]">
                &ldquo;{selectedText.slice(0, 64)}
                {selectedText.length > 64 ? "…" : ""}&rdquo;
              </span>
            )}
          </div>
          {!explainError && (
            <div className="flex items-center gap-1.5 shrink-0">
              {onSaveNoteFromSelection && (
                <button
                  type="button"
                  onClick={() => {
                    onSaveNoteFromSelection(selectedText);
                    setSelectedText("");
                  }}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-medium text-[var(--text)] transition hover:border-[var(--text-muted)] cursor-pointer"
                >
                  Save note
                </button>
              )}
              {onAddActionFromSelection && (
                <button
                  type="button"
                  onClick={() => {
                    onAddActionFromSelection(selectedText);
                    setSelectedText("");
                  }}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-medium text-[var(--text)] transition hover:border-[var(--text-muted)] cursor-pointer"
                >
                  Add action
                </button>
              )}
              <button
                type="button"
                onClick={handleExplain}
                disabled={explaining}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[var(--text)] px-2.5 py-1 font-medium text-[var(--bg)] transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {explaining && <Loader2 className="h-3 w-3 animate-spin" />}
                Explain
              </button>
            </div>
          )}
        </div>
      )}

      {/* Inline explanation note */}
      {explanation && (
        <div className="mx-5 mt-4 border-l-2 border-[var(--accent)] pl-3.5 py-1 text-xs space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <span className="font-semibold text-[var(--text)]">Explanation</span>
            <button
              type="button"
              onClick={() => setExplanation(null)}
              className="text-[var(--text-subtle)] hover:text-[var(--text)] cursor-pointer"
              aria-label="Dismiss explanation"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="italic text-[var(--text-subtle)] line-clamp-2">&ldquo;{explanation.text}&rdquo;</p>
          <p className="text-[var(--text)] leading-relaxed">{explanation.plainMeaning}</p>
          {explanation.analogy && (
            <p className="text-[var(--text-muted)] leading-relaxed">
              <span className="font-medium text-[var(--text)]">Analogy:</span> {explanation.analogy}
            </p>
          )}
          {explanation.whyItMatters && (
            <p className="text-[var(--text-muted)] leading-relaxed">
              <span className="font-medium text-[var(--text)]">Why it matters:</span>{" "}
              {explanation.whyItMatters}
            </p>
          )}
        </div>
      )}

      {/* Document body */}
      <div ref={viewerScrollRef} className="flex-1 overflow-y-auto custom-scroll">
        {viewMode === "preview" && isPdf && document.previewDataUrl ? (
          <iframe
            src={document.previewDataUrl}
            title={document.title}
            className="h-full w-full min-h-[500px] border-0 bg-white"
          />
        ) : viewMode === "preview" && isImage && document.previewDataUrl ? (
          <div className="flex items-start justify-center p-5 bg-[var(--bg)] min-h-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={document.previewDataUrl}
              alt={document.title}
              className="max-w-full rounded-md border border-[var(--border)]"
            />
          </div>
        ) : (
          <div className="px-5 py-6 sm:px-7 sm:py-7">
            <p className="mb-4 text-[11px] text-[var(--text-subtle)]">
              Select any sentence below to explain it, or click a reference on the right to jump here.
            </p>
            <div
              onMouseUp={handleTextSelection}
              onTouchEnd={handleTextSelection}
              className="font-serif text-[15px] leading-[1.8] whitespace-pre-wrap text-[var(--text)]/90 select-text"
            >
              {citationMatch?.found ? (
                <>
                  <span>{citationMatch.before}</span>
                  <mark
                    ref={highlightRef}
                    className="rounded-sm bg-[var(--accent-soft)] text-[var(--text)] ring-1 ring-[var(--accent)]/35 px-0.5 py-0.5 box-decoration-clone"
                  >
                    {citationMatch.match}
                  </mark>
                  <span>{citationMatch.after}</span>
                </>
              ) : (
                document.extractedText || "No extracted text preview available for this file."
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
