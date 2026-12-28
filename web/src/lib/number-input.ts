export function normalizeThaiDigits(value: string) {
  return value.replace(/[๐-๙]/g, (digit) => String(digit.charCodeAt(0) - "๐".charCodeAt(0)));
}

/** Keep the digits and first decimal separator, accepting Thai digits as well. */
export function sanitizeNumericText(value: string) {
  const normalized = normalizeThaiDigits(value).replace(/[^\d.]/g, "");
  const decimal = normalized.indexOf(".");
  return decimal === -1
    ? normalized
    : normalized.slice(0, decimal + 1) + normalized.slice(decimal + 1).replaceAll(".", "");
}

/** Filter the input in place so controlled and uncontrolled fields display the same value immediately. */
export function filterNumericInput(input: HTMLInputElement, allowDecimal = false): string {
  const sanitize = allowDecimal ? sanitizeNumericText : (value: string) => normalizeThaiDigits(value).replace(/\D/g, "");
  const raw = input.value;
  const value = sanitize(raw);
  if (value !== raw) {
    const cursor = sanitize(raw.slice(0, input.selectionStart ?? raw.length)).length;
    input.value = value;
    input.setSelectionRange(cursor, cursor);
  }
  return value;
}
