const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

/**
 * Validates and normalizes a user-supplied URL.
 * Automatically prefixes `https://` when the user omits a scheme on a domain-like string.
 * Rejects unsafe schemes (`javascript:`, `data:`, `file:`, etc.).
 */
export function normalizeSafeUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;

  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : trimmed.includes('.') || trimmed.startsWith('localhost')
      ? `https://${trimmed}`
      : null;

  if (!candidate) return null;

  try {
    const parsed = new URL(candidate);
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function deriveLinkLabel(url, explicitLabel = '') {
  const cleanLabel = String(explicitLabel || '').trim();
  if (cleanLabel) return cleanLabel;
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return 'Resource';
  }
}
