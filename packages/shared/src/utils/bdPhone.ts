const BD_MOBILE_REGEX = /^01[3-9]\d{8}$/;

/**
 * Normalizes a Bangladesh mobile number to 11-digit local format (01XXXXXXXXX).
 * Accepts formats like +8801712345678, 8801712345678, 017-1234-5678, or Bangla digits.
 * Returns null if the input cannot be normalized to a valid BD mobile number.
 */
export function normalizeBdPhone(raw: string): string | null {
  if (!raw) return null;

  // Convert Bengali numerals (০-৯) to ASCII (0-9)
  const ascii = raw.replace(/[০-৯]/g, (digit) =>
    String(digit.charCodeAt(0) - "০".charCodeAt(0)),
  );

  // Strip all non-digit characters
  let digits = ascii.replace(/\D/g, "");

  if (digits.startsWith("880") && digits.length === 13) {
    digits = "0" + digits.slice(3);
  } else if (digits.startsWith("8800") && digits.length === 14) {
    digits = digits.slice(3);
  } else if (digits.length === 10 && digits.startsWith("1")) {
    digits = "0" + digits;
  }

  return BD_MOBILE_REGEX.test(digits) ? digits : null;
}

export function isValidBdPhone(raw: string): boolean {
  return normalizeBdPhone(raw) !== null;
}

export function maskBdPhone(phone: string): string {
  const normalized = normalizeBdPhone(phone) ?? phone;
  if (normalized.length < 7) return normalized;
  return `${normalized.slice(0, 3)}****${normalized.slice(-4)}`;
}

export function getBdOperator(phone: string): string {
  const normalized = normalizeBdPhone(phone);
  if (!normalized) return "UNKNOWN";
  const prefix = normalized.slice(0, 3);
  switch (prefix) {
    case "017":
    case "013":
      return "Grameenphone";
    case "018":
      return "Robi";
    case "019":
    case "014":
      return "Banglalink";
    case "016":
      return "Airtel";
    case "015":
      return "Teletalk";
    default:
      return "UNKNOWN";
  }
}
