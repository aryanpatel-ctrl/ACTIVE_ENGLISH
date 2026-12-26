const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504]);

/**
 * POST with a deadline and a few tries. A temporary failure (429, 5xx, a timeout, a dropped
 * connection) is retried after a growing pause; a request that is simply wrong (4xx) is not.
 * The last response is returned so the caller reports its status.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  opts: { timeoutMs?: number; tries?: number; delayMs?: number } = {},
): Promise<Response> {
  const timeoutMs = opts.timeoutMs ?? 60_000;
  const tries = opts.tries ?? 3;
  const delayMs = opts.delayMs ?? 1_000;
  let lastError: unknown;

  for (let attempt = 1; attempt <= tries; attempt += 1) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      if (response.ok || !RETRYABLE.has(response.status) || attempt === tries) return response;
    } catch (err) {
      lastError = err;
      if (attempt === tries) throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
  }
  throw lastError ?? new Error('AI request failed');
}
