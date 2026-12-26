/**
 * A link from a notification row. Only an in-app path is allowed: anything else (a javascript: or
 * data: URL, another site, a protocol-relative "//host") is dropped, because the row text comes from
 * the server and a bad value would otherwise run script or send the student away.
 */
export function safeNotificationLink(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  if (!url.startsWith('/') || url.startsWith('//') || url.startsWith('/\\')) return null;
  if (/[\u0000-\u001f]/.test(url)) return null;
  return url;
}
