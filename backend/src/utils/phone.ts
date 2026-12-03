const E164 = /^\+[1-9]\d{7,14}$/;

/**
 * Normalizes common input forms (spaces, dashes, brackets, leading 00) to E.164.
 * Returns null when the result is not "+" followed by 8–15 digits. No country inference.
 */
export function normalizeE164(input: string): string | null {
  let value = input.trim().replace(/[\s\-().]/g, '');
  if (value.startsWith('00')) value = `+${value.slice(2)}`;
  return E164.test(value) ? value : null;
}

/** "+966512345123" → "+9665*****123" (contract example). */
export function maskPhone(phone: string): string {
  if (phone.length <= 8) return '*'.repeat(phone.length);
  return `${phone.slice(0, 5)}${'*'.repeat(phone.length - 8)}${phone.slice(-3)}`;
}
