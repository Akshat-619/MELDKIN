export function sanitizeExternalUrl(raw: string, maxLen = 500): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      const normalized = parsed.toString();
      if (normalized.length > maxLen) return '';
      return normalized;
    }
    return '';
  } catch {
    return '';
  }
}

export function isValidOptionalHttpUrl(raw: string, maxLen = 500): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return sanitizeExternalUrl(trimmed, maxLen).length > 0;
}
