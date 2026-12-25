import JSZip from "jszip";
import mammoth from "mammoth";
import * as XLSX from "xlsx";
import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import {
  ALLOWED_EXTENSIONS,
  MAX_TEXT_CHARS,
  MAX_UPLOAD_BYTES,
  getFileExtension,
  isImageExtension,
  sanitizeFilename,
  validateSafeExternalUrl,
} from "./security";
import type { IngestedDocument } from "./types";
import { countWords, makeId } from "./utils";

const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  csv: "text/csv",
  txt: "text/plain",
  md: "text/markdown",
  html: "text/html",
  htm: "text/html",
  json: "application/json",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

function truncateText(text: string, warnings: string[]): string {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (normalized.length > MAX_TEXT_CHARS) {
    warnings.push(
      `This document was very long and has been trimmed to the first ${MAX_TEXT_CHARS.toLocaleString()} characters for processing.`
    );
    return normalized.slice(0, MAX_TEXT_CHARS);
  }
  return normalized;
}

function stripXmlEntities(xml: string): string {
  return xml
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

async function extractPptxText(buffer: Buffer): Promise<{ text: string; slideCount: number }> {
  const zip = await JSZip.loadAsync(buffer);
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = Number(a.match(/slide(\d+)\.xml/)?.[1] ?? 0);
      const numB = Number(b.match(/slide(\d+)\.xml/)?.[1] ?? 0);
      return numA - numB;
    });

  const sections: string[] = [];
  for (let i = 0; i < slideFiles.length; i++) {
    const file = zip.files[slideFiles[i]];
    if (!file) continue;
    const xml = await file.async("string");
    // Collect paragraph blocks (<a:p>...</a:p>) and extract text runs (<a:t>...</a:t>)
    const paragraphs = xml.match(/<a:p\b[^>]*>[\s\S]*?<\/a:p>/g) ?? [];
    const lines = paragraphs
      .map((p) => {
        const runs = Array.from(p.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) =>
          stripXmlEntities(m[1] ?? "")
        );
        return runs.join("").trim();
      })
      .filter(Boolean);

    if (lines.length > 0) {
      sections.push(`## Slide ${i + 1}\n${lines.join("\n")}`);
    }
  }

  return {
    text: sections.join("\n\n"),
    slideCount: slideFiles.length,
  };
}

function extractSpreadsheetText(buffer: Buffer): string {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const parts: string[] = [];

  for (const sheetName of workbook.SheetNames.slice(0, 10)) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: "" });
    const nonEmpty = rows.filter((r) => r.some((cell) => String(cell).trim() !== "")).slice(0, 200);
    if (nonEmpty.length === 0) continue;

    const lines = nonEmpty.map((row, idx) => {
      const cells = row.slice(0, 20).map((c) => String(c).replace(/\|/g, "\\|").replace(/\n/g, " "));
      const rowStr = `| ${cells.join(" | ")} |`;
      if (idx === 0) {
        const sep = `| ${cells.map(() => "---").join(" | ")} |`;
        return `${rowStr}\n${sep}`;
      }
      return rowStr;
    });

    parts.push(`## Sheet: ${sheetName}\n${lines.join("\n")}`);
  }

  return parts.join("\n\n");
}

function extractHtmlArticle(html: string, url?: string): { title?: string; text: string } {
  const { document } = parseHTML(html);
  const reader = new Readability(document as unknown as Document);
  const article = reader.parse();
  if (article && article.textContent?.trim()) {
    return {
      title: article.title || undefined,
      text: article.textContent.trim(),
    };
  }
  // Fallback: remove script/style and return body text
  document.querySelectorAll("script, style, noscript, nav, footer").forEach((el) => el.remove());
  const title = document.title?.trim() || (url ? new URL(url).hostname : undefined);
  const bodyText = document.body?.textContent ?? "";
  return {
    title,
    text: bodyText.replace(/\s+\n/g, "\n").replace(/[ \t]{2,}/g, " ").trim(),
  };
}

