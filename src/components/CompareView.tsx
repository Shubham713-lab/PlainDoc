"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Download,
  Link2,
  Loader2,
  Menu,
  Printer,
} from "lucide-react";
import { buildCompareStandaloneHtmlReport } from "@/lib/exportHtml";
import { OUTPUT_LANGUAGES, type CompareResult, type OutputLanguage } from "@/lib/types";
import { buildCompareMarkdownReport, cn } from "@/lib/utils";
import { DropdownMenu } from "./DropdownMenu";
import { ThemeToggle } from "./ThemeToggle";

type ChangeFilter = "all" | "worse" | "better" | "added" | "removed" | "modified";

interface CompareViewProps {
  titleA: string;
  titleB: string;
  result: CompareResult | null;
  language: OutputLanguage;
  isLoading: boolean;
  error: string | null;
  isSamplePreview?: boolean;
  aiConfigured: boolean;
  onBack: () => void;
  onLanguageChange: (language: OutputLanguage) => void;
  onRetry: () => void;
  onOpenMobileMenu?: () => void;
  onNotify?: (message: string) => void;
  onShareLink?: () => Promise<void>;
}

export function CompareView({
  titleA,
  titleB,
  result,
  language,
  isLoading,
  error,
  isSamplePreview,
  aiConfigured,
  onBack,
  onLanguageChange,
  onRetry,
  onOpenMobileMenu,
  onNotify,
  onShareLink,
}: CompareViewProps) {
  const [filter, setFilter] = useState<ChangeFilter>("all");
  const [exportOpen, setExportOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) setExportOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExportOpen(false);
      }
    };
    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, []);

  const filteredChanges = useMemo(() => {
    if (!result) return [];
    if (filter === "all") return result.changes;
    if (filter === "worse" || filter === "better") {
      return result.changes.filter((c) => c.impact === filter);
    }
    return result.changes.filter((c) => c.category === filter);
  }, [result, filter]);

  const handleCopy = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(buildCompareMarkdownReport(titleA, titleB, result, language));
    setCopied(true);
    onNotify?.("Comparison Markdown copied");
    setTimeout(() => {
      setCopied(false);
      setExportOpen(false);
    }, 1000);
  };

  const handleDownloadHtml = () => {
    if (!result) return;
    const html = buildCompareStandaloneHtmlReport(titleA, titleB, result, language);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "document-comparison.html";
    a.click();
    URL.revokeObjectURL(url);
    setExportOpen(false);
    onNotify?.("Downloaded standalone HTML");
  };

  const handleDownload = () => {
    if (!result) return;
    const md = buildCompareMarkdownReport(titleA, titleB, result, language);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "document-comparison.md";
    a.click();
    URL.revokeObjectURL(url);
    setExportOpen(false);
  };

  const filterCounts = useMemo(() => {
    if (!result) return { all: 0, worse: 0, better: 0, added: 0, removed: 0, modified: 0 };
    return {
      all: result.changes.length,
      worse: result.changes.filter((c) => c.impact === "worse").length,
      better: result.changes.filter((c) => c.impact === "better").length,
      added: result.changes.filter((c) => c.category === "added").length,
      removed: result.changes.filter((c) => c.category === "removed").length,
      modified: result.changes.filter((c) => c.category === "modified").length,
    };
  }, [result]);

  const filters: Array<{ id: ChangeFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: filterCounts.all },
    { id: "worse", label: "Worse", count: filterCounts.worse },
    { id: "better", label: "Better", count: filterCounts.better },
    { id: "added", label: "Added", count: filterCounts.added },
    { id: "removed", label: "Removed", count: filterCounts.removed },
    { id: "modified", label: "Modified", count: filterCounts.modified },
  ];

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      {/* Dashboard Compare Header */}
      <header className="no-print flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-3 sm:px-5 h-14 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className="lg:hidden inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-[var(--text-subtle)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Compare</span>
          </button>
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to compare"
            className="sm:hidden inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="hidden sm:inline text-[var(--text-subtle)]/60 text-xs">/</span>
          <div className="flex items-center gap-1.5 min-w-0 text-sm">
            <span className="truncate font-medium text-[var(--text-muted)] max-w-[130px] sm:max-w-[200px]">
              {titleA}
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-subtle)]" />
            <span className="truncate font-semibold text-[var(--text)] max-w-[130px] sm:max-w-[200px]">
              {titleB}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <DropdownMenu
            value={language}
            options={OUTPUT_LANGUAGES.map((lang) => ({ value: lang, label: lang }))}
            onChange={onLanguageChange}
            ariaLabel="Output language"
            className="hidden sm:block"
          />

          {result && (
            <div ref={exportRef} className="relative">
              <button
                type="button"
                onClick={() => setExportOpen((p) => !p)}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <span>Export</span>
                <ChevronDown className="h-3 w-3" />
              </button>
              {exportOpen && (
                <div className="absolute right-0 top-10 z-30 w-44 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-md text-xs">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-[var(--ok)]" /> : <Copy className="h-3.5 w-3.5 text-[var(--text-subtle)]" />}
                    {copied ? "Copied!" : "Copy Markdown"}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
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
                    onClick={() => {
                      setExportOpen(false);
                      window.print();
                    }}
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

      {/* Main dashboard diff grid */}
      <main className="flex-1 overflow-y-auto custom-scroll">
        <div className="mx-auto w-full max-w-5xl p-4 sm:p-6 space-y-5">
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)] mb-3" />
            <p className="text-sm font-medium text-[var(--text)]">Comparing both versions…</p>
            <p className="mt-1 text-xs text-[var(--text-subtle)]">
              Highlighting meaningful changes, risks, and cost shifts in {language}.
            </p>
          </div>
        )}

        {!isLoading && error && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <AlertTriangle className="h-5 w-5 text-[var(--danger)] mb-3" />
            <h2 className="text-sm font-semibold text-[var(--text)]">Couldn&apos;t compare yet</h2>
            <p className="mt-1.5 max-w-md text-sm text-[var(--text-muted)]">{error}</p>
            {!aiConfigured && (
              <p className="mt-3 text-xs text-[var(--text-subtle)]">
                Add <code className="font-mono">GEMINI_API_KEY</code> to <code className="font-mono">.env.local</code> for live comparisons.
              </p>
            )}
            <button
              type="button"
              onClick={onRetry}
              className="mt-5 rounded-lg bg-[var(--text)] px-4 py-2 text-xs font-medium text-[var(--bg)] hover:opacity-90 cursor-pointer"
            >
              Try again
            </button>
          </div>
        )}

        {!isLoading && !error && result && (
          <>
            {/* Verdict summary panel */}
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span
                  className={cn(
                    "text-xs font-semibold",
                    result.verdict === "favorable"
                      ? "text-[var(--ok)]"
                      : result.verdict === "unfavorable"
                      ? "text-[var(--danger)]"
                      : result.verdict === "caution"
                      ? "text-[var(--warn)]"
                      : "text-[var(--text-muted)]"
                  )}
                >
                  {result.verdictLabel}
                </span>
                {isSamplePreview && (
                  <span className="rounded bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-subtle)]">
                    Sample preview
                  </span>
                )}
              </div>
              <p className="font-serif text-[19px] sm:text-[21px] leading-[1.48] tracking-[-0.01em] text-[var(--text)]">
                {result.summary}
              </p>
              {result.disclaimer && (
                <p className="mt-3.5 pt-3 border-t border-[var(--border)] text-xs text-[var(--text-subtle)]">
                  {result.disclaimer}
                </p>
              )}
            </section>

            {/* Key changes in numbers panel */}
            {result.changedMetrics.length > 0 && (
              <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                <div className="border-b border-[var(--border)] px-5 py-3">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                    Key changes in numbers
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm tabular-nums">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--bg)]/40 text-[11px] font-medium uppercase tracking-wider text-[var(--text-subtle)]">
                        <th className="py-2.5 pl-5 pr-3">Item</th>
                        <th className="py-2.5 px-3">Before</th>
                        <th className="py-2.5 pl-3 pr-5 text-right">After</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {result.changedMetrics.map((m, idx) => (
                        <tr key={idx}>
                          <td className="py-3 pl-5 pr-3 font-medium text-[var(--text)]">{m.label}</td>
                          <td className="py-3 px-3 text-xs sm:text-sm text-[var(--text-subtle)] line-through decoration-[var(--border)]">
                            {m.before}
                          </td>
                          <td
                            className={cn(
                              "py-3 pl-3 pr-5 text-right font-semibold",
                              m.impact === "worse"
                                ? "text-[var(--warn)]"
                                : m.impact === "better"
                                ? "text-[var(--ok)]"
                                : "text-[var(--text)]"
                            )}
                          >
                            {m.after}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* What changed panel with segmented filters */}
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                  What changed ({filteredChanges.length})
                </h2>
                <div className="no-print flex flex-wrap items-center gap-1 text-xs">
                  {filters.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilter(f.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition cursor-pointer",
                        filter === f.id
                          ? "bg-[var(--surface-subtle)] text-[var(--text)]"
                          : f.count === 0
                          ? "text-[var(--text-subtle)]/55 hover:text-[var(--text-muted)]"
                          : "text-[var(--text-subtle)] hover:text-[var(--text)]"
                      )}
                    >
                      <span>{f.label}</span>
                      <span className="text-[10px] tabular-nums opacity-75">{f.count}</span>
                    </button>
                  ))}
                </div>
              </div>

              {filteredChanges.length === 0 ? (
                <p className="px-5 py-8 text-sm text-[var(--text-subtle)] text-center">
                  No changes match this filter.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {filteredChanges.map((c, idx) => (
                    <div
                      key={idx}
                      className={cn(
                        "px-5 py-4 border-l-2",
                        c.impact === "worse"
                          ? "border-l-[var(--warn)]"
                          : c.impact === "better"
                          ? "border-l-[var(--ok)]"
                          : "border-l-transparent"
                      )}
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-[14.5px] font-semibold text-[var(--text)]">{c.title}</h3>
                        <span className="text-[11px] capitalize text-[var(--text-subtle)]">
                          {c.category}
                          {c.reference ? ` · ${c.reference}` : ""}
                        </span>
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--text-muted)]">
                        {c.explanation}
                      </p>
                      {(c.before || c.after) && (
                        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs leading-relaxed">
                          {c.before && (
                            <div className="rounded-lg bg-[var(--bg)] px-3 py-2 text-[var(--text-subtle)]">
                              <span className="block text-[10px] font-semibold uppercase tracking-wider mb-0.5">
                                Before
                              </span>
                              <span>{c.before}</span>
                            </div>
                          )}
                          {c.after && (
                            <div className="rounded-lg bg-[var(--bg)] px-3 py-2 text-[var(--text)]">
                              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-subtle)] mb-0.5">
                                After
                              </span>
                              <span>{c.after}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Bottom 2-column row: Unchanged | Suggested next step */}
            {(result.unchangedHighlights.length > 0 || result.recommendation) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {result.unchangedHighlights.length > 0 && (
                  <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                    <div className="border-b border-[var(--border)] px-5 py-3">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                        What stayed the same
                      </h2>
                    </div>
                    <ul className="divide-y divide-[var(--border)]/70 px-5 text-sm text-[var(--text-muted)]">
                      {result.unchangedHighlights.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 py-3">
                          <span className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--text-subtle)]/50" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {result.recommendation && (
                  <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                    <div className="border-b border-[var(--border)] px-5 py-3">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                        Suggested next step
                      </h2>
                    </div>
                    <p className="p-5 font-serif text-[16px] leading-[1.68] text-[var(--text)]">
                      {result.recommendation}
                    </p>
                  </section>
                )}
              </div>
            )}
          </>
        )}
        </div>
      </main>
    </div>
  );
}
