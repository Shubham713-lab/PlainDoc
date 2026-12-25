import assert from "node:assert/strict";
import test from "node:test";
import { chunkDocumentText, estimateTokens } from "../src/lib/ai/chunking";
import { findCitationMatch } from "../src/lib/citation";
import { buildStandaloneHtmlReport } from "../src/lib/exportHtml";
import { redactSensitiveText, scanSensitiveText } from "../src/lib/privacy";
import { validateSafeExternalUrl, sanitizeFilename, checkRateLimit } from "../src/lib/security";
import {
  buildCompareMarkdownReport,
  buildMarkdownReport,
  countWords,
  formatBytes,
  makeSimplificationKey,
} from "../src/lib/utils";

test("blocks localhost and private IPv4/IPv6 URLs", () => {
  assert.equal(validateSafeExternalUrl("http://localhost:3000").ok, false);
  assert.equal(validateSafeExternalUrl("http://127.0.0.1/secret").ok, false);
  assert.equal(validateSafeExternalUrl("http://169.254.169.254/latest/meta-data").ok, false);
  assert.equal(validateSafeExternalUrl("http://10.0.0.5/internal").ok, false);
  assert.equal(validateSafeExternalUrl("http://192.168.1.1").ok, false);
  assert.equal(validateSafeExternalUrl("file:///etc/passwd").ok, false);
  assert.equal(validateSafeExternalUrl("https://example.com/report.pdf").ok, true);
});

test("sanitizes dangerous filenames", () => {
  assert.equal(sanitizeFilename("../../etc/passwd"), "passwd");
  assert.equal(sanitizeFilename("my<doc>?.pdf"), "my_doc__.pdf");
});

test("enforces sliding-window rate limits", () => {
  const key = `test-${Date.now()}`;
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, false);
});

test("utility formatting helpers work properly", () => {
  assert.equal(countWords("Hello   world from PlainDoc"), 4);
  assert.equal(countWords("   "), 0);
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(2048), "2.0 KB");
  assert.equal(makeSimplificationKey("eli5", "Hindi"), "eli5:Hindi");
});

test("markdown export includes checked action items and personal notes", () => {
  const md = buildMarkdownReport(
    {
      id: "doc_1",
      title: "Sample Contract",
      sourceType: "text",
      mimeType: "text/plain",
      wordCount: 50,
      extractedText: "Sample text",
      createdAt: "2026-12-24T00:00:00.000Z",
    },
    {
      detectedCategory: "legal",
      categoryLabel: "Contract",
      readingDifficultyOriginal: "Complex",
      estimatedReadMinutesSaved: 5,
      tldr: "Short summary.",
      takeaways: ["Point one"],
      sections: [{ title: "Intro", reference: "Section 1", simplified: "Simple intro.", keyPoints: [] }],
      actionItems: [
        { task: "Sign agreement", priority: "high" },
        { task: "Pay deposit", priority: "medium" },
      ],
      risks: [],
      glossary: [],
      keyMetrics: [],
      questionsToAsk: [],
    },
    "plain",
    "English",
    {
      checkedActions: { 0: true },
      notes: "Ask about renewal email notice.",
    }
  );
  assert.equal(md.includes("- [x] **Sign agreement**"), true);
  assert.equal(md.includes("- [ ] **Pay deposit**"), true);
  assert.equal(md.includes("## Personal Notes\nAsk about renewal email notice."), true);
});

test("citation matcher highlights sections, pages, and named headings", () => {
  const sample = `1. TERM. Starts Jan 1.

2. RENT. $2,150 per month.

3. DEPOSIT. $3,225 refundable.`;
  const sec2 = findCitationMatch(sample, "Section 2");
  assert.equal(sec2.found, true);
  assert.equal(sec2.match.startsWith("2. RENT."), true);

  const paged = `--- Page 1 ---\nIntro text\n\n--- Page 2 ---\nPayment terms here.`;
  const p2 = findCitationMatch(paged, "Page 2");
  assert.equal(p2.found, true);
  assert.equal(p2.match.includes("Payment terms"), true);

  const miss = findCitationMatch(sample, "zzzznonexistent");
  assert.equal(miss.found, false);
});

test("compare markdown export formats metrics and changes cleanly", () => {
  const md = buildCompareMarkdownReport(
    "Lease v1",
    "Lease v2",
    {
      summary: "Rent increased slightly.",
      verdict: "caution",
      verdictLabel: "Read closely",
      changedMetrics: [{ label: "Rent", before: "$2,000", after: "$2,100", impact: "worse" }],
      changes: [
        {
          title: "Higher rent",
          category: "modified",
          impact: "worse",
          before: "$2,000",
          after: "$2,100",
          explanation: "Monthly rent went up $100.",
          reference: "Section 2",
        },
      ],
      unchangedHighlights: ["Utilities unchanged."],
    },
    "English"
  );
  assert.equal(md.includes("# Comparison: Lease v1 → Lease v2"), true);
  assert.equal(md.includes("| Rent | $2,000 | $2,100 | worse |"), true);
  assert.equal(md.includes("### Higher rent"), true);
});

test("privacy scanner detects and redacts sensitive identifiers", () => {
  const sample = "SSN: 123-45-6789 and ID: 2345 6789 0123 and note: hello";
  const findings = scanSensitiveText(sample);
  assert.equal(findings.some((f) => f.type === "ssn"), true);
  assert.equal(findings.some((f) => f.type === "aadhaar"), true);
  const redacted = redactSensitiveText(sample);
  assert.equal(redacted.includes("123-45-6789"), false);
  assert.equal(redacted.includes("[REDACTED-SSN]"), true);
  assert.equal(redacted.includes("[REDACTED-ID]"), true);
});

test("standalone HTML exporter escapes untrusted content safely", () => {
  const html = buildStandaloneHtmlReport(
    {
      id: "doc_x",
      title: "<script>alert(1)</script> Lease",
      sourceType: "text",
      mimeType: "text/plain",
      wordCount: 10,
      extractedText: "",
      createdAt: "2026-12-25T00:00:00.000Z",
    },
    {
      detectedCategory: "legal",
      categoryLabel: "Lease",
      readingDifficultyOriginal: "Complex",
      estimatedReadMinutesSaved: 4,
      tldr: "Summary with <b>tag</b>.",
      takeaways: ["Point one"],
      sections: [{ title: "Intro", reference: "Section 1", simplified: "Text", keyPoints: [] }],
      actionItems: [],
      risks: [],
      glossary: [],
      keyMetrics: [],
      questionsToAsk: [],
    },
    "plain",
    "English"
  );
  assert.equal(html.includes("<script>alert(1)</script>"), false);
  assert.equal(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"), true);
});

test("document chunker respects page markers and estimates tokens", () => {
  assert.equal(estimateTokens("12345678"), 2);
  const longText = [
    "--- Page 1 ---\n" + "alpha ".repeat(120),
    "--- Page 2 ---\n" + "beta ".repeat(120),
    "--- Page 3 ---\n" + "gamma ".repeat(120),
  ].join("\n\n");
  const chunks = chunkDocumentText(longText, 900);
  assert.equal(chunks.length >= 2, true);
  assert.equal(chunks[0].label, "Part 1");
});
