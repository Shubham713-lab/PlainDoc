"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Loader2, MessageSquare, Search, Send, Trash2 } from "lucide-react";
import type { ChatMessage, OutputLanguage, SimplificationMode, SimplifiedOutput } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FlowMap } from "./FlowMap";
import { GlossaryText } from "./GlossaryText";
import { ReadAloudButton } from "./ReadAloudButton";
import { KeyDatesTimeline, MedicalLabTable } from "./SmartBlocks";
import type { CustomActionItem } from "./Workspace";

export type ReaderTab = "summary" | "sections" | "glossary" | "ask";

export interface ReaderPrefs {
  fontFamily: "serif" | "sans";
  fontSize: "sm" | "md" | "lg";
  width: "comfortable" | "wide";
  layout: "tabs" | "scroll";
}

interface SimplifiedReaderProps {
  documentTitle: string;
  extractedText: string;
  sampleId?: string;
  mode: SimplificationMode;
  output: SimplifiedOutput | null;
  isLoading: boolean;
  streamingStage?: string | null;
  streamingTldr?: string | null;
  error: string | null;
  isSamplePreview?: boolean;
  aiConfigured: boolean;
  language: OutputLanguage;
  chatMessages: ChatMessage[];
  onAskQuestion: (question: string) => Promise<void>;
  chatLoading: boolean;
  chatError: string | null;
  onRetrySimplify: () => void;
  readerPrefs: ReaderPrefs;
  checkedActions: Record<number, boolean>;
  onToggleAction: (idx: number) => void;
  customActions?: CustomActionItem[];
  onToggleCustomAction?: (id: string) => void;
  onDeleteCustomAction?: (id: string) => void;
  notes: string;
  onNotesChange: (value: string) => void;
  focusAskSignal: number;
  onJumpToReference: (reference: string) => void;
  onExplainSelection: (selection: string) => Promise<{
    plainMeaning: string;
    analogy: string;
    whyItMatters: string;
  }>;
}

interface SectionSimpleState {
  loading?: boolean;
  plainMeaning?: string;
  analogy?: string;
  error?: string;
  visible?: boolean;
}

