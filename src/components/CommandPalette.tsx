"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  CheckSquare,
  CornerDownLeft,
  FilePlus2,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Moon,
  Search,
  Settings,
} from "lucide-react";
import { SAMPLE_COMPARISON, SAMPLE_DOCUMENTS, type SampleDocumentBundle } from "@/lib/samples";
import type { HistoryEntry } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { DashboardView } from "./DashboardSidebar";

interface CommandItem {
  id: string;
  group: "Actions" | "Saved documents" | "Examples";
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  history: HistoryEntry[];
  onNavigate: (view: DashboardView) => void;
  onOpenHistory: (entry: HistoryEntry) => void;
  onOpenSample: (sample: SampleDocumentBundle) => void;
  onOpenSampleCompare: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
}

export function CommandPalette({
  open,
  onClose,
  history,
  onNavigate,
  onOpenHistory,
  onOpenSample,
  onOpenSampleCompare,
  onOpenSettings,
  onToggleTheme,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const actions: CommandItem[] = [
      {
        id: "nav-overview",
        group: "Actions",
        label: "Go to Overview",
        hint: "Dashboard",
        icon: LayoutDashboard,
        onSelect: () => onNavigate("overview"),
      },
      {
        id: "nav-add",
        group: "Actions",
        label: "Add document",
        hint: "Simplify or compare",
        icon: FilePlus2,
        onSelect: () => onNavigate("add"),
      },
      {
        id: "nav-actions",
        group: "Actions",
        label: "Pending actions",
        hint: "Open reminders",
        icon: CheckSquare,
        onSelect: () => onNavigate("actions"),
      },
      {
        id: "nav-library",
        group: "Actions",
        label: "Open Library",
        hint: `${history.length} saved`,
        icon: FolderOpen,
        onSelect: () => onNavigate("library"),
      },
      {
        id: "open-settings",
        group: "Actions",
        label: "Workspace settings",
        hint: "Preferences & local data",
        icon: Settings,
        onSelect: onOpenSettings,
      },
      {
        id: "toggle-theme",
        group: "Actions",
        label: "Toggle light / dark theme",
        icon: Moon,
        onSelect: onToggleTheme,
      },
    ];

    const saved: CommandItem[] = history.map((entry) => ({
      id: `doc-${entry.document.id}`,
      group: "Saved documents",
      label: entry.document.title,
      hint: entry.entryType === "comparison" ? "Diff" : entry.activeMode,
      icon: entry.entryType === "comparison" ? ArrowLeftRight : FileText,
      onSelect: () => onOpenHistory(entry),
    }));

    const examples: CommandItem[] = [
      ...SAMPLE_DOCUMENTS.map((s) => ({
        id: `sample-${s.id}`,
        group: "Examples" as const,
        label: s.document.title,
        hint: s.badge,
        icon: FileText,
        onSelect: () => onOpenSample(s),
      })),
      {
        id: `sample-${SAMPLE_COMPARISON.id}`,
        group: "Examples",
        label: "Lease Renewal Diff (2026 → 2027)",
        hint: "Diff",
        icon: ArrowLeftRight,
        onSelect: onOpenSampleCompare,
      },
    ];

    const all = [...actions, ...saved, ...examples];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.hint?.toLowerCase().includes(q) ?? false) ||
        item.group.toLowerCase().includes(q)
    );
  }, [history, query, onNavigate, onOpenHistory, onOpenSample, onOpenSampleCompare, onOpenSettings, onToggleTheme]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const grouped: Array<{ group: CommandItem["group"]; entries: Array<{ item: CommandItem; flatIdx: number }> }> = [];
  const groupOrder: CommandItem["group"][] = ["Actions", "Saved documents", "Examples"];
  for (const g of groupOrder) {
    const entries = items
      .map((item, flatIdx) => ({ item, flatIdx }))
      .filter(({ item }) => item.group === g);
    if (entries.length > 0) grouped.push({ group: g, entries });
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === "Enter" && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onSelect();
      onClose();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center px-4 pt-[14vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Quick search and commands"
    >
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-lg rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xl overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-subtle)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search documents, examples, or jump to a view…"
            className="flex-1 bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] outline-none"
          />
          <kbd className="rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-subtle)]">
            Esc
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto custom-scroll p-2 space-y-3">
          {grouped.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-subtle)]">
              No matching commands or documents.
            </p>
          ) : (
            grouped.map(({ group, entries }) => (
              <div key={group}>
                <p className="px-2.5 mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                  {group}
                </p>
                <div className="space-y-0.5">
                  {entries.map(({ item, flatIdx }) => {
                    const Icon = item.icon;
                    const active = flatIdx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(flatIdx)}
                        onClick={() => {
                          item.onSelect();
                          onClose();
                        }}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs transition cursor-pointer",
                          active
                            ? "bg-[var(--surface-subtle)] text-[var(--text)]"
                            : "text-[var(--text-muted)]"
                        )}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={cn(
                              "h-3.5 w-3.5 shrink-0",
                              active ? "text-[var(--accent)]" : "text-[var(--text-subtle)]"
                            )}
                          />
                          <span className="truncate font-medium">{item.label}</span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          {item.hint && (
                            <span className="text-[11px] capitalize text-[var(--text-subtle)]">
                              {item.hint}
                            </span>
                          )}
                          {active && (
                            <CornerDownLeft className="h-3 w-3 text-[var(--text-subtle)]" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
