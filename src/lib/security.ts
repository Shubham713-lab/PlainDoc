export const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB ?? 20) || 20;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
export const MAX_TEXT_CHARS = 350_000;

export const ALLOWED_EXTENSIONS = new Set([
  "pdf",
  "docx",
  "pptx",
  "xlsx",
  "xls",
  "csv",
  "txt",
  "md",
  "html",
  "htm",
  "json",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
]);

export function sanitizeFilename(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? "document";
  const cleaned = base.replace(/[^a-zA-Z0-9._\- ()]/g, "_").trim();
  return cleaned.slice(0, 120) || "document";
}

export function getFileExtension(name: string): string {
  const idx = name.lastIndexOf(".");
  if (idx === -1) return "";
  return name.slice(idx + 1).toLowerCase();
}

export function isImageExtension(ext: string): boolean {
  return ["png", "jpg", "jpeg", "webp", "gif"].includes(ext);
}

/**
 * Validates that a user-provided URL is safe to fetch server-side (SSRF guard).
 * Allows only public http/https URLs and blocks loopback/private/link-local hosts.
 */
export function validateSafeExternalUrl(raw: string): { ok: true; url: URL } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return { ok: false, reason: "Please enter a valid URL starting with https:// or http://" };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, reason: "Only http:// and https:// URLs are supported." };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname === "0.0.0.0" ||
    hostname === "::1" ||
    hostname === "metadata.google.internal"
  ) {
    return { ok: false, reason: "Local and internal network URLs are blocked for security." };
  }

  // Block raw private IPv4 ranges
  const ipv4Match = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return { ok: false, reason: "Private IP addresses cannot be fetched." };
    }
  }

  // Block IPv6 unique-local / link-local
  if (hostname.includes(":")) {
    if (
      hostname.startsWith("fc") ||
      hostname.startsWith("fd") ||
      hostname.startsWith("fe80:") ||
      hostname === "::"
    ) {
      return { ok: false, reason: "Private or link-local IPv6 addresses cannot be fetched." };
    }
  }

  return { ok: true, url: parsed };
}

/** Simple sliding-window in-memory rate limiter with Retry-After metadata */
const requestBuckets = new Map<string, number[]>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  limit = 30,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();
  const existing = requestBuckets.get(key) ?? [];
  const fresh = existing.filter((ts) => now - ts < windowMs);
  if (fresh.length >= limit) {
    requestBuckets.set(key, fresh);
    const oldest = fresh[0] ?? now;
    const resetAtMs = oldest + windowMs;
    return {
      allowed: false,
      remaining: 0,
      resetAtMs,
      retryAfterSeconds: Math.max(1, Math.ceil((resetAtMs - now) / 1000)),
    };
  }
  fresh.push(now);
  requestBuckets.set(key, fresh);
  // Opportunistic cleanup to keep map bounded
  if (requestBuckets.size > 500) {
    for (const [k, vals] of requestBuckets.entries()) {
      const pruned = vals.filter((ts) => now - ts < windowMs);
      if (pruned.length === 0) requestBuckets.delete(k);
      else requestBuckets.set(k, pruned);
    }
  }
  return {
    allowed: true,
    remaining: limit - fresh.length,
    resetAtMs: now + windowMs,
    retryAfterSeconds: 0,
  };
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Remaining": String(result.remaining),
  };
  if (!result.allowed) {
    headers["Retry-After"] = String(result.retryAfterSeconds);
  }
  return headers;
}
