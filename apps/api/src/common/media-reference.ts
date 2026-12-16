const publicCoreMediaPathPattern = /^\/upload\/(?:product|business|category|brand|homepage)\/[^?#]+/i;

export function getCoreMediaPath(value: string): string | null {
  const normalized = value.trim();
  if (publicCoreMediaPathPattern.test(normalized)) return normalized;

  try {
    const parsed = new URL(normalized);
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && publicCoreMediaPathPattern.test(parsed.pathname)) {
      return parsed.pathname + parsed.search + parsed.hash;
    }
  } catch {
    // Preserve values that are not valid absolute URLs.
  }

  return null;
}

export function normalizeStoredCoreMediaReference(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const normalized = value.trim();
  return getCoreMediaPath(normalized) ?? normalized;
}

export function normalizeStoredCoreMediaReferences(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeStoredCoreMediaReference);
  return normalizeStoredCoreMediaReference(value);
}
