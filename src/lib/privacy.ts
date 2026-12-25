export interface SensitiveFinding {
  type: "ssn" | "aadhaar" | "card" | "email" | "phone";
  label: string;
  count: number;
}

function luhnCheck(numStr: string): boolean {
  const digits = numStr.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

const SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/g;
const AADHAAR_RE = /\b[2-9]\d{3}\s\d{4}\s\d{4}\b/g;
const CARD_CANDIDATE_RE = /\b(?:\d[ -]*?){13,19}\b/g;

/**
 * Pure client-side scan for high-risk sensitive identifiers.
 * Never logs or returns raw matched values — only pattern types and counts.
 */
export function scanSensitiveText(text: string): SensitiveFinding[] {
  if (!text || text.length < 9) return [];
  const findings: SensitiveFinding[] = [];

  const ssnMatches = text.match(SSN_RE) ?? [];
  if (ssnMatches.length > 0) {
    findings.push({ type: "ssn", label: "SSN-like number", count: ssnMatches.length });
  }

  const aadhaarMatches = text.match(AADHAAR_RE) ?? [];
  if (aadhaarMatches.length > 0) {
    findings.push({ type: "aadhaar", label: "Aadhaar-like ID", count: aadhaarMatches.length });
  }

  const cardCandidates = text.match(CARD_CANDIDATE_RE) ?? [];
  const validCards = cardCandidates.filter((c) => luhnCheck(c));
  if (validCards.length > 0) {
    findings.push({ type: "card", label: "Payment card number", count: validCards.length });
  }

  return findings;
}

/**
 * Redacts detected SSN, Aadhaar, and Luhn-valid payment card patterns with calm placeholders.
 */
export function redactSensitiveText(text: string): string {
  let out = text.replace(SSN_RE, "[REDACTED-SSN]");
  out = out.replace(AADHAAR_RE, "[REDACTED-ID]");
  out = out.replace(CARD_CANDIDATE_RE, (match) =>
    luhnCheck(match) ? "[REDACTED-CARD]" : match
  );
  return out;
}
