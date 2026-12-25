import type {
  CompareResult,
  IngestedDocument,
  OutputLanguage,
  SimplifiedOutput,
  SimplificationMode,
} from "./types";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const SHARED_STYLES = `
  :root { color-scheme: light dark; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
    line-height: 1.65;
    max-width: 780px;
    margin: 0 auto;
    padding: 40px 24px 64px;
    background: #faf9f6;
    color: #1c1917;
  }
  @media (prefers-color-scheme: dark) {
    body { background: #111214; color: #eceae4; }
    .card { background: #17181b; border-color: #2b2e35; }
    .muted { color: #a1a1aa; }
    .divider { border-color: #2b2e35; }
    .metric { background: #17181b; border-color: #2b2e35; }
  }
  header { margin-bottom: 28px; }
  .eyebrow { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #0f766e; font-weight: 600; }
  h1 { font-family: Georgia, serif; font-size: 30px; line-height: 1.2; margin: 8px 0 6px; letter-spacing: -0.015em; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #78716c; margin: 0 0 12px; }
  h3 { font-size: 15px; margin: 0 0 6px; }
  .muted { color: #57534e; font-size: 13px; }
  .card { background: #fff; border: 1px solid #e6e2d8; border-radius: 12px; padding: 20px 22px; margin-bottom: 16px; }
  .tldr { font-family: Georgia, serif; font-size: 19px; line-height: 1.5; margin: 0; }
  .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 16px; }
  .metric { background: #fff; border: 1px solid #e6e2d8; border-radius: 10px; padding: 14px 16px; }
  .metric .label { font-size: 11px; color: #78716c; }
  .metric .value { font-size: 18px; font-weight: 600; margin-top: 2px; font-variant-numeric: tabular-nums; }
  .metric .ctx { font-size: 11px; color: #78716c; margin-top: 2px; }
  ul { padding-left: 18px; margin: 0; }
  li { margin-bottom: 6px; }
  .risk { border-left: 3px solid #b45309; padding: 2px 0 2px 14px; margin-bottom: 12px; }
  .risk.high { border-color: #b91c1c; }
  .risk.better { border-color: #15803d; }
  .section { border-top: 1px solid #e6e2d8; padding-top: 14px; margin-top: 14px; }
  .section:first-of-type { border-top: none; padding-top: 0; margin-top: 0; }
  .meta { font-size: 11px; color: #78716c; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 8px 6px; text-align: left; border-bottom: 1px solid #e6e2d8; }
  th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #78716c; }
  footer { margin-top: 32px; padding-top: 16px; border-top: 1px solid #e6e2d8; font-size: 12px; color: #78716c; }
  @media print { body { background: #fff; color: #000; padding: 0; } .card, .metric { break-inside: avoid; } }
`;

export function buildStandaloneHtmlReport(
  doc: IngestedDocument,
  output: SimplifiedOutput,
  mode: SimplificationMode,
  language: OutputLanguage,
  options?: { checkedActions?: Record<number, boolean>; notes?: string }
): string {
  const generatedAt = new Date().toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const metricsHtml =
    output.keyMetrics.length > 0
      ? `<div class="metrics">${output.keyMetrics
          .map(
            (m) => `<div class="metric">
              <div class="label">${escapeHtml(m.label)}</div>
              <div class="value">${escapeHtml(m.value)}</div>
              ${m.context ? `<div class="ctx">${escapeHtml(m.context)}</div>` : ""}
            </div>`
          )
          .join("")}</div>`
      : "";

  const risksHtml =
    output.risks.length > 0
      ? `<div class="card"><h2>Watch-outs &amp; red flags</h2>${output.risks
          .map(
            (r) => `<div class="risk ${r.severity === "high" ? "high" : ""}">
              <strong>${escapeHtml(r.title)}</strong>
              <span class="meta"> · ${escapeHtml(r.severity)}${r.reference ? ` · ${escapeHtml(r.reference)}` : ""}</span>
              <div class="muted">${escapeHtml(r.explanation)}</div>
            </div>`
          )
          .join("")}</div>`
      : "";

  const sectionsHtml = `<div class="card"><h2>Section-by-section breakdown</h2>${output.sections
    .map(
      (s, i) => `<div class="section">
        <h3>${i + 1}. ${escapeHtml(s.title)} <span class="meta">(${escapeHtml(s.reference)})</span></h3>
        <p>${escapeHtml(s.simplified)}</p>
        ${s.keyPoints.length > 0 ? `<p class="meta">${s.keyPoints.map(escapeHtml).join(" · ")}</p>` : ""}
      </div>`
    )
    .join("")}</div>`;

  const actionsHtml =
    output.actionItems.length > 0
      ? `<div class="card"><h2>Action items &amp; deadlines</h2><ul>${output.actionItems
          .map((a, idx) => {
            const done = Boolean(options?.checkedActions?.[idx]);
            return `<li>${done ? "☑" : "☐"} <strong>${escapeHtml(a.task)}</strong>${
              a.dueDateOrTiming || a.reference
                ? ` <span class="meta">(${[a.dueDateOrTiming, a.reference]
                    .filter(Boolean)
                    .map((v) => escapeHtml(v!))
                    .join(" · ")})</span>`
                : ""
            }</li>`;
          })
          .join("")}</ul></div>`
      : "";

  const glossaryHtml =
    output.glossary.length > 0
      ? `<div class="card"><h2>Glossary</h2>${output.glossary
          .map(
            (g) => `<div class="section">
              <strong>${escapeHtml(g.term)}</strong>
              <div class="muted">${escapeHtml(g.definition)}</div>
              ${g.analogy ? `<div class="meta"><em>Think of it as: ${escapeHtml(g.analogy)}</em></div>` : ""}
            </div>`
          )
          .join("")}</div>`
      : "";

  const notesHtml = options?.notes?.trim()
    ? `<div class="card"><h2>Personal notes</h2><p style="white-space:pre-wrap;margin:0">${escapeHtml(
        options.notes.trim()
      )}</p></div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(doc.title)} — PlainDoc Summary</title>
  <style>${SHARED_STYLES}</style>
</head>
<body>
  <header>
    <div class="eyebrow">${escapeHtml(output.categoryLabel)} · ${escapeHtml(mode.toUpperCase())} · ${escapeHtml(language)}</div>
    <h1>${escapeHtml(doc.title)}</h1>
    <div class="muted">Simplified with PlainDoc on ${escapeHtml(generatedAt)} · Saves ~${output.estimatedReadMinutesSaved} min</div>
  </header>

  <div class="card">
    <h2>Bottom line</h2>
    <p class="tldr">${escapeHtml(output.tldr)}</p>
  </div>

  ${metricsHtml}

  <div class="card">
    <h2>What to know</h2>
    <ul>${output.takeaways.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul>
  </div>

  ${risksHtml}
  ${sectionsHtml}
  ${actionsHtml}
  ${notesHtml}
  ${glossaryHtml}

  <footer>
    ${output.disclaimer ? `<p>${escapeHtml(output.disclaimer)}</p>` : ""}
    <p>Generated locally by PlainDoc. Open offline or print to PDF anytime.</p>
  </footer>
</body>
</html>`;
}

