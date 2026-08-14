export function normalizePhoneInput(value: string): string {
  return value.replace(/\s+/g, '')
}
