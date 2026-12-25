"use client";

import type { SimplifiedOutput } from "@/lib/types";
import { cn } from "@/lib/utils";

interface LabRow {
  label: string;
  value: string;
  rangeText: string;
  status: "normal" | "out" | "unknown";
}

function parseFirstNumber(str: string): number | null {
  const m = str.match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

function evaluateMetricAgainstRange(valueStr: string, contextStr?: string): LabRow["status"] {
  if (!contextStr) return "unknown";
  const val = parseFirstNumber(valueStr);
  if (val === null) return "unknown";

  const less = contextStr.match(/<\s*(-?\d+(?:\.\d+)?)/);
  if (less) return val < Number(less[1]) ? "normal" : "out";

  const gte = contextStr.match(/(?:>=|≥)\s*(-?\d+(?:\.\d+)?)/);
  if (gte) return val >= Number(gte[1]) ? "normal" : "out";

  const between = contextStr.match(/(-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)/);
  if (between) {
    const min = Number(between[1]);
    const max = Number(between[2]);
    return val >= min && val <= max ? "normal" : "out";
  }

  return "unknown";
}

/**
 * Renders a calm Medical Lab Comparison table when a medical document has range-based key metrics.
 */
export function MedicalLabTable({ output }: { output: SimplifiedOutput }) {
  if (output.detectedCategory !== "medical" || output.keyMetrics.length === 0) {
    return null;
  }

  const rows: LabRow[] = output.keyMetrics.map((m) => ({
    label: m.label,
    value: m.value,
    rangeText: m.context ?? "—",
    status: evaluateMetricAgainstRange(m.value, m.context),
  }));

  const hasAnyEvaluated = rows.some((r) => r.status !== "unknown");
  if (!hasAnyEvaluated) return null;

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <div className="border-b border-[var(--border)] px-5 py-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
          Results at a glance
        </h2>
      </div>
      <div className="divide-y divide-[var(--border)] px-5 text-sm">
        {rows.map((row, idx) => (
          <div key={idx} className="grid grid-cols-12 items-center gap-2 py-3">
            <div className="col-span-5 font-medium text-[var(--text)]">{row.label}</div>
            <div className="col-span-3 tabular-nums font-semibold text-[var(--text)]">
              {row.value}
            </div>
            <div className="col-span-4 flex items-center justify-end gap-2 text-right text-xs text-[var(--text-subtle)] tabular-nums">
              <span className="hidden sm:inline">{row.rangeText}</span>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 font-medium",
                  row.status === "normal"
                    ? "text-[var(--ok)]"
                    : row.status === "out"
                    ? "text-[var(--warn)]"
                    : "text-[var(--text-subtle)]"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    row.status === "normal"
                      ? "bg-[var(--ok)]"
                      : row.status === "out"
                      ? "bg-[var(--warn)]"
                      : "bg-[var(--border)]"
                  )}
                />
                {row.status === "normal" ? "Normal" : row.status === "out" ? "Flagged" : "Info"}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * Renders a crisp vertical timeline of dated/timed commitments for contracts, policies, and financial docs.
 */
export function KeyDatesTimeline({
  output,
  onJumpToReference,
}: {
  output: SimplifiedOutput;
  onJumpToReference?: (reference: string) => void;
}) {
  const timedItems = output.actionItems.filter((a) => Boolean(a.dueDateOrTiming?.trim()));
  const relevantCategory =
    output.detectedCategory === "legal" ||
    output.detectedCategory === "policy" ||
    output.detectedCategory === "financial";

  if (!relevantCategory || timedItems.length < 2) {
    return null;
  }

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <div className="border-b border-[var(--border)] px-5 py-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
          Key timeline
        </h2>
      </div>
      <ol className="relative space-y-4 border-l border-[var(--border)] pl-5 ml-6 my-5 mr-5">
        {timedItems.map((item, idx) => (
          <li key={idx} className="relative">
            <span
              className={cn(
                "absolute -left-[25px] top-1.5 h-2 w-2 rounded-full border border-[var(--surface)]",
                item.priority === "high" ? "bg-[var(--warn)]" : "bg-[var(--accent)]"
              )}
            />
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <span className="text-xs font-semibold tabular-nums text-[var(--text)]">
                {item.dueDateOrTiming}
              </span>
              {item.reference &&
                (onJumpToReference ? (
                  <button
                    type="button"
                    onClick={() => onJumpToReference(item.reference!)}
                    className="shrink-0 whitespace-nowrap text-[11px] text-[var(--text-subtle)] underline decoration-[var(--border)] underline-offset-2 hover:text-[var(--accent)] hover:decoration-[var(--accent)] cursor-pointer"
                  >
                    {item.reference}
                  </button>
                ) : (
                  <span className="shrink-0 whitespace-nowrap text-[11px] text-[var(--text-subtle)]">
                    {item.reference}
                  </span>
                ))}
            </div>
            <p className="mt-0.5 text-sm text-[var(--text-muted)]">{item.task}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
