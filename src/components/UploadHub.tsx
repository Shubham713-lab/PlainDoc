"use client";

import { useRef, useState } from "react";
import { AlertCircle, ArrowUpRight, Loader2, ShieldAlert, Upload } from "lucide-react";
import { redactSensitiveText, scanSensitiveText, type SensitiveFinding } from "@/lib/privacy";
import {
  OUTPUT_LANGUAGES,
  SIMPLIFICATION_MODES,
  type OutputLanguage,
  type SimplificationMode,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { DropdownMenu } from "./DropdownMenu";

type InputTab = "file" | "text" | "url";

interface UploadHubProps {
  mode: SimplificationMode;
  language: OutputLanguage;
  onModeChange: (mode: SimplificationMode) => void;
  onLanguageChange: (language: OutputLanguage) => void;
  onSubmitFile: (file: File) => Promise<void>;
  onSubmitText: (text: string, title?: string) => Promise<void>;
  onSubmitUrl: (url: string) => Promise<void>;
  isLoading: boolean;
  error: string | null;
  maxUploadMb: number;
  compact?: boolean;
}

export function UploadHub({
  mode,
  language,
  onModeChange,
  onLanguageChange,
  onSubmitFile,
  onSubmitText,
  onSubmitUrl,
  isLoading,
  error,
  maxUploadMb,
  compact = false,
}: UploadHubProps) {
  const [tab, setTab] = useState<InputTab>("file");
  const [dragActive, setDragActive] = useState(false);
  const [pastedText, setPastedText] = useState("");
  const [pastedTitle, setPastedTitle] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [privacyPrompt, setPrivacyPrompt] = useState<{
    findings: SensitiveFinding[];
    kind: "text" | "file";
    text?: string;
    title?: string;
    file?: File;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const inspectFileAndSubmit = async (file: File) => {
    setPrivacyPrompt(null);
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (["txt", "md", "csv", "json", "html", "htm"].includes(ext) && file.size < 2 * 1024 * 1024) {
      try {
        const text = await file.text();
        const findings = scanSensitiveText(text);
        if (findings.length > 0) {
          setPrivacyPrompt({ findings, kind: "file", file, text });
          return;
        }
      } catch {
        // Proceed normally if unreadable client-side
      }
    }
    await onSubmitFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file && !isLoading) {
      await inspectFileAndSubmit(file);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await inspectFileAndSubmit(file);
      e.target.value = "";
    }
  };

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pastedText.trim() || isLoading) return;
    const findings = scanSensitiveText(pastedText);
    if (findings.length > 0) {
      setPrivacyPrompt({
        findings,
        kind: "text",
        text: pastedText,
        title: pastedTitle.trim() || undefined,
      });
      return;
    }
    await onSubmitText(pastedText, pastedTitle.trim() || undefined);
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || isLoading) return;
    await onSubmitUrl(urlInput.trim());
  };

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      {/* Quiet underline tab bar */}
      <div className="flex items-center justify-between border-b border-[var(--border)] px-5">
        <div className="flex items-center gap-6">
          {(
            [
              { id: "file", label: "File" },
              { id: "text", label: "Paste text" },
              { id: "url", label: "Web link" },
            ] as const
          ).map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                "relative py-3 text-sm font-medium transition cursor-pointer",
                tab === id
                  ? "text-[var(--text)]"
                  : "text-[var(--text-subtle)] hover:text-[var(--text-muted)]"
              )}
            >
              {label}
              {tab === id && (
                <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[var(--text)]" />
              )}
            </button>
          ))}
        </div>

        <span className="hidden sm:inline text-xs text-[var(--text-subtle)]">
          Max {maxUploadMb} MB
        </span>
      </div>

      {/* Input body */}
      <div className="p-5 sm:p-6">
        {tab === "file" && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => !isLoading && inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !isLoading) {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            className={cn(
              "group flex flex-col items-center justify-center rounded-lg border border-dashed px-6 text-center transition cursor-pointer",
              compact ? "py-9" : "py-14",
              dragActive
                ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                : "border-[var(--border)] bg-[var(--bg)]/50 hover:border-[var(--text-subtle)]",
              isLoading && "pointer-events-none opacity-75"
            )}
          >
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              accept=".pdf,.docx,.pptx,.xlsx,.xls,.csv,.txt,.md,.html,.htm,.json,.png,.jpg,.jpeg,.webp,.gif"
              onChange={handleFileChange}
            />
            <div className="mb-3.5 text-[var(--text-muted)] group-hover:text-[var(--text)] transition">
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Upload className="h-5 w-5" />
              )}
            </div>
            <p className="text-[15px] font-medium text-[var(--text)]">
              {isLoading ? "Reading your document…" : "Drop your document here, or click to choose a file"}
            </p>
            <p className="mt-1.5 text-[13px] text-[var(--text-muted)]">
              PDF, Word, PowerPoint, Excel, CSV, images, Markdown, or plain text
            </p>
          </div>
        )}

        {tab === "text" && (
          <form onSubmit={handlePasteSubmit} className="space-y-3">
            <input
              type="text"
              value={pastedTitle}
              onChange={(e) => setPastedTitle(e.target.value)}
              placeholder="Title (optional)"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 px-3.5 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] outline-none focus:border-[var(--text-muted)]"
            />
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              rows={7}
              placeholder="Paste a contract clause, medical note, policy, email, or article…"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 px-3.5 py-3 text-sm leading-relaxed text-[var(--text)] placeholder:text-[var(--text-subtle)] outline-none focus:border-[var(--text-muted)] custom-scroll"
            />
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs tabular-nums text-[var(--text-subtle)]">
                {pastedText.trim()
                  ? `${pastedText.trim().split(/\s+/).length} words`
                  : "At least 20 characters"}
              </span>
              <button
                type="submit"
                disabled={isLoading || pastedText.trim().length < 20}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--text)] px-4 py-2 text-sm font-medium text-[var(--bg)] transition hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Simplify
              </button>
            </div>
          </form>
        )}

        {tab === "url" && (
          <form onSubmit={handleUrlSubmit} className="space-y-3 py-4">
            <label htmlFor="doc-url" className="block text-sm font-medium text-[var(--text)]">
              Paste a public article or PDF link
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="doc-url"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/policy-or-paper.pdf"
                className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 px-3.5 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] outline-none focus:border-[var(--text-muted)]"
              />
              <button
                type="submit"
                disabled={isLoading || !urlInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--text)] px-4 py-2.5 text-sm font-medium text-[var(--bg)] transition hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                {isLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                )}
                Open
              </button>
            </div>
            <p className="text-xs text-[var(--text-subtle)]">
              Extracts readable content from public http/https pages and PDFs. You can adjust style and language inside the reader.
            </p>
          </form>
        )}

        {privacyPrompt && (
          <div className="mt-4 rounded-lg border border-[var(--warn)]/40 bg-[var(--warn-soft)] p-3.5 text-xs space-y-2.5">
            <div className="flex items-start gap-2 text-[var(--text)]">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-[var(--warn)]" />
              <div>
                <p className="font-semibold">Possible sensitive numbers detected</p>
                <p className="mt-0.5 text-[var(--text-muted)]">
                  Found{" "}
                  {privacyPrompt.findings
                    .map((f) => `${f.count} ${f.label}${f.count > 1 ? "s" : ""}`)
                    .join(", ")}
                  . Numbers are checked locally and never logged.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-6">
              {privacyPrompt.text && (
                <button
                  type="button"
                  onClick={async () => {
                    const redacted = redactSensitiveText(privacyPrompt.text!);
                    const p = privacyPrompt;
                    setPrivacyPrompt(null);
                    if (p.kind === "text") {
                      setPastedText(redacted);
                      await onSubmitText(redacted, p.title);
                    } else if (p.file) {
                      const cleanFile = new File([redacted], p.file.name, {
                        type: p.file.type || "text/plain",
                      });
                      await onSubmitFile(cleanFile);
                    }
                  }}
                  className="h-7 rounded-md bg-[var(--text)] px-2.5 font-medium text-[var(--bg)] hover:opacity-90 cursor-pointer"
                >
                  Mask &amp; continue
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  const p = privacyPrompt;
                  setPrivacyPrompt(null);
                  if (p.kind === "text" && p.text) {
                    await onSubmitText(p.text, p.title);
                  } else if (p.file) {
                    await onSubmitFile(p.file);
                  }
                }}
                className="h-7 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 font-medium text-[var(--text)] hover:border-[var(--text-muted)] cursor-pointer"
              >
                Send anyway
              </button>
              <button
                type="button"
                onClick={() => setPrivacyPrompt(null)}
                className="h-7 px-2 text-[var(--text-subtle)] hover:text-[var(--text)] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-start gap-2 border-l-2 border-[var(--danger)] pl-3 py-1 text-sm text-[var(--danger)]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Quiet bottom preferences bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--surface-subtle)]/40 px-5 py-2.5 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[var(--text-subtle)]">Style:</span>
          <div className="inline-flex items-center gap-0.5">
            {SIMPLIFICATION_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onModeChange(m.id)}
                className={cn(
                  "rounded-md px-2 py-1 font-medium transition cursor-pointer",
                  mode === m.id
                    ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--border)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text)] border border-transparent"
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[var(--text-subtle)]">Language:</span>
          <DropdownMenu
            value={language}
            options={OUTPUT_LANGUAGES.map((lang) => ({ value: lang, label: lang }))}
            onChange={onLanguageChange}
            ariaLabel="Output language"
            placement="top"
            compact
          />
        </div>
      </div>
    </div>
  );
}
