const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * Turns user input into a fetchable http(s) URL, or null when it is not one.
 * Input without a scheme gets `https://` and must look like a domain (contain a dot).
 */
export function normalizeUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const explicit = HAS_SCHEME.test(trimmed);
  let url: URL;
  try {
    url = new URL(explicit ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname) return null;
  if (!explicit && !url.hostname.includes(".")) return null;
  return url.href;
}