export async function ingestFileBuffer(params: {
  buffer: Buffer;
  fileName: string;
  mimeType?: string;
}): Promise<IngestedDocument> {
  const safeName = sanitizeFilename(params.fileName);
  const ext = getFileExtension(safeName);

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported file type ".${ext || "unknown"}". Supported formats: PDF, DOCX, PPTX, XLSX, CSV, TXT, MD, HTML, JSON, PNG, JPG, WEBP, GIF.`
    );
  }

  if (params.buffer.byteLength === 0) {
    throw new Error("The uploaded file is empty.");
  }

  if (params.buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error(`File exceeds the ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB limit.`);
  }

  const resolvedMime = MIME_BY_EXT[ext] ?? params.mimeType ?? "application/octet-stream";
  const warnings: string[] = [];
  let extractedText = "";
  let pageCount: number | undefined;
  let binaryBase64: string | undefined;
  let previewDataUrl: string | undefined;

  if (ext === "pdf") {
    binaryBase64 = params.buffer.toString("base64");
    // Only attach inline preview data URL when reasonably sized (<= 8 MB) so browser stays snappy
    if (params.buffer.byteLength <= 8 * 1024 * 1024) {
      previewDataUrl = `data:application/pdf;base64,${binaryBase64}`;
    } else {
      warnings.push("PDF preview is omitted for files over 8 MB, though full AI reading still works.");
    }
    try {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(params.buffer));
      pageCount = pdf.numPages;
      const result = await extractText(pdf, { mergePages: false });
      const pages = Array.isArray(result.text) ? result.text : [String(result.text ?? "")];
      extractedText = pages
        .map((p, i) => (p.trim() ? `--- Page ${i + 1} ---\n${p.trim()}` : ""))
        .filter(Boolean)
        .join("\n\n");
      if (!extractedText.trim()) {
        warnings.push("This looks like a scanned or image-based PDF. AI will read it visually using OCR.");
      }
    } catch {
      warnings.push("Text preview extraction skipped; AI will read this PDF directly using vision.");
    }
  } else if (isImageExtension(ext)) {
    binaryBase64 = params.buffer.toString("base64");
    previewDataUrl = `data:${resolvedMime};base64,${binaryBase64}`;
    extractedText = `[Image document: ${safeName}. AI will read all text, tables, and visual details directly.]`;
  } else if (ext === "docx") {
    const result = await mammoth.extractRawText({ buffer: params.buffer });
    extractedText = result.value;
    if (!extractedText.trim()) {
      warnings.push("No readable text was found inside this DOCX file.");
    }
  } else if (ext === "pptx") {
    const { text, slideCount } = await extractPptxText(params.buffer);
    pageCount = slideCount;
    extractedText = text;
    if (!extractedText.trim()) {
      warnings.push("No text was extracted from this presentation (slides may contain only images).");
    }
  } else if (ext === "xlsx" || ext === "xls" || ext === "csv") {
    extractedText = extractSpreadsheetText(params.buffer);
    if (!extractedText.trim()) {
      warnings.push("No non-empty cells were found in this spreadsheet.");
    }
  } else if (ext === "html" || ext === "htm") {
    const raw = params.buffer.toString("utf-8");
    extractedText = extractHtmlArticle(raw).text;
  } else {
    extractedText = params.buffer.toString("utf-8");
  }

  const finalText = truncateText(extractedText, warnings);
  const titleBase = safeName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || safeName;

  return {
    id: makeId("doc"),
    title: titleBase,
    sourceType: "file",
    mimeType: resolvedMime,
    fileName: safeName,
    fileSizeBytes: params.buffer.byteLength,
    pageCount,
    wordCount: countWords(finalText),
    extractedText: finalText,
    binaryBase64,
    previewDataUrl,
    warnings: warnings.length > 0 ? warnings : undefined,
    createdAt: new Date().toISOString(),
  };
}

export function ingestPastedText(params: { text: string; title?: string }): IngestedDocument {
  const warnings: string[] = [];
  const trimmed = params.text.trim();
  if (trimmed.length < 20) {
    throw new Error("Please paste at least 20 characters of text to simplify.");
  }
  const finalText = truncateText(trimmed, warnings);
  const autoTitle =
    params.title?.trim() ||
    finalText.split("\n")[0]?.slice(0, 60).trim() ||
    "Pasted Document";

  return {
    id: makeId("txt"),
    title: autoTitle,
    sourceType: "text",
    mimeType: "text/plain",
    wordCount: countWords(finalText),
    extractedText: finalText,
    warnings: warnings.length > 0 ? warnings : undefined,
    createdAt: new Date().toISOString(),
  };
}

export async function ingestExternalUrl(rawUrl: string): Promise<IngestedDocument> {
  const validation = validateSafeExternalUrl(rawUrl);
  if (!validation.ok) {
    throw new Error(validation.reason);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  let response: Response;
  try {
    response = await fetch(validation.url.toString(), {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent": "PlainDocBot/1.0 (Document Simplifier)",
        Accept: "text/html,text/plain,application/pdf,*/*;q=0.8",
      },
    });
  } catch (err) {
    const msg = err instanceof Error && err.name === "AbortError" ? "The URL took too long to respond." : "Could not reach that URL.";
    throw new Error(msg);
  } finally {
    clearTimeout(timeout);
  }

  // Re-validate final URL after redirects to guard against SSRF via redirect
  const finalCheck = validateSafeExternalUrl(response.url || validation.url.toString());
  if (!finalCheck.ok) {
    throw new Error(finalCheck.reason);
  }

  if (!response.ok) {
    throw new Error(`Could not fetch URL (HTTP ${response.status}).`);
  }

  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  const arrayBuf = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);

  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error(`Remote document exceeds the ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB limit.`);
  }

  if (contentType.includes("application/pdf")) {
    const urlPathName = finalCheck.url.pathname.split("/").pop() || "remote-document.pdf";
    const doc = await ingestFileBuffer({
      buffer,
      fileName: urlPathName.endsWith(".pdf") ? urlPathName : `${urlPathName}.pdf`,
      mimeType: "application/pdf",
    });
    return { ...doc, sourceType: "url", url: finalCheck.url.toString() };
  }

  const warnings: string[] = [];
  const rawText = buffer.toString("utf-8");
  const isHtml = contentType.includes("text/html") || /<html[\s>]/i.test(rawText);
  const extracted = isHtml ? extractHtmlArticle(rawText, finalCheck.url.toString()) : { text: rawText };
  const finalText = truncateText(extracted.text, warnings);

  if (finalText.length < 40) {
    throw new Error("Could not extract enough readable text from that web page. Try pasting the text instead.");
  }

  return {
    id: makeId("url"),
    title: extracted.title || finalCheck.url.hostname,
    sourceType: "url",
    mimeType: isHtml ? "text/html" : "text/plain",
    url: finalCheck.url.toString(),
    wordCount: countWords(finalText),
    extractedText: finalText,
    warnings: warnings.length > 0 ? warnings : undefined,
    createdAt: new Date().toISOString(),
  };
}
