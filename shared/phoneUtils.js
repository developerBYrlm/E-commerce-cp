export const BD_PHONE_PREFIX = "+88";
export const BD_PHONE_DIGITS = 11;

/**
 * Strip leading "+88" (always, even on partial controlled values like "+880")
 * or raw pasted "8801XXXXXXXXX" (13+ digits) WITHOUT truncating typed digits
 * so validation and UI can flag both <11 and >11 digit inputs.
 */
export function stripBdPrefixDigits(raw = "") {
  if (raw === null || raw === undefined) return "";
  const str = String(raw).trim();
  if (!str) return "";
  if (str.startsWith(BD_PHONE_PREFIX)) {
    return str.slice(BD_PHONE_PREFIX.length).replace(/\D/g, "");
  }
  let digits = str.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("880") && digits.length >= 13) {
    digits = digits.slice(2);
  }
  return digits;
}

/**
 * Extract up to 11 local Bangladesh digits from any user input or stored value.
 */
export function extractLocalPhoneDigits(raw = "") {
  return stripBdPrefixDigits(raw).slice(0, BD_PHONE_DIGITS);
}

/**
 * Format any local or prefixed phone string into canonical "+88" + local digits (empty if no digits).
 */
export function formatBdPhone(raw = "") {
  const digits = stripBdPrefixDigits(raw);
  return digits ? `${BD_PHONE_PREFIX}${digits}` : "";
}

/**
 * Validate that a phone number contains strictly 11 digits after optional "+88" / "88" prefix.
 */
export function isValidBdPhone(raw = "") {
  return stripBdPrefixDigits(raw).length === BD_PHONE_DIGITS;
}
