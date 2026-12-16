const publicMediaPathPattern = /^\/upload\/(?:product|business|category|brand|homepage)\/[^?#]+/i;

/**
 * Returns the path portion of a public Core media URL.
 * Absolute URLs are accepted only as a compatibility path for records written
 * before media URLs became environment-independent.
 */
export function getPublicMediaPath(value: string): string | null {
  const normalized = value.trim();
  if (publicMediaPathPattern.test(normalized)) return normalized;

  try {
    const parsed = new URL(normalized);
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && publicMediaPathPattern.test(parsed.pathname)) {
      return parsed.pathname + parsed.search + parsed.hash;
    }
  } catch {
    // Non-URL values are left unchanged.
  }

  return null;
}

/**
 * Mongoose setter: persist Core-owned media references without an origin.
 * External image URLs are preserved as-is.
 */
export function normalizeStoredMediaReference(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const normalized = value.trim();
  return getPublicMediaPath(normalized) ?? normalized;
}

export function normalizeStoredMediaReferences(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeStoredMediaReference);
  return normalizeStoredMediaReference(value);
}
