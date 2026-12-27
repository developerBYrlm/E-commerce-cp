export const BD_PHONE_PREFIX = "+88";
export const BD_PHONE_DIGITS = 11;

/**
 * Extract the 11-digit Bangladesh local phone number from any user input or stored value.
 * Strips "+88" / "88" country prefix when pasted/loaded so the user only enters/sees the 11 digits.
 */
export function extractLocalPhoneDigits(raw = "") {
  if (raw === null || raw === undefined) return "";
  let digits = String(raw).replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("880") && digits.length >= 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith("88") && digits.length > BD_PHONE_DIGITS) {
    digits = digits.slice(2);
  }
  return digits.slice(0, BD_PHONE_DIGITS);
}

/**
 * Format any local or prefixed phone string into canonical "+88" + local digits (empty if no digits).
 */
export function formatBdPhone(raw = "") {
  const digits = extractLocalPhoneDigits(raw);
  return digits ? `${BD_PHONE_PREFIX}${digits}` : "";
}

/**
 * Validate that a phone number contains exactly 11 digits after optional "+88" / "88" prefix.
 */
export function isValidBdPhone(raw = "") {
  const digits = extractLocalPhoneDigits(raw);
  return digits.length === BD_PHONE_DIGITS;
}
