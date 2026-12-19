const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | null | undefined): value is string {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

export function toSafeHttpUrl(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ? ''
    : `https://${trimmed.replace(/^\/+/, '')}`;
  if (!candidate) return '';
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.toString()
      : '';
  } catch {
    return '';
  }
}

export function toSafeMailtoHref(email: string | null | undefined, subject?: string): string {
  const trimmed = (email ?? '').trim();
  if (!trimmed || /[\r\n\s<>]/.test(trimmed) || !trimmed.includes('@')) {
    return '#';
  }
  const base = `mailto:${encodeURIComponent(trimmed)}`;
  return subject ? `${base}?subject=${encodeURIComponent(subject)}` : base;
}
