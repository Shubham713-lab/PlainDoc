"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Send, X } from "lucide-react";
import type { HistoryEntry, OutputLanguage } from "@/lib/types";
import { cn } from "@/lib/utils";

interface MultiMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: string[];
}

interface MultiDocChatModalProps {
  open: boolean;
  onClose: () => void;
  documents: HistoryEntry[];
  language: OutputLanguage;
}

export function MultiDocChatModal({
  open,
  onClose,
  documents,
  language,
}: MultiDocChatModalProps) {
  const [messages, setMessages] = useState<MultiMsg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || loading) return;
    setInput("");
    setError(null);
    const userMsg: MultiMsg = { id: `u_${Date.now()}`, role: "user", content: q };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setLoading(true);

    try {
      const res = await fetch("/api/multi-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documents: documents.map((d) => ({
            title: d.document.title,
            extractedText: d.document.extractedText,
          })),
          question: q,
          history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
          language,
        }),
      });
      const data = (await res.json()) as {
        answer?: string;
        sources?: string[];
        error?: string;
      };
      if (!res.ok || !data.answer) {
        throw new Error(data.error || "Could not synthesize across documents.");
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          content: data.answer!,
          sources: data.sources,
        },
      ]);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 40);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to ask across documents.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ask across multiple documents"
    >
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex h-[72vh] w-full max-w-2xl flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--text)]">
              Ask across {documents.length} documents
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--text-subtle)] truncate">
              {documents.map((d) => d.document.title).join(" · ")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close multi-document chat"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-5 space-y-3 bg-[var(--bg)]">
          {messages.length === 0 && (
            <div className="py-10 text-center space-y-1.5">
              <p className="text-sm font-medium text-[var(--text)]">
                Synthesize answers across all selected files
              </p>
              <p className="text-xs text-[var(--text-subtle)] max-w-md mx-auto">
                Try asking: &ldquo;What are the total costs or deadlines across these documents?&rdquo; or &ldquo;Do any clauses contradict each other?&rdquo;
              </p>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={cn(
                m.role === "user"
                  ? "ml-auto max-w-[85%] rounded-xl bg-[var(--surface-subtle)] px-4 py-2.5 text-sm text-[var(--text)]"
                  : "mr-auto max-w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm leading-relaxed text-[var(--text)]"
              )}
            >
              <p className="whitespace-pre-wrap">{m.content}</p>
              {m.sources && m.sources.length > 0 && (
                <p className="mt-2 pt-2 border-t border-[var(--border)]/60 text-[11px] text-[var(--text-subtle)]">
                  Sources: {m.sources.join(" · ")}
                </p>
              )}
            </div>
          ))}

          {loading && (
            <div className="inline-flex items-center gap-2 text-xs text-[var(--text-subtle)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Reading across {documents.length} documents…
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-[var(--danger)]/30 bg-[var(--surface)] px-4 py-2.5 text-xs text-[var(--danger)]">
              {error}
            </p>
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={handleSend}
          className="flex items-center gap-2 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 shrink-0"
        >
          <input
            type="text"
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question across these documents…"
            className="flex-1 bg-transparent py-1.5 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--text)] text-[var(--bg)] hover:opacity-90 disabled:opacity-35 cursor-pointer"
            aria-label="Send question"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}
