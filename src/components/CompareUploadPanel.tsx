"use client";

import { useRef, useState } from "react";
import { AlertCircle, ArrowLeftRight, FileText, Loader2, Upload, X } from "lucide-react";
import { OUTPUT_LANGUAGES, type OutputLanguage } from "@/lib/types";
import { cn, formatBytes } from "@/lib/utils";
import { DropdownMenu } from "./DropdownMenu";

interface CompareUploadPanelProps {
  language: OutputLanguage;
  onLanguageChange: (language: OutputLanguage) => void;
  onSubmitCompare: (fileA: File, fileB: File) => Promise<void>;
  isLoading: boolean;
  error: string | null;
  maxUploadMb: number;
}

const ACCEPTED_TYPES =
  ".pdf,.docx,.pptx,.xlsx,.xls,.csv,.txt,.md,.html,.htm,.json,.png,.jpg,.jpeg,.webp,.gif";

export function CompareUploadPanel({
  language,
  onLanguageChange,
  onSubmitCompare,
  isLoading,
  error,
  maxUploadMb,
}: CompareUploadPanelProps) {
  const [fileA, setFileA] = useState<File | null>(null);
  const [fileB, setFileB] = useState<File | null>(null);
  const [dragSlot, setDragSlot] = useState<"a" | "b" | null>(null);
  const inputARef = useRef<HTMLInputElement>(null);
  const inputBRef = useRef<HTMLInputElement>(null);

  const handleSwap = () => {
    setFileA(fileB);
    setFileB(fileA);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileA || !fileB || isLoading) return;
    await onSubmitCompare(fileA, fileB);
  };

  const slots: Array<{
    key: "a" | "b";
    label: string;
    hint: string;
    file: File | null;
    setFile: (file: File | null) => void;
    ref: React.RefObject<HTMLInputElement | null>;
  }> = [
    {
      key: "a",
      label: "Original (v1)",
      hint: "Older version, current contract, or baseline doc",
      file: fileA,
      setFile: setFileA,
      ref: inputARef,
    },
    {
      key: "b",
      label: "New version (v2)",
      hint: "Updated contract, renewal, or revised policy",
      file: fileB,
      setFile: setFileB,
      ref: inputBRef,
    },
  ];

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
    >
      {/* Panel header */}
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text)]">Compare two versions</h2>
          <p className="text-[11px] text-[var(--text-subtle)] mt-0.5">
            PDF, Word, slides, spreadsheets, images, or text · up to {maxUploadMb} MB each
          </p>
        </div>

        <button
          type="button"
          onClick={handleSwap}
          disabled={(!fileA && !fileB) || isLoading}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          title="Swap Original and New version"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Swap</span>
        </button>
      </div>

      {/* Side-by-side upload slots */}
      <div className="p-5 sm:p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {slots.map((slot) => (
            <div key={slot.key} className="space-y-1.5">
              <span className="block text-xs font-medium text-[var(--text-muted)]">
                {slot.label}
              </span>
              {slot.file ? (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 px-4 py-5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--text)]">
                        {slot.file.name}
                      </p>
                      <p className="text-[11px] tabular-nums text-[var(--text-subtle)]">
                        {formatBytes(slot.file.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => slot.setFile(null)}
                    disabled={isLoading}
                    aria-label={`Remove ${slot.file.name}`}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--surface)] hover:text-[var(--danger)] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => !isLoading && slot.ref.current?.click()}
                  onKeyDown={(e) => {
                    if ((e.key === "Enter" || e.key === " ") && !isLoading) {
                      e.preventDefault();
                      slot.ref.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragSlot(slot.key);
                  }}
                  onDragLeave={() => setDragSlot(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragSlot(null);
                    const dropped = e.dataTransfer.files?.[0];
                    if (dropped && !isLoading) slot.setFile(dropped);
                  }}
                  className={cn(
                    "group flex flex-col items-center justify-center rounded-lg border border-dashed px-4 py-10 text-center transition cursor-pointer",
                    dragSlot === slot.key
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--border)] bg-[var(--bg)]/50 hover:border-[var(--text-subtle)]",
                    isLoading && "pointer-events-none opacity-75"
                  )}
                >
                  <Upload className="h-5 w-5 text-[var(--text-muted)] group-hover:text-[var(--text)] mb-2.5 transition" />
                  <p className="text-[13px] font-medium text-[var(--text)]">
                    Drop file or click to browse
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--text-subtle)]">{slot.hint}</p>
                </div>
              )}

              <input
                ref={slot.ref}
                type="file"
                className="hidden"
                accept={ACCEPTED_TYPES}
                onChange={(e) => {
                  const picked = e.target.files?.[0];
                  if (picked) slot.setFile(picked);
                  e.target.value = "";
                }}
              />
            </div>
          ))}
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 border-l-2 border-[var(--danger)] pl-3 py-1 text-sm text-[var(--danger)]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Bottom action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--surface-subtle)]/40 px-5 py-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-[var(--text-subtle)]">Language:</span>
          <DropdownMenu
            value={language}
            options={OUTPUT_LANGUAGES.map((lang) => ({ value: lang, label: lang }))}
            onChange={onLanguageChange}
            ariaLabel="Output language"
            placement="top"
            align="left"
            compact
          />
        </div>

        <button
          type="submit"
          disabled={isLoading || !fileA || !fileB}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--text)] px-4 py-2 text-xs font-medium text-[var(--bg)] transition hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {isLoading ? "Comparing…" : "Compare documents"}
        </button>
      </div>
    </form>
  );
}