export function buildCompareStandaloneHtmlReport(
  titleA: string,
  titleB: string,
  result: CompareResult,
  language: OutputLanguage
): string {
  const generatedAt = new Date().toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const metricsHtml =
    result.changedMetrics.length > 0
      ? `<div class="card"><h2>Key changes in numbers</h2><table>
          <thead><tr><th>Item</th><th>Before</th><th>After</th><th>Impact</th></tr></thead>
          <tbody>${result.changedMetrics
            .map(
              (m) => `<tr>
                <td><strong>${escapeHtml(m.label)}</strong></td>
                <td class="muted">${escapeHtml(m.before)}</td>
                <td><strong>${escapeHtml(m.after)}</strong></td>
                <td class="meta">${escapeHtml(m.impact)}</td>
              </tr>`
            )
            .join("")}</tbody>
        </table></div>`
      : "";

  const changesHtml = `<div class="card"><h2>What changed (${result.changes.length})</h2>${result.changes
    .map(
      (c) => `<div class="risk ${c.impact === "better" ? "better" : c.impact === "worse" ? "high" : ""}">
        <strong>${escapeHtml(c.title)}</strong>
        <span class="meta"> · ${escapeHtml(c.category)} · ${escapeHtml(c.impact)}${
        c.reference ? ` · ${escapeHtml(c.reference)}` : ""
      }</span>
        <p class="muted" style="margin:4px 0">${escapeHtml(c.explanation)}</p>
        ${c.before ? `<div class="meta"><strong>Before:</strong> ${escapeHtml(c.before)}</div>` : ""}
        ${c.after ? `<div class="meta"><strong>After:</strong> ${escapeHtml(c.after)}</div>` : ""}
      </div>`
    )
    .join("")}</div>`;

  const unchangedHtml =
    result.unchangedHighlights.length > 0
      ? `<div class="card"><h2>What stayed the same</h2><ul>${result.unchangedHighlights
          .map((u) => `<li>${escapeHtml(u)}</li>`)
          .join("")}</ul></div>`
      : "";

  const recHtml = result.recommendation
    ? `<div class="card"><h2>Suggested next step</h2><p class="tldr" style="font-size:16px">${escapeHtml(
        result.recommendation
      )}</p></div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Comparison: ${escapeHtml(titleA)} vs ${escapeHtml(titleB)}</title>
  <style>${SHARED_STYLES}</style>
</head>
<body>
  <header>
    <div class="eyebrow">${escapeHtml(result.verdictLabel)} · ${escapeHtml(language)}</div>
    <h1>${escapeHtml(titleA)} → ${escapeHtml(titleB)}</h1>
    <div class="muted">Compared with PlainDoc on ${escapeHtml(generatedAt)}</div>
  </header>

  <div class="card">
    <h2>Summary</h2>
    <p class="tldr">${escapeHtml(result.summary)}</p>
  </div>

  ${metricsHtml}
  ${changesHtml}
  ${unchangedHtml}
  ${recHtml}

  <footer>
    ${result.disclaimer ? `<p>${escapeHtml(result.disclaimer)}</p>` : ""}
    <p>Generated locally by PlainDoc.</p>
  </footer>
</body>
</html>`;
}
