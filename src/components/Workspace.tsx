"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Download,
  Link2,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
} from "lucide-react";
import {
  OUTPUT_LANGUAGES,
  SIMPLIFICATION_MODES,
  type ChatMessage,
  type IngestedDocument,
  type OutputLanguage,
  type SimplificationMode,
  type SimplifiedOutput,
} from "@/lib/types";
import { buildStandaloneHtmlReport } from "@/lib/exportHtml";
import { buildMarkdownReport, cn, makeId } from "@/lib/utils";
import { DropdownMenu } from "./DropdownMenu";
import { OriginalViewer } from "./OriginalViewer";
import { SimplifiedReader, type ReaderPrefs } from "./SimplifiedReader";
import { ThemeToggle } from "./ThemeToggle";

const READER_PREFS_KEY = "plaindoc-reader-prefs-v1";
const PANE_WIDTH_KEY = "plaindoc-pane-width-v1";
const DOC_META_KEY = "plaindoc-doc-meta-v1";
const DEFAULT_PANE_WIDTH = 43;

export interface CustomActionItem {
  id: string;
  task: string;
  priority: "high" | "medium" | "low";
  done?: boolean;
}

interface DocMeta {
  checkedActions: Record<number, boolean>;
  notes: string;
  customActions?: CustomActionItem[];
}

const DEFAULT_PREFS: ReaderPrefs = {
  fontFamily: "serif",
  fontSize: "md",
  width: "comfortable",
  layout: "tabs",
};

