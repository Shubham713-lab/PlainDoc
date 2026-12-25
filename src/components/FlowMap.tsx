"use client";

import { ArrowDown } from "lucide-react";
import type { SimplifiedOutput } from "@/lib/types";
import { cn } from "@/lib/utils";

interface FlowMapProps {
  title: string;
  output: SimplifiedOutput;
  onJumpToReference: (reference: string) => void;
}

/**
 * Clean native visual flow diagram generated directly from the document's structure.
 * Zero heavy dependencies, fully theme-matched, and clickable back to the original pane.
 */
export function FlowMap({ title, output, onJumpToReference }: FlowMapProps) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
      <div className="flex flex-col items-center">
        {/* Start Node */}
        <div className="w-full max-w-md rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-3 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
            {output.categoryLabel}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-[var(--text)] truncate">{title}</p>
        </div>

        <ArrowDown className="h-4 w-4 text-[var(--text-subtle)] my-2.5" />

        {/* Section Flow Chain */}
        <div className="w-full max-w-2xl space-y-2.5">
          {output.sections.map((sec, idx) => {
            const matchingRisk = output.risks.find(
              (r) =>
                r.reference &&
                r.reference.toLowerCase() === sec.reference.toLowerCase()
            );
            return (
              <div key={idx} className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => onJumpToReference(sec.reference)}
                  className={cn(
                    "w-full rounded-lg border bg-[var(--bg)] px-4 py-3 text-left transition hover:border-[var(--accent)] cursor-pointer",
                    matchingRisk?.severity === "high"
                      ? "border-[var(--danger)]/50"
                      : matchingRisk?.severity === "medium"
                      ? "border-[var(--warn)]/50"
                      : "border-[var(--border)]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text)]">
                      <span className="mr-1.5 tabular-nums text-[var(--text-subtle)]">
                        {idx + 1}.
                      </span>
                      {sec.title}
                    </span>
                    <span className="shrink-0 text-[10px] text-[var(--text-subtle)] tabular-nums">
                      {sec.reference}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)] line-clamp-2">
                    {sec.simplified}
                  </p>
                  {matchingRisk && (
                    <p
                      className={cn(
                        "mt-1.5 text-[11px] font-medium",
                        matchingRisk.severity === "high"
                          ? "text-[var(--danger)]"
                          : "text-[var(--warn)]"
                      )}
                    >
                      Watch-out: {matchingRisk.title}
                    </p>
                  )}
                </button>
                {idx < output.sections.length - 1 && (
                  <ArrowDown className="h-3.5 w-3.5 text-[var(--text-subtle)]/70 my-1.5" />
                )}
              </div>
            );
          })}
        </div>

        {/* End / Outcomes Node */}
        {output.actionItems.length > 0 && (
          <>
            <ArrowDown className="h-4 w-4 text-[var(--text-subtle)] my-2.5" />
            <div className="w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/60 px-4 py-3 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                Next Steps
              </p>
              <p className="mt-0.5 text-xs font-medium text-[var(--text)]">
                {output.actionItems.length} action item
                {output.actionItems.length === 1 ? "" : "s"} identified
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
