"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Printer } from "lucide-react";
import { isFirebaseConfigured } from "@/lib/firebase/client";
import { getShareById, type ShareRecord } from "@/lib/firebase/sync";
import type { CompareResult, SimplifiedOutput } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "./ThemeToggle";

export function SharedReportView({ shareId }: { shareId: string }) {
  const [record, setRecord] = useState<ShareRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setError("Shared links require Firebase configuration on this deployment.");
      setLoading(false);
      return;
    }

    getShareById(shareId)
      .then((res) => {
        if (!res) setError("This shared link does not exist or has been revoked.");
        else setRecord(res);
      })
      .catch(() => {
        setError("Could not load this shared link right now.");
      })
      .finally(() => setLoading(false));
  }, [shareId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--text-muted)] text-sm gap-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading shared summary…
      </div>
    );
  }

  if (error || !record) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg)] px-6 text-center">
        <p className="font-serif text-xl font-medium text-[var(--text)]">Link unavailable</p>
        <p className="mt-2 text-sm text-[var(--text-muted)] max-w-md">{error}</p>
        <Link
          href="/"
          className="mt-6 rounded-lg bg-[var(--text)] px-4 py-2 text-xs font-medium text-[var(--bg)] hover:opacity-90"
        >
          Open PlainDoc
        </Link>
      </div>
    );
  }

  const isCompare = record.kind === "comparison";
  const docPayload = !isCompare ? (record.payload as SimplifiedOutput) : null;
  const cmpPayload = isCompare
    ? (record.payload as { titleA: string; titleB: string; result: CompareResult })
    : null;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--text)] text-[var(--bg)] text-xs font-bold">
            P
          </span>
          <span className="text-sm font-semibold">PlainDoc</span>
          <span className="hidden sm:inline rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 text-[10px] text-[var(--text-subtle)]">
            Shared read-only
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs font-medium text-[var(--text)] hover:border-[var(--text-muted)] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
            Print / PDF
          </button>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-10 space-y-5">
        <header>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
            {isCompare
              ? cmpPayload?.result.verdictLabel
              : `${docPayload?.categoryLabel ?? "Document"} · ${record.mode?.toUpperCase() ?? "PLAIN"} · ${record.language}`}
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-medium tracking-tight text-[var(--text)]">
            {record.title}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-subtle)]">
            Shared on {new Date(record.createdAt).toLocaleDateString()}
          </p>
        </header>

        {docPayload && (
          <>
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)] mb-2">
                Bottom line
              </h2>
              <p className="font-serif text-[19px] leading-[1.5] text-[var(--text)]">
                {docPayload.tldr}
              </p>
            </section>

            {docPayload.keyMetrics.length > 0 && (
              <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {docPayload.keyMetrics.map((m, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3"
                  >
                    <p className="text-[11px] text-[var(--text-subtle)]">{m.label}</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums">{m.value}</p>
                  </div>
                ))}
              </section>
            )}

            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)] mb-3">
                What to know
              </h2>
              <ul className="space-y-2 text-sm leading-relaxed">
                {docPayload.takeaways.map((t, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </section>

            {docPayload.sections.length > 0 && (
              <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
                {docPayload.sections.map((s, i) => (
                  <div key={i} className="p-5">
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <h3 className="text-sm font-semibold">
                        {i + 1}. {s.title}
                      </h3>
                      <span className="text-xs text-[var(--text-subtle)]">{s.reference}</span>
                    </div>
                    <p className="text-sm text-[var(--text-muted)] leading-relaxed">{s.simplified}</p>
                  </div>
                ))}
              </section>
            )}

            {docPayload.disclaimer && (
              <p className="text-xs text-[var(--text-subtle)]">{docPayload.disclaimer}</p>
            )}
          </>
        )}

        {cmpPayload && (
          <>
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)] mb-2">
                Summary
              </h2>
              <p className="font-serif text-[19px] leading-[1.5] text-[var(--text)]">
                {cmpPayload.result.summary}
              </p>
            </section>

            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
              {cmpPayload.result.changes.map((c, i) => (
                <div
                  key={i}
                  className={cn(
                    "p-5 border-l-2",
                    c.impact === "worse"
                      ? "border-l-[var(--warn)]"
                      : c.impact === "better"
                      ? "border-l-[var(--ok)]"
                      : "border-l-transparent"
                  )}
                >
                  <h3 className="text-sm font-semibold">{c.title}</h3>
                  <p className="mt-1 text-sm text-[var(--text-muted)]">{c.explanation}</p>
                </div>
              ))}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