export function SimplifiedReader({
  documentTitle,
  extractedText,
  sampleId,
  mode,
  output,
  isLoading,
  streamingStage,
  streamingTldr,
  error,
  isSamplePreview,
  aiConfigured,
  language,
  chatMessages,
  onAskQuestion,
  chatLoading,
  chatError,
  onRetrySimplify,
  readerPrefs,
  checkedActions,
  onToggleAction,
  customActions = [],
  onToggleCustomAction,
  onDeleteCustomAction,
  notes,
  onNotesChange,
  focusAskSignal,
  onJumpToReference,
  onExplainSelection,
}: SimplifiedReaderProps) {
  const [tab, setTab] = useState<ReaderTab>("summary");
  const [glossaryQuery, setGlossaryQuery] = useState("");
  const [questionInput, setQuestionInput] = useState("");
  const [sectionSimpler, setSectionSimpler] = useState<Record<number, SectionSimpleState>>({});
  const [sectionsView, setSectionsView] = useState<"list" | "flow">("list");
  const [readProgress, setReadProgress] = useState(0);
  const [isScrollable, setIsScrollable] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const scrollPaneRef = useRef<HTMLDivElement>(null);
  const askInputRef = useRef<HTMLInputElement>(null);
  const prevSignalRef = useRef(focusAskSignal);
  const prevLayoutRef = useRef(readerPrefs.layout);

  const updateScrollProgress = () => {
    const el = scrollPaneRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 24) {
      setIsScrollable(false);
      setReadProgress(0);
      return;
    }
    setIsScrollable(true);
    setReadProgress(Math.min(100, Math.max(0, (el.scrollTop / maxScroll) * 100)));
  };

  useEffect(() => {
    const timer = setTimeout(updateScrollProgress, 80);
    return () => clearTimeout(timer);
  }, [tab, output, readerPrefs]);

  useEffect(() => {
    setSectionSimpler({});
  }, [output]);

  useEffect(() => {
    if (readerPrefs.layout !== prevLayoutRef.current) {
      prevLayoutRef.current = readerPrefs.layout;
      if (readerPrefs.layout === "scroll" && tab === "ask") {
        setTab("summary");
        scrollPaneRef.current?.scrollTo({ top: 0 });
      }
    }
  }, [readerPrefs.layout, tab]);

  useEffect(() => {
    if (focusAskSignal !== prevSignalRef.current) {
      prevSignalRef.current = focusAskSignal;
      setTab("ask");
      setTimeout(() => {
        scrollPaneRef.current?.scrollTo({ top: scrollPaneRef.current.scrollHeight });
        askInputRef.current?.focus();
      }, 40);
    }
  }, [focusAskSignal]);

  const switchTab = (next: ReaderTab) => {
    setTab(next);
    scrollPaneRef.current?.scrollTo({ top: 0 });
  };

  const jumpToAnchor = (anchorId: string) => {
    const el = scrollPaneRef.current?.querySelector(`#${anchorId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleToggleSectionSimpler = async (idx: number, text: string) => {
    const existing = sectionSimpler[idx];
    if (existing?.plainMeaning) {
      setSectionSimpler((prev) => ({
        ...prev,
        [idx]: { ...existing, visible: !existing.visible },
      }));
      return;
    }

    setSectionSimpler((prev) => ({
      ...prev,
      [idx]: { loading: true, visible: true },
    }));

    try {
      const res = await onExplainSelection(text);
      setSectionSimpler((prev) => ({
        ...prev,
        [idx]: {
          loading: false,
          plainMeaning: res.plainMeaning,
          analogy: res.analogy,
          visible: true,
        },
      }));
    } catch (err) {
      setSectionSimpler((prev) => ({
        ...prev,
        [idx]: {
          loading: false,
          error: err instanceof Error ? err.message : "Could not simplify this section.",
          visible: true,
        },
      }));
    }
  };

  const filteredGlossary = useMemo(() => {
    if (!output) return [];
    const q = glossaryQuery.trim().toLowerCase();
    if (!q) return output.glossary;
    return output.glossary.filter(
      (g) => g.term.toLowerCase().includes(q) || g.definition.toLowerCase().includes(q)
    );
  }, [output, glossaryQuery]);

  const readAloudText = useMemo(() => {
    if (!output) return "";
    const parts = [
      output.tldr,
      "Key takeaways.",
      ...output.takeaways,
      ...(output.risks.length > 0
        ? ["Watch-outs.", ...output.risks.map((r) => `${r.title}. ${r.explanation}`)]
        : []),
    ];
    return parts.join(" ");
  }, [output]);

  const handleSend = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || chatLoading) return;
    setQuestionInput("");
    setTab("ask");
    await onAskQuestion(trimmed);
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  };

  const containerWidth = readerPrefs.width === "wide" ? "max-w-5xl" : "max-w-4xl";
  const bodySizeClass =
    readerPrefs.fontSize === "lg"
      ? "text-[16px] leading-[1.68]"
      : readerPrefs.fontSize === "sm"
      ? "text-[13.5px] leading-[1.6]"
      : "text-[14.5px] leading-[1.65]";
  const tldrSizeClass =
    readerPrefs.fontSize === "lg"
      ? "text-[21px] leading-[1.45]"
      : readerPrefs.fontSize === "sm"
      ? "text-[16.5px] leading-[1.52]"
      : "text-[18.5px] leading-[1.5]";
  const proseFontClass = readerPrefs.fontFamily === "serif" ? "font-serif" : "font-sans";

  if (isLoading) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6 sm:p-8">
        <div className="w-full max-w-2xl space-y-4">
          <div className="flex items-center justify-center gap-2 text-xs font-medium text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
            <span>{streamingStage || `Simplifying document in ${language}…`}</span>
          </div>

          {streamingTldr ? (
            <div className="rounded-xl border border-[var(--accent)]/35 bg-[var(--surface)] p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)] mb-2">
                Bottom line (streaming live)
              </p>
              <p className={cn("text-[var(--text)]", proseFontClass, tldrSizeClass)}>
                {streamingTldr}
                <span className="inline-block ml-1 h-4 w-1.5 bg-[var(--accent)]/60 align-middle animate-pulse" />
              </p>
            </div>
          ) : (
            <div className="h-24 rounded-xl border border-[var(--border)] bg-[var(--surface)] animate-pulse" />
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="h-20 rounded-xl border border-[var(--border)] bg-[var(--surface)] animate-pulse" />
            <div className="h-20 rounded-xl border border-[var(--border)] bg-[var(--surface)] animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <AlertTriangle className="h-5 w-5 text-[var(--danger)] mb-3" />
        <h3 className="text-sm font-semibold text-[var(--text)]">Couldn&apos;t simplify yet</h3>
        <p className="mt-1.5 max-w-md text-sm text-[var(--text-muted)]">{error}</p>
        {!aiConfigured && (
          <div className="mt-5 max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left text-xs leading-relaxed text-[var(--text-muted)]">
            <p className="font-medium text-[var(--text)] mb-1">To enable live AI for uploads:</p>
            <code className="block py-1 font-mono text-[11px] text-[var(--text)]">
              GEMINI_API_KEY=your_api_key_here
            </code>
            <p className="mt-1">
              Add that line to <code className="font-mono">.env.local</code> and restart{" "}
              <code className="font-mono">npm run dev</code>. Your original document is already parsed on the left.
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={onRetrySimplify}
          className="mt-5 rounded-lg bg-[var(--text)] px-4 py-2 text-xs font-medium text-[var(--bg)] transition hover:opacity-90 cursor-pointer"
        >
          Try again
        </button>
      </div>
    );
  }

  if (!output) {
    return null;
  }

  const isScrollMode = readerPrefs.layout === "scroll";
  const showingAll = isScrollMode && tab !== "ask";
  const hasLabTable =
    output.detectedCategory === "medical" &&
    output.keyMetrics.some((m) => m.context && /[<>≥–-]/.test(m.context));
  const hasTimeline =
    (output.detectedCategory === "legal" ||
      output.detectedCategory === "policy" ||
      output.detectedCategory === "financial") &&
    output.actionItems.filter((a) => Boolean(a.dueDateOrTiming?.trim())).length >= 2;

  const tabs: Array<{ id: ReaderTab; label: string; count?: number }> = [
    { id: "summary", label: "Summary" },
    { id: "sections", label: "Sections", count: output.sections.length },
    {
      id: "glossary",
      label: "Glossary & Actions",
      count: output.glossary.length + output.actionItems.length,
    },
    { id: "ask", label: "Ask", count: chatMessages.length || undefined },
  ];

  const renderRefLink = (ref: string) => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onJumpToReference(ref);
      }}
      className="text-[11px] text-[var(--text-subtle)] underline decoration-[var(--border)] underline-offset-2 transition hover:text-[var(--accent)] hover:decoration-[var(--accent)] cursor-pointer tabular-nums"
      title={`Highlight ${ref} in original`}
    >
      {ref}
    </button>
  );

  const renderSummaryContent = () => (
    <div id="sec-summary" className="scroll-mt-4 space-y-4">
      {/* Row 1: Bottom line dashboard panel */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--text-subtle)]">
            <span className="font-semibold uppercase tracking-wider text-[var(--accent)]">
              Bottom line
            </span>
            <span>·</span>
            <span className="tabular-nums">Saves ~{output.estimatedReadMinutesSaved} min</span>
            <span>·</span>
            <span>{output.readingDifficultyOriginal}</span>
          </div>
          <div className="no-print">
            <ReadAloudButton text={readAloudText} />
          </div>
        </div>
        <p className={cn("text-[var(--text)] tracking-[-0.01em]", proseFontClass, tldrSizeClass)}>
          <GlossaryText text={output.tldr} glossary={output.glossary} />
        </p>
        {output.disclaimer && (
          <p className="mt-3.5 pt-3 border-t border-[var(--border)] text-xs text-[var(--text-subtle)]">
            {output.disclaimer}
          </p>
        )}
      </section>

      {/* Row 2: Key Metric Tiles OR Medical Lab Table */}
      {hasLabTable ? (
        <MedicalLabTable output={output} />
      ) : (
        output.keyMetrics.length > 0 && (
          <section className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            {output.keyMetrics.map((m, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5"
              >
                <p className="text-[11px] font-medium text-[var(--text-subtle)]">{m.label}</p>
                <p className="mt-1 text-lg font-semibold tracking-tight tabular-nums text-[var(--text)]">
                  {m.value}
                </p>
                {m.context && (
                  <p className="mt-0.5 text-[11px] text-[var(--text-subtle)]">{m.context}</p>
                )}
              </div>
            ))}
          </section>
        )
      )}

      {/* Row 3: 2-Column Dashboard Panels (What to know | Watch-outs) */}
      <div className={cn("grid grid-cols-1 gap-4", output.risks.length > 0 && "xl:grid-cols-2")}>
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          <div className="border-b border-[var(--border)] px-5 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              What to know
            </h2>
          </div>
          <ul className="divide-y divide-[var(--border)]/70 px-5">
            {output.takeaways.map((item, idx) => (
              <li
                key={idx}
                className={cn(
                  "flex items-start gap-2.5 py-3 text-[var(--text)]/90",
                  proseFontClass,
                  bodySizeClass
                )}
              >
                <span className="mt-[0.62em] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                <span>
                  <GlossaryText text={item} glossary={output.glossary} />
                </span>
              </li>
            ))}
          </ul>
        </section>

        {output.risks.length > 0 && (
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <div className="border-b border-[var(--border)] px-5 py-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                Watch-outs &amp; red flags
              </h2>
              <span className="text-[11px] tabular-nums text-[var(--text-subtle)]">
                {output.risks.length}
              </span>
            </div>
            <div className="divide-y divide-[var(--border)]/70">
              {output.risks.map((r, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "px-5 py-3.5 border-l-2",
                    r.severity === "high"
                      ? "border-l-[var(--danger)]"
                      : r.severity === "medium"
                      ? "border-l-[var(--warn)]"
                      : "border-l-transparent"
                  )}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text)]">{r.title}</h3>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span
                        className={cn(
                          "font-medium capitalize",
                          r.severity === "high"
                            ? "text-[var(--danger)]"
                            : r.severity === "medium"
                            ? "text-[var(--warn)]"
                            : "text-[var(--text-subtle)]"
                        )}
                      >
                        {r.severity}
                      </span>
                      {r.reference && renderRefLink(r.reference)}
                    </div>
                  </div>
                  <p className="mt-1 text-xs sm:text-[13px] leading-relaxed text-[var(--text-muted)]">
                    <GlossaryText text={r.explanation} glossary={output.glossary} />
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Row 4: Key Timeline + Questions worth asking */}
      {(hasTimeline || output.questionsToAsk.length > 0) && (
        <div
          className={cn(
            "grid grid-cols-1 gap-4",
            hasTimeline && output.questionsToAsk.length > 0 && "xl:grid-cols-2"
          )}
        >
          <KeyDatesTimeline output={output} onJumpToReference={onJumpToReference} />

          {output.questionsToAsk.length > 0 && (
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
              <div className="border-b border-[var(--border)] px-5 py-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                  Questions worth asking
                </h2>
              </div>
              <div className="divide-y divide-[var(--border)]/70">
                {output.questionsToAsk.map((q, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSend(q)}
                    className="flex w-full items-baseline justify-between gap-3 px-5 py-3 text-left text-[13px] text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)]/40 hover:text-[var(--text)] cursor-pointer group"
                  >
                    <span>{q}</span>
                    <span className="shrink-0 text-[11px] font-medium text-[var(--text-subtle)] group-hover:text-[var(--accent)]">
                      Ask →
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );

  const renderSectionsContent = () => (
    <section id="sec-sections" className="scroll-mt-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
          Section-by-section breakdown · {output.sections.length}
        </span>
        <div className="no-print inline-flex items-center rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setSectionsView("list")}
            className={cn(
              "rounded px-2 py-0.5 font-medium transition cursor-pointer",
              sectionsView === "list"
                ? "bg-[var(--surface-subtle)] text-[var(--text)]"
                : "text-[var(--text-subtle)] hover:text-[var(--text)]"
            )}
          >
            List
          </button>
          <button
            type="button"
            onClick={() => setSectionsView("flow")}
            className={cn(
              "rounded px-2 py-0.5 font-medium transition cursor-pointer",
              sectionsView === "flow"
                ? "bg-[var(--surface-subtle)] text-[var(--text)]"
                : "text-[var(--text-subtle)] hover:text-[var(--text)]"
            )}
          >
            Flow map
          </button>
        </div>
      </div>

      {sectionsView === "flow" ? (
        <FlowMap
          title={documentTitle}
          output={output}
          onJumpToReference={onJumpToReference}
        />
      ) : (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden divide-y divide-[var(--border)]">
        {output.sections.map((sec, idx) => {
          const simplerState = sectionSimpler[idx];
          return (
            <article key={idx} className="px-5 py-4.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
                <h3 className="text-[15px] font-semibold tracking-tight text-[var(--text)]">
                  <span className="mr-2 tabular-nums text-[var(--text-subtle)] font-normal">
                    {idx + 1}.
                  </span>
                  {sec.title}
                </h3>
                <div className="no-print flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleSectionSimpler(idx, sec.simplified)}
                    className="text-[11px] font-medium text-[var(--text-subtle)] transition hover:text-[var(--accent)] cursor-pointer"
                  >
                    {simplerState?.loading
                      ? "Simplifying…"
                      : simplerState?.visible && simplerState?.plainMeaning
                      ? "Hide simpler"
                      : "Simpler"}
                  </button>
                  {renderRefLink(sec.reference)}
                </div>
              </div>
              <p className={cn("text-[var(--text)]/90", proseFontClass, bodySizeClass)}>
                <GlossaryText text={sec.simplified} glossary={output.glossary} />
              </p>

              {simplerState?.visible && (simplerState.plainMeaning || simplerState.error) && (
                <div className="mt-3 border-l-2 border-[var(--accent)] pl-3.5 py-0.5 text-sm">
                  {simplerState.error ? (
                    <p className="text-xs text-[var(--danger)]">{simplerState.error}</p>
                  ) : (
                    <>
                      <p className="text-[11px] font-medium text-[var(--accent)] mb-0.5">
                        In simpler words
                      </p>
                      <p className="text-[var(--text)] leading-relaxed">
                        {simplerState.plainMeaning}
                      </p>
                      {simplerState.analogy && (
                        <p className="mt-1 text-xs italic text-[var(--text-muted)]">
                          Think of it as: {simplerState.analogy}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}

              {sec.keyPoints.length > 0 && (
                <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-subtle)]">
                  {sec.keyPoints.join("  ·  ")}
                </p>
              )}
            </article>
          );
        })}
        </div>
      )}
    </section>
  );

  const renderActionsAndGlossary = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {(output.actionItems.length > 0 || customActions.length > 0) && (
          <section
            id="sec-actions"
            className="scroll-mt-4 xl:col-span-7 rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
          >
            <div className="border-b border-[var(--border)] px-5 py-3 flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                Action items &amp; deadlines
              </h2>
              <span className="text-[11px] tabular-nums text-[var(--text-subtle)]">
                {output.actionItems.filter((_, i) => checkedActions[i]).length +
                  customActions.filter((c) => c.done).length}
                /{output.actionItems.length + customActions.length} done
              </span>
            </div>
            <div className="divide-y divide-[var(--border)]">
              {output.actionItems.map((item, idx) => {
                const done = Boolean(checkedActions[idx]);
                return (
                  <div
                    key={`ai-${idx}`}
                    className="flex w-full items-start gap-3 px-5 py-3 text-left transition hover:bg-[var(--surface-subtle)]/35"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleAction(idx)}
                      aria-label={done ? "Mark action incomplete" : "Mark action complete"}
                      className={cn(
                        "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition cursor-pointer",
                        done
                          ? "border-[var(--accent)] bg-[var(--accent)] text-white dark:text-[var(--bg)]"
                          : "border-[var(--text-subtle)]/50 bg-transparent"
                      )}
                    >
                      {done && <Check className="h-3 w-3 stroke-[2.5]" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onToggleAction(idx)}
                        className={cn(
                          "text-left text-sm cursor-pointer",
                          done
                            ? "line-through text-[var(--text-subtle)]"
                            : "text-[var(--text)] font-medium"
                        )}
                      >
                        {item.task}
                      </button>
                      <p className="mt-0.5 text-xs text-[var(--text-subtle)] tabular-nums">
                        {[item.dueDateOrTiming, item.owner].filter(Boolean).join(" · ")}
                        {item.reference && (
                          <>
                            {(item.dueDateOrTiming || item.owner) && " · "}
                            {renderRefLink(item.reference)}
                          </>
                        )}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 text-[11px] font-medium capitalize",
                        item.priority === "high"
                          ? "text-[var(--danger)]"
                          : item.priority === "medium"
                          ? "text-[var(--warn)]"
                          : "text-[var(--text-subtle)]"
                      )}
                    >
                      {item.priority}
                    </span>
                  </div>
                );
              })}

              {customActions.map((ca) => (
                <div
                  key={ca.id}
                  className="flex w-full items-start gap-3 px-5 py-3 text-left transition hover:bg-[var(--surface-subtle)]/35"
                >
                  <button
                    type="button"
                    onClick={() => onToggleCustomAction?.(ca.id)}
                    aria-label={ca.done ? "Mark action incomplete" : "Mark action complete"}
                    className={cn(
                      "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition cursor-pointer",
                      ca.done
                        ? "border-[var(--accent)] bg-[var(--accent)] text-white dark:text-[var(--bg)]"
                        : "border-[var(--text-subtle)]/50 bg-transparent"
                    )}
                  >
                    {ca.done && <Check className="h-3 w-3 stroke-[2.5]" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        "text-sm",
                        ca.done ? "line-through text-[var(--text-subtle)]" : "text-[var(--text)] font-medium"
                      )}
                    >
                      {ca.task}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-subtle)]">Added by you</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteCustomAction?.(ca.id)}
                    aria-label="Remove custom action"
                    className="p-1 text-[var(--text-subtle)] hover:text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Personal notes panel */}
        <section
          className={cn(
            "rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden flex flex-col",
            output.actionItems.length > 0 ? "xl:col-span-5" : "xl:col-span-12"
          )}
        >
          <div className="border-b border-[var(--border)] px-5 py-3 flex items-center justify-between gap-2">
            <label
              htmlFor="doc-notes"
              className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]"
            >
              Your notes
            </label>
            <span className="text-[11px] text-[var(--text-subtle)]">Saved locally</span>
          </div>
          <textarea
            id="doc-notes"
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            rows={5}
            placeholder="Reminders, questions for a lawyer or doctor, key takeaways…"
            className="flex-1 w-full bg-transparent px-5 py-3.5 text-sm leading-relaxed text-[var(--text)] placeholder:text-[var(--text-subtle)] outline-none resize-y custom-scroll"
          />
        </section>
      </div>

      {/* Glossary panel */}
      <section
        id="sec-glossary"
        className="scroll-mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
      >
        <div className="border-b border-[var(--border)] px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
            Glossary
          </h2>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-subtle)]" />
            <input
              type="text"
              value={glossaryQuery}
              onChange={(e) => setGlossaryQuery(e.target.value)}
              placeholder="Filter terms…"
              className="h-7 rounded-md border border-[var(--border)] bg-[var(--bg)] pl-7 pr-2.5 text-xs text-[var(--text)] placeholder:text-[var(--text-subtle)] outline-none focus:border-[var(--text-muted)]"
            />
          </div>
        </div>
        {filteredGlossary.length === 0 ? (
          <p className="px-5 py-6 text-sm text-[var(--text-subtle)]">No matching terms.</p>
        ) : (
          <dl className="divide-y divide-[var(--border)]">
            {filteredGlossary.map((g, idx) => (
              <div key={idx} className="px-5 py-3.5">
                <dt className="text-sm font-semibold text-[var(--text)]">{g.term}</dt>
                <dd className={cn("mt-1 text-[var(--text-muted)]", proseFontClass, bodySizeClass)}>
                  {g.definition}
                </dd>
                {g.analogy && (
                  <dd className="mt-1 text-xs italic text-[var(--text-subtle)]">
                    Think of it as: {g.analogy}
                  </dd>
                )}
              </div>
            ))}
          </dl>
        )}
      </section>
    </div>
  );

  return (
    <div className="flex h-full flex-col bg-[var(--bg)]">
      {/* Navigation bar */}
      <div className="no-print flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6 overflow-x-auto shrink-0">
        {isScrollMode ? (
          <div className="flex items-center gap-5">
            {(
              [
                { label: "Dashboard", active: tab !== "ask", action: () => switchTab("summary") },
                {
                  label: "Sections",
                  active: false,
                  action: () => {
                    setTab("summary");
                    setTimeout(() => jumpToAnchor("sec-sections"), 20);
                  },
                },
                {
                  label: "Actions",
                  active: false,
                  action: () => {
                    setTab("summary");
                    setTimeout(() => jumpToAnchor("sec-actions"), 20);
                  },
                },
                {
                  label: "Glossary",
                  active: false,
                  action: () => {
                    setTab("summary");
                    setTimeout(() => jumpToAnchor("sec-glossary"), 20);
                  },
                },
              ] as const
            ).map(({ label, active, action }) => (
              <button
                key={label}
                type="button"
                onClick={action}
                className={cn(
                  "relative py-2.5 text-xs sm:text-[13px] font-medium whitespace-nowrap transition cursor-pointer",
                  active
                    ? "text-[var(--text)]"
                    : "text-[var(--text-subtle)] hover:text-[var(--text-muted)]"
                )}
              >
                {label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[var(--text)]" />
                )}
              </button>
            ))}
            <button
              type="button"
              onClick={() => switchTab("ask")}
              className={cn(
                "relative flex items-center gap-1.5 py-2.5 text-xs sm:text-[13px] font-medium whitespace-nowrap transition cursor-pointer",
                tab === "ask"
                  ? "text-[var(--text)]"
                  : "text-[var(--text-subtle)] hover:text-[var(--text-muted)]"
              )}
            >
              Ask
              {chatMessages.length > 0 && (
                <span className="text-[11px] tabular-nums text-[var(--text-subtle)]">
                  {chatMessages.length}
                </span>
              )}
              {tab === "ask" && (
                <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[var(--text)]" />
              )}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-6">
            {tabs.map(({ id, label, count }) => (
              <button
                key={id}
                type="button"
                onClick={() => switchTab(id)}
                className={cn(
                  "relative flex items-center gap-1.5 py-2.5 text-xs sm:text-[13px] font-medium whitespace-nowrap transition cursor-pointer",
                  tab === id
                    ? "text-[var(--text)]"
                    : "text-[var(--text-subtle)] hover:text-[var(--text-muted)]"
                )}
              >
                {label}
                {typeof count === "number" && count > 0 && (
                  <span className="text-[11px] tabular-nums text-[var(--text-subtle)]">
                    {count}
                  </span>
                )}
                {tab === id && (
                  <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[var(--text)]" />
                )}
              </button>
            ))}
          </div>
        )}
        {isSamplePreview && (
          <span className="hidden md:inline rounded bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-subtle)] whitespace-nowrap">
            Sample preview
          </span>
        )}
      </div>

      {/* Subtle 2px reading progress line */}
      {isScrollable && tab !== "ask" && (
        <div className="no-print h-[2px] w-full bg-[var(--border)]/40 shrink-0">
          <div
            className="h-full bg-[var(--accent)] transition-[width] duration-75"
            style={{ width: `${readProgress}%` }}
          />
        </div>
      )}

      {/* Main dashboard content pane */}
      <div
        ref={scrollPaneRef}
        onScroll={updateScrollProgress}
        className="relative flex-1 overflow-y-auto custom-scroll p-4 sm:p-6"
      >
        {showingAll && (
          <div className={cn("mx-auto space-y-5 pb-6", containerWidth)}>
            {renderSummaryContent()}
            {renderSectionsContent()}
            {renderActionsAndGlossary()}
          </div>
        )}

        {!isScrollMode && tab === "summary" && (
          <div className={cn("mx-auto pb-6", containerWidth)}>{renderSummaryContent()}</div>
        )}

        {!isScrollMode && tab === "sections" && (
          <div className={cn("mx-auto pb-6", containerWidth)}>{renderSectionsContent()}</div>
        )}

        {!isScrollMode && tab === "glossary" && (
          <div className={cn("mx-auto pb-6", containerWidth)}>{renderActionsAndGlossary()}</div>
        )}

        {tab === "ask" && (
          <div className={cn("mx-auto flex h-full flex-col justify-between gap-4", containerWidth)}>
            <div className="space-y-3">
              {chatMessages.length === 0 && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                  <div className="p-5">
                    <h3 className="text-sm font-semibold text-[var(--text)]">
                      Ask anything about this document
                    </h3>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      Answers stay strictly grounded in the uploaded file with clickable source references.
                    </p>
                  </div>
                  {output.questionsToAsk.length > 0 && (
                    <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                      {output.questionsToAsk.map((q, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSend(q)}
                          className="flex w-full items-baseline justify-between gap-4 px-5 py-3 text-left text-[13px] text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)]/40 hover:text-[var(--text)] cursor-pointer group"
                        >
                          <span>{q}</span>
                          <span className="shrink-0 text-[11px] font-medium text-[var(--text-subtle)] group-hover:text-[var(--accent)]">
                            Ask →
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    msg.role === "user"
                      ? "ml-auto max-w-[85%] rounded-xl bg-[var(--surface-subtle)] px-4 py-2.5 text-sm text-[var(--text)]"
                      : "mr-auto max-w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-[var(--text)]"
                  )}
                >
                  <p
                    className={cn(
                      "whitespace-pre-wrap",
                      msg.role === "assistant" ? cn(proseFontClass, bodySizeClass) : "text-sm"
                    )}
                  >
                    {msg.content}
                  </p>
                  {msg.citations && msg.citations.length > 0 && (
                    <p className="mt-2 pt-2 border-t border-[var(--border)]/60 text-[11px] text-[var(--text-subtle)]">
                      Sources:{" "}
                      {msg.citations.map((c, cIdx) => (
                        <span key={cIdx}>
                          {cIdx > 0 && ", "}
                          {renderRefLink(c)}
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              ))}

              {chatLoading && (
                <div className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs text-[var(--text-subtle)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Checking the document…
                </div>
              )}

              {chatError && (
                <p className="rounded-lg border border-[var(--danger)]/30 bg-[var(--surface)] px-4 py-2.5 text-xs text-[var(--danger)]">
                  {chatError}
                </p>
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend(questionInput);
              }}
              className="sticky bottom-0 flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5"
            >
              <input
                ref={askInputRef}
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="Ask a question about this document… (press /)"
                className="flex-1 bg-transparent py-1.5 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] outline-none"
              />
              <button
                type="submit"
                disabled={chatLoading || !questionInput.trim()}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--text)] text-[var(--bg)] transition hover:opacity-90 disabled:opacity-35 cursor-pointer"
                aria-label="Send question"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Floating compact Ask button on mobile when reading long content */}
      {tab !== "ask" && (
        <button
          type="button"
          onClick={() => {
            setTab("ask");
            setTimeout(() => {
              scrollPaneRef.current?.scrollTo({ top: scrollPaneRef.current.scrollHeight });
              askInputRef.current?.focus();
            }, 40);
          }}
          className="no-print lg:hidden fixed bottom-5 right-5 z-30 inline-flex items-center gap-1.5 rounded-full bg-[var(--text)] px-3.5 py-2.5 text-xs font-medium text-[var(--bg)] shadow-lg transition hover:opacity-90 cursor-pointer"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          <span>Ask</span>
        </button>
      )}
    </div>
  );
}
