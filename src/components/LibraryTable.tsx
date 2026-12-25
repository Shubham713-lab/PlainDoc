"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Check,
  FileText,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { HistoryEntry } from "@/lib/types";
import { cn, makeSimplificationKey } from "@/lib/utils";

type SortField = "updated" | "words" | "title";
type SortDir = "asc" | "desc";

interface LibraryTableProps {
  entries: HistoryEntry[];
  actionProgressMap?: Record<string, { done: number; total: number }>;
  onOpen: (entry: HistoryEntry) => void;
  onDelete: (id: string) => void;
  onRename?: (id: string, newTitle: string) => void;
  onClearAll?: () => void;
  compact?: boolean;
  onViewAll?: () => void;
  quickStartItems?: Array<{ label: string; onClick: () => void }>;
  onAskAcross?: (selectedEntries: HistoryEntry[]) => void;
}

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "—";
  }
}

export function LibraryTable({
  entries,
  actionProgressMap = {},
  onOpen,
  onDelete,
  onRename,
  onClearAll,
  compact = false,
  onViewAll,
  quickStartItems,
  onAskAcross,
}: LibraryTableProps) {
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [confirmClear, setConfirmClear] = useState(false);
  const [sortField, setSortField] = useState<SortField>("updated");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 5 ? [...prev, id] : prev
    );
  };

  useEffect(() => {
    if (!confirmClear) return;
    const t = setTimeout(() => setConfirmClear(false), 4000);
    return () => clearTimeout(t);
  }, [confirmClear]);

  const getCategory = (entry: HistoryEntry) => {
    if (entry.entryType === "comparison") {
      return { slug: "diff", label: "Comparison" };
    }
    const out =
      entry.simplifications[makeSimplificationKey(entry.activeMode, entry.activeLanguage)] ??
      Object.values(entry.simplifications)[0];
    return {
      slug: out?.detectedCategory ?? "general",
      label: out?.categoryLabel ?? "Document",
    };
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir(field === "title" ? "asc" : "desc");
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3 w-3 opacity-45" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 text-[var(--accent)]" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[var(--accent)]" />
    );
  };

  const startRename = (entry: HistoryEntry) => {
    setEditingId(entry.document.id);
    setEditingValue(entry.document.title);
  };

  const commitRename = () => {
    if (editingId && editingValue.trim() && onRename) {
      onRename(editingId, editingValue.trim());
    }
    setEditingId(null);
    setEditingValue("");
  };

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = entries.filter((e) => {
      const cat = getCategory(e);
      if (categoryFilter !== "all" && cat.slug !== categoryFilter) return false;
      if (!q) return true;
      return (
        e.document.title.toLowerCase().includes(q) ||
        cat.label.toLowerCase().includes(q) ||
        e.activeMode.toLowerCase().includes(q)
      );
    });

    if (compact) return list;

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === "title") {
        cmp = a.document.title.localeCompare(b.document.title);
      } else if (sortField === "words") {
        cmp = (a.document.wordCount || 0) - (b.document.wordCount || 0);
      } else {
        cmp = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [entries, query, categoryFilter, sortField, sortDir, compact]);

  const displayed = compact ? filteredAndSorted.slice(0, 5) : filteredAndSorted;

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) set.add(getCategory(e).slug);
    return ["all", ...Array.from(set)];
  }, [entries]);

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      {/* Panel header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 sm:px-5 py-3.5">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-[var(--text)]">
            {compact ? "Recent documents" : "Document library"}
          </h2>
          <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
            {entries.length}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!compact && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-subtle)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search documents…"
                className="h-8 w-44 sm:w-56 rounded-lg border border-[var(--border)] bg-[var(--bg)] pl-8 pr-2.5 text-xs text-[var(--text)] placeholder:text-[var(--text-subtle)] outline-none focus:border-[var(--text-muted)]"
              />
            </div>
          )}

          {compact && onViewAll && entries.length > 0 && (
            <button
              type="button"
              onClick={onViewAll}
              className="text-xs font-medium text-[var(--accent)] hover:underline underline-offset-4 cursor-pointer"
            >
              View all
            </button>
          )}

          {!compact &&
            onClearAll &&
            entries.length > 0 &&
            (confirmClear ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    onClearAll();
                  }}
                  className="h-8 rounded-lg bg-[var(--danger)] px-2.5 text-xs font-medium text-white transition hover:opacity-90 cursor-pointer"
                >
                  Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="h-8 rounded-lg border border-[var(--border)] px-2 text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="h-8 rounded-lg border border-[var(--border)] px-2.5 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--danger)] hover:text-[var(--danger)] cursor-pointer"
              >
                Clear all
              </button>
            ))}
        </div>
      </div>

      {/* Category filter row (full library view only) */}
      {!compact && categories.length > 2 && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--border)] bg-[var(--bg)]/50 px-4 sm:px-5 py-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium capitalize transition cursor-pointer whitespace-nowrap",
                categoryFilter === cat
                  ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--border)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)] border border-transparent"
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* Multi-select action bar (full library view) */}
      {!compact && onAskAcross && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--accent-soft)] px-4 sm:px-5 py-2 text-xs">
          <span className="font-medium text-[var(--text)] tabular-nums">
            {selectedIds.length} selected{" "}
            <span className="text-[var(--text-subtle)] font-normal">(up to 5)</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={selectedIds.length < 2}
              onClick={() => {
                const picked = entries.filter(
                  (e) => selectedIds.includes(e.document.id) && e.entryType !== "comparison"
                );
                if (picked.length >= 2) onAskAcross(picked);
              }}
              className="h-7 rounded-md bg-[var(--text)] px-3 font-medium text-[var(--bg)] transition hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {selectedIds.length < 2 ? "Select 1 more doc" : `Ask across ${selectedIds.length} docs`}
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Table body */}
      {displayed.length === 0 ? (
        <div className="px-5 py-9 text-center">
          <p className="text-sm font-medium text-[var(--text)]">
            {entries.length === 0 ? "Your workspace is ready" : "No matching documents"}
          </p>
          <p className="mt-1 text-xs text-[var(--text-subtle)]">
            {entries.length === 0
              ? compact
                ? "Drop a file anywhere on this page, or open a sample below to see how PlainDoc works."
                : "Click New doc or open an example from the sidebar to populate your library."
              : "Try clearing your search or selecting a different category."}
          </p>
          {entries.length === 0 && compact && quickStartItems && quickStartItems.length > 0 && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {quickStartItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--bg)]/40 text-[11px] font-medium uppercase tracking-wider text-[var(--text-subtle)]">
                <th className="py-2.5 pl-4 sm:pl-5 pr-3">
                  {compact ? (
                    "Document"
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleSort("title")}
                      className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-[var(--text)] cursor-pointer"
                    >
                      Document {renderSortIcon("title")}
                    </button>
                  )}
                </th>
                <th className="hidden sm:table-cell py-2.5 px-3">Type</th>
                <th className="hidden lg:table-cell py-2.5 px-3">Tasks</th>
                <th className="hidden sm:table-cell py-2.5 px-3 text-right">
                  {compact ? (
                    "Words"
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleSort("words")}
                      className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-[var(--text)] cursor-pointer"
                    >
                      Words {renderSortIcon("words")}
                    </button>
                  )}
                </th>
                <th className="hidden md:table-cell py-2.5 px-3 text-right">
                  {compact ? (
                    "Updated"
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleSort("updated")}
                      className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-[var(--text)] cursor-pointer"
                    >
                      Updated {renderSortIcon("updated")}
                    </button>
                  )}
                </th>
                <th className="py-2.5 pl-3 pr-4 sm:pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {displayed.map((entry) => {
                const cat = getCategory(entry);
                const isCompare = entry.entryType === "comparison";
                const progress = actionProgressMap[entry.document.id];
                const isEditing = editingId === entry.document.id;
                const pct =
                  progress && progress.total > 0
                    ? Math.round((progress.done / progress.total) * 100)
                    : 0;

                return (
                  <tr
                    key={entry.document.id}
                    className="group transition hover:bg-[var(--surface-subtle)]/40"
                  >
                    <td className="py-3 pl-4 sm:pl-5 pr-3">
                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            commitRename();
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") {
                                setEditingId(null);
                              }
                            }}
                            className="h-7 flex-1 min-w-[140px] max-w-[260px] rounded border border-[var(--accent)] bg-[var(--bg)] px-2 text-xs text-[var(--text)] outline-none"
                          />
                          <button
                            type="submit"
                            aria-label="Save name"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--ok)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="Cancel rename"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-subtle)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center gap-2.5 min-w-0">
                          {!compact && onAskAcross && !isCompare && (
                            <button
                              type="button"
                              onClick={() => toggleSelect(entry.document.id)}
                              aria-label={`Select ${entry.document.title}`}
                              className={cn(
                                "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition cursor-pointer",
                                selectedIds.includes(entry.document.id)
                                  ? "border-[var(--accent)] bg-[var(--accent)] text-white dark:text-[var(--bg)]"
                                  : "border-[var(--text-subtle)]/40 hover:border-[var(--accent)]"
                              )}
                            >
                              {selectedIds.includes(entry.document.id) && (
                                <Check className="h-3 w-3 stroke-[2.5]" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpen(entry)}
                            className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                          >
                            {isCompare ? (
                              <ArrowLeftRight className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                            ) : (
                              <FileText className="h-4 w-4 shrink-0 text-[var(--text-subtle)] group-hover:text-[var(--accent)] transition" />
                            )}
                            <span className="truncate font-medium text-[13px] text-[var(--text)] max-w-[180px] sm:max-w-[260px]">
                              {entry.document.title}
                            </span>
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="hidden sm:table-cell py-3 px-3">
                      <span className="inline-block rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[11px] capitalize text-[var(--text-muted)]">
                        {cat.slug}
                      </span>
                    </td>
                    <td className="hidden lg:table-cell py-3 px-3">
                      {isCompare ? (
                        <span className="text-[11px] text-[var(--text-subtle)]">
                          {entry.comparison?.result.changes.length ?? 0} changes
                        </span>
                      ) : progress && progress.total > 0 ? (
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-14 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--accent)] transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[11px] tabular-nums text-[var(--text-subtle)]">
                            {progress.done}/{progress.total}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[var(--text-subtle)]">—</span>
                      )}
                    </td>
                    <td className="hidden sm:table-cell py-3 px-3 text-right tabular-nums text-[var(--text-muted)]">
                      {entry.document.wordCount.toLocaleString()}
                    </td>
                    <td className="hidden md:table-cell py-3 px-3 text-right tabular-nums text-[var(--text-subtle)]">
                      {formatShortDate(entry.updatedAt)}
                    </td>
                    <td className="py-3 pl-3 pr-4 sm:pr-5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onOpen(entry)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 text-[11px] font-medium text-[var(--text)] transition hover:border-[var(--text-muted)] cursor-pointer"
                        >
                          Open
                          <ArrowUpRight className="h-3 w-3 text-[var(--text-subtle)]" />
                        </button>
                        {!compact && onRename && (
                          <button
                            type="button"
                            onClick={() => startRename(entry)}
                            aria-label={`Rename ${entry.document.title}`}
                            title="Rename"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-subtle)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDelete(entry.document.id)}
                          aria-label={`Delete ${entry.document.title}`}
                          title="Delete"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-subtle)] transition hover:bg-[var(--warn-soft)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