function readAllDocMeta(): Record<string, DocMeta> {
  try {
    const raw = localStorage.getItem(DOC_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, DocMeta>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeDocMeta(docId: string, meta: DocMeta) {
  try {
    const all = readAllDocMeta();
    all[docId] = meta;
    localStorage.setItem(DOC_META_KEY, JSON.stringify(all));
  } catch {}
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable;
}

interface WorkspaceProps {
  document: IngestedDocument;
  output: SimplifiedOutput | null;
  mode: SimplificationMode;
  language: OutputLanguage;
  isLoading: boolean;
  error: string | null;
  isSamplePreview?: boolean;
  aiConfigured: boolean;
  chatMessages: ChatMessage[];
  chatLoading: boolean;
  chatError: string | null;
  onBack: () => void;
  onModeChange: (mode: SimplificationMode) => void;
  onLanguageChange: (language: OutputLanguage) => void;
  onAskQuestion: (question: string) => Promise<void>;
  onExplainSelection: (selection: string) => Promise<{
    plainMeaning: string;
    analogy: string;
    whyItMatters: string;
  }>;
  onRetrySimplify: () => void;
  onOpenMobileMenu?: () => void;
  backLabel?: string;
  onNotify?: (message: string) => void;
  streamingStage?: string | null;
  streamingTldr?: string | null;
  onShareLink?: () => Promise<void>;
}

export function Workspace({
  document: doc,
  output,
  mode,
  language,
  isLoading,
  error,
  isSamplePreview,
  aiConfigured,
  chatMessages,
  chatLoading,
  chatError,
  onBack,
  onModeChange,
  onLanguageChange,
  onAskQuestion,
  onExplainSelection,
  onRetrySimplify,
  onOpenMobileMenu,
  backLabel = "Overview",
  onNotify,
  streamingStage,
  streamingTldr,
  onShareLink,
}: WorkspaceProps) {
  const [showOriginal, setShowOriginal] = useState(true);
  const [paneWidth, setPaneWidth] = useState(DEFAULT_PANE_WIDTH);
  const [isDragging, setIsDragging] = useState(false);
  const [mobilePane, setMobilePane] = useState<"simplified" | "original">("simplified");
  const [copied, setCopied] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [readerPrefs, setReaderPrefs] = useState<ReaderPrefs>(DEFAULT_PREFS);
  const [checkedActions, setCheckedActions] = useState<Record<number, boolean>>({});
  const [notes, setNotes] = useState("");
  const [customActions, setCustomActions] = useState<CustomActionItem[]>([]);
  const [focusAskSignal, setFocusAskSignal] = useState(0);
  const [highlightedRef, setHighlightedRef] = useState<{ reference: string; nonce: number } | null>(
    null
  );

  const exportRef = useRef<HTMLDivElement>(null);
  const prefsRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  // Load persisted reader prefs and pane width once
  useEffect(() => {
    try {
      const saved = localStorage.getItem(READER_PREFS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<ReaderPrefs>;
        setReaderPrefs({
          fontFamily: parsed.fontFamily === "sans" ? "sans" : "serif",
          fontSize: parsed.fontSize === "sm" || parsed.fontSize === "lg" ? parsed.fontSize : "md",
          width: parsed.width === "wide" ? "wide" : "comfortable",
          layout: parsed.layout === "scroll" ? "scroll" : "tabs",
        });
      }
      const savedWidth = Number(localStorage.getItem(PANE_WIDTH_KEY));
      if (Number.isFinite(savedWidth) && savedWidth >= 25 && savedWidth <= 65) {
        setPaneWidth(savedWidth);
      }
    } catch {}
  }, []);

  // Load persisted checklist, notes & custom actions whenever active doc changes
  useEffect(() => {
    const meta = readAllDocMeta()[doc.id];
    setCheckedActions(meta?.checkedActions ?? {});
    setNotes(meta?.notes ?? "");
    setCustomActions(meta?.customActions ?? []);
    setHighlightedRef(null);
  }, [doc.id]);

  const handleJumpToReference = (reference: string) => {
    setShowOriginal(true);
    if (window.innerWidth < 1024) {
      setMobilePane("original");
    }
    setHighlightedRef((prev) => ({ reference, nonce: (prev?.nonce ?? 0) + 1 }));
  };

  // Drag-to-resize split pane
  useEffect(() => {
    if (!isDragging) return;

    const handleMove = (e: MouseEvent) => {
      const rect = mainRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(65, Math.max(25, Math.round(rawPct * 10) / 10));
      setPaneWidth(clamped);
    };

    const handleUp = () => {
      setIsDragging(false);
      setPaneWidth((current) => {
        try {
          localStorage.setItem(PANE_WIDTH_KEY, String(current));
        } catch {}
        return current;
      });
    };

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };
  }, [isDragging]);

  // Click-outside + keyboard shortcuts
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
      if (prefsRef.current && !prefsRef.current.contains(e.target as Node)) {
        setPrefsOpen(false);
      }
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExportOpen(false);
        setPrefsOpen(false);
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) {
        return;
      }

      if (e.key === "[") {
        e.preventDefault();
        setShowOriginal((prev) => !prev);
      } else if (e.key === "/") {
        e.preventDefault();
        setMobilePane("simplified");
        setFocusAskSignal((s) => s + 1);
      } else if (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4") {
        const modeItem = SIMPLIFICATION_MODES[Number(e.key) - 1];
        if (modeItem) {
          e.preventDefault();
          onModeChange(modeItem.id);
        }
      }
    };

    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [onModeChange]);

  const updatePrefs = (patch: Partial<ReaderPrefs>) => {
    setReaderPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(READER_PREFS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleToggleAction = (idx: number) => {
    setCheckedActions((prev) => {
      const next = { ...prev, [idx]: !prev[idx] };
      writeDocMeta(doc.id, { checkedActions: next, notes, customActions });
      return next;
    });
  };

  const handleNotesChange = (value: string) => {
    setNotes(value);
    writeDocMeta(doc.id, { checkedActions, notes: value, customActions });
  };

  const handleSaveNoteFromSelection = (selection: string) => {
    const excerpt = `> "${selection.slice(0, 260).trim()}"`;
    const nextNotes = notes.trim() ? `${notes.trim()}\n\n${excerpt}` : excerpt;
    handleNotesChange(nextNotes);
    onNotify?.("Saved selection to notes");
  };

  const handleAddActionFromSelection = (selection: string) => {
    const task = `Review: ${selection.replace(/\s+/g, " ").trim().slice(0, 110)}`;
    setCustomActions((prev) => {
      const next = [...prev, { id: makeId("act"), task, priority: "medium" as const, done: false }];
      writeDocMeta(doc.id, { checkedActions, notes, customActions: next });
      return next;
    });
    onNotify?.("Added to Pending actions");
  };

  const handleToggleCustomAction = (id: string) => {
    setCustomActions((prev) => {
      const next = prev.map((a) => (a.id === id ? { ...a, done: !a.done } : a));
      writeDocMeta(doc.id, { checkedActions, notes, customActions: next });
      return next;
    });
  };

  const handleDeleteCustomAction = (id: string) => {
    setCustomActions((prev) => {
      const next = prev.filter((a) => a.id !== id);
      writeDocMeta(doc.id, { checkedActions, notes, customActions: next });
      return next;
    });
  };

  const handleDownloadHtml = () => {
    if (!output) return;
    const html = buildStandaloneHtmlReport(doc, output, mode, language, { checkedActions, notes });
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${doc.title.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase()}-summary.html`;
    a.click();
    URL.revokeObjectURL(url);
    setExportOpen(false);
    onNotify?.("Downloaded standalone HTML");
  };

  const handleCopyMarkdown = async () => {
    if (!output) return;
    const md = buildMarkdownReport(doc, output, mode, language, { checkedActions, notes });
    await navigator.clipboard.writeText(md);
    setCopied(true);
    onNotify?.("Markdown copied to clipboard");
    setTimeout(() => {
      setCopied(false);
      setExportOpen(false);
    }, 1000);
  };

  const handleDownloadMarkdown = () => {
    if (!output) return;
    const md = buildMarkdownReport(doc, output, mode, language, { checkedActions, notes });
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${doc.title.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase()}-simplified.md`;
    a.click();
    URL.revokeObjectURL(url);
    setExportOpen(false);
  };

  const handlePrint = () => {
    setExportOpen(false);
    window.print();
  };

  const resetPaneWidth = () => {
    setPaneWidth(DEFAULT_PANE_WIDTH);
    try {
      localStorage.setItem(PANE_WIDTH_KEY, String(DEFAULT_PANE_WIDTH));
    } catch {}
  };

  return (
    <div
      className={cn(
        "flex h-screen flex-col overflow-hidden bg-[var(--bg)]",
        isDragging && "select-none cursor-col-resize"
      )}
    >
      {/* Dashboard Workspace Header */}
      <header className="no-print flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-3 sm:px-4 h-14 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className="lg:hidden inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-[var(--text-subtle)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer shrink-0"
            title={`Back to ${backLabel}`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </button>
          <button
            type="button"
            onClick={onBack}
            className="sm:hidden inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
            aria-label={`Back to ${backLabel}`}
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <span className="hidden sm:inline text-[var(--text-subtle)]/60 text-xs">/</span>

          <div className="min-w-0 flex items-center gap-2 text-sm">
            <h1 className="truncate font-semibold text-[var(--text)]">{doc.title}</h1>
            {output?.categoryLabel && (
              <span className="hidden xl:inline shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                {output.categoryLabel}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowOriginal((prev) => !prev)}
            className="hidden lg:inline-flex h-7 w-7 ml-1 shrink-0 items-center justify-center rounded-md text-[var(--text-subtle)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
            aria-label={showOriginal ? "Hide original document" : "Show original document"}
            title={showOriginal ? "Focus mode (hide original)  [" : "Show original document  ["}
          >
            {showOriginal ? <PanelLeftClose className="h-3.5 w-3.5" /> : <PanelLeftOpen className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <DropdownMenu
            value={mode}
            options={SIMPLIFICATION_MODES.map((m) => ({
              value: m.id,
              label: m.label,
              description: m.description,
            }))}
            onChange={onModeChange}
            ariaLabel="Simplification style"
          />

          <DropdownMenu
            value={language}
            options={OUTPUT_LANGUAGES.map((lang) => ({ value: lang, label: lang }))}
            onChange={onLanguageChange}
            ariaLabel="Output language"
            className="hidden sm:block"
          />

          {/* Reader preferences popover (Aa) */}
          <div ref={prefsRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setPrefsOpen((prev) => !prev);
                setExportOpen(false);
              }}
              className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-md border text-xs font-serif font-semibold transition cursor-pointer",
                prefsOpen
                  ? "border-[var(--text-muted)] bg-[var(--surface-subtle)] text-[var(--text)]"
                  : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:text-[var(--text)]"
              )}
              title="Reading settings"
              aria-label="Reading settings"
            >
              Aa
            </button>

            {prefsOpen && (
              <div className="absolute right-0 top-10 z-30 w-60 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 shadow-md space-y-3 text-xs">
                <div>
                  <span className="block text-[11px] text-[var(--text-subtle)] mb-1.5">View</span>
                  <div className="grid grid-cols-2 gap-1 rounded-md bg-[var(--surface-subtle)] p-0.5">
                    {(
                      [
                        { id: "tabs", label: "Tabs" },
                        { id: "scroll", label: "All in one" },
                      ] as const
                    ).map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => updatePrefs({ layout: l.id })}
                        className={cn(
                          "rounded py-1 font-medium transition cursor-pointer",
                          readerPrefs.layout === l.id
                            ? "bg-[var(--surface)] text-[var(--text)]"
                            : "text-[var(--text-subtle)] hover:text-[var(--text)]"
                        )}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] text-[var(--text-subtle)] mb-1.5">Font</span>
                  <div className="grid grid-cols-2 gap-1 rounded-md bg-[var(--surface-subtle)] p-0.5">
                    {(["serif", "sans"] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => updatePrefs({ fontFamily: f })}
                        className={cn(
                          "rounded py-1 font-medium capitalize transition cursor-pointer",
                          f === "serif" ? "font-serif" : "font-sans",
                          readerPrefs.fontFamily === f
                            ? "bg-[var(--surface)] text-[var(--text)]"
                            : "text-[var(--text-subtle)] hover:text-[var(--text)]"
                        )}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] text-[var(--text-subtle)] mb-1.5">Text size</span>
                  <div className="grid grid-cols-3 gap-1 rounded-md bg-[var(--surface-subtle)] p-0.5">
                    {(
                      [
                        { id: "sm", label: "S" },
                        { id: "md", label: "M" },
                        { id: "lg", label: "L" },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => updatePrefs({ fontSize: s.id })}
                        className={cn(
                          "rounded py-1 font-medium transition cursor-pointer",
                          readerPrefs.fontSize === s.id
                            ? "bg-[var(--surface)] text-[var(--text)]"
                            : "text-[var(--text-subtle)] hover:text-[var(--text)]"
                        )}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] text-[var(--text-subtle)] mb-1.5">Line width</span>
                  <div className="grid grid-cols-2 gap-1 rounded-md bg-[var(--surface-subtle)] p-0.5">
                    {(["comfortable", "wide"] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => updatePrefs({ width: w })}
                        className={cn(
                          "rounded py-1 font-medium capitalize transition cursor-pointer",
                          readerPrefs.width === w
                            ? "bg-[var(--surface)] text-[var(--text)]"
                            : "text-[var(--text-subtle)] hover:text-[var(--text)]"
                        )}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-[var(--border)] pt-2.5 text-[11px] text-[var(--text-subtle)] space-y-1">
                  <div className="flex justify-between">
                    <span>Toggle original</span>
                    <kbd className="font-mono text-[10px] text-[var(--text-muted)]">[</kbd>
                  </div>
                  <div className="flex justify-between">
                    <span>Ask AI</span>
                    <kbd className="font-mono text-[10px] text-[var(--text-muted)]">/</kbd>
                  </div>
                  <div className="flex justify-between">
                    <span>Switch style</span>
                    <kbd className="font-mono text-[10px] text-[var(--text-muted)]">1–4</kbd>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Export dropdown */}
          {output && (
            <div ref={exportRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setExportOpen((prev) => !prev);
                  setPrefsOpen(false);
                }}
                className={cn(
                  "inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition cursor-pointer",
                  exportOpen
                    ? "border-[var(--text-muted)] bg-[var(--surface-subtle)] text-[var(--text)]"
                    : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:text-[var(--text)]"
                )}
              >
                <span>Export</span>
                <ChevronDown className="h-3 w-3" />
              </button>

              {exportOpen && (
                <div className="absolute right-0 top-10 z-30 w-44 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-md text-xs">
                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-[var(--ok)]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
                    )}
                    {copied ? "Copied!" : "Copy Markdown"}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadMarkdown}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
                    Download .md
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadHtml}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
                    Download .html
                  </button>
                  <button
                    type="button"
                    onClick={handlePrint}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
                    Print / Save PDF
                  </button>
                  {onShareLink && (
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        void onShareLink();
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[var(--accent)] border-t border-[var(--border)] mt-1 pt-2 hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      Create share link
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="lg:hidden">
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Mobile pane switcher */}
      <div className="no-print flex lg:hidden border-b border-[var(--border)] bg-[var(--surface)] px-4 gap-6">
        {(
          [
            { id: "simplified", label: "Simplified" },
            { id: "original", label: "Original" },
          ] as const
        ).map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => setMobilePane(id)}
            className={cn(
              "relative py-2.5 text-xs font-medium transition cursor-pointer",
              mobilePane === id ? "text-[var(--text)]" : "text-[var(--text-subtle)]"
            )}
          >
            {label}
            {mobilePane === id && (
              <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[var(--text)]" />
            )}
          </button>
        ))}
      </div>

      {/* Split Pane Main Body */}
      <main ref={mainRef} className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Transparent drag shield so PDF iframes never swallow mousemove */}
        {isDragging && <div className="fixed inset-0 z-50 cursor-col-resize" />}

        <section
          className={cn(
            "no-print h-full min-h-0 shrink-0",
            showOriginal ? "lg:block lg:w-[var(--orig-w)]" : "lg:hidden",
            mobilePane === "original" ? "w-full lg:w-[var(--orig-w)] block" : "hidden"
          )}
          style={{ "--orig-w": `${paneWidth}%` } as React.CSSProperties}
        >
          <div className="h-full w-full">
            <OriginalViewer
              document={doc}
              language={language}
              onExplainSelection={onExplainSelection}
              highlightedRef={highlightedRef}
              onClearHighlight={() => setHighlightedRef(null)}
              onSaveNoteFromSelection={handleSaveNoteFromSelection}
              onAddActionFromSelection={handleAddActionFromSelection}
            />
          </div>
        </section>

        {/* Draggable split divider (desktop only) */}
        {showOriginal && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize document panes"
            onMouseDown={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDoubleClick={resetPaneWidth}
            title="Drag to resize · Double-click to reset"
            className={cn(
              "no-print hidden lg:flex relative w-px shrink-0 bg-[var(--border)] cursor-col-resize group transition-colors",
              isDragging && "bg-[var(--accent)]"
            )}
          >
            <div className="absolute inset-y-0 -left-1.5 -right-1.5 z-10 group-hover:bg-[var(--accent)]/15 transition-colors" />
          </div>
        )}

        <section
          className={cn(
            "print-full h-full min-h-0 flex-1 min-w-0",
            mobilePane === "simplified" ? "block" : "hidden lg:block"
          )}
        >
          <SimplifiedReader
            documentTitle={doc.title}
            extractedText={doc.extractedText}
            sampleId={doc.sampleId}
            mode={mode}
            output={output}
            isLoading={isLoading}
            streamingStage={streamingStage}
            streamingTldr={streamingTldr}
            error={error}
            isSamplePreview={isSamplePreview}
            aiConfigured={aiConfigured}
            language={language}
            chatMessages={chatMessages}
            onAskQuestion={onAskQuestion}
            chatLoading={chatLoading}
            chatError={chatError}
            onRetrySimplify={onRetrySimplify}
            readerPrefs={readerPrefs}
            checkedActions={checkedActions}
            onToggleAction={handleToggleAction}
            customActions={customActions}
            onToggleCustomAction={handleToggleCustomAction}
            onDeleteCustomAction={handleDeleteCustomAction}
            notes={notes}
            onNotesChange={handleNotesChange}
            focusAskSignal={focusAskSignal}
            onJumpToReference={handleJumpToReference}
            onExplainSelection={onExplainSelection}
          />
        </section>
      </main>
    </div>
  );
}
