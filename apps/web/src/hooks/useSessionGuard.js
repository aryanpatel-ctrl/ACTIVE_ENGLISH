'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  getApiBaseUrl,
  getStoredAuth,
  logoutRequest,
  refreshAccessToken,
} from '@/lib/auth-client';

function isAbortError(error) {
  return (
    error?.name === 'AbortError' ||
    error?.code === 20 ||
    (typeof DOMException !== 'undefined' &&
      error instanceof DOMException &&
      error.name === 'AbortError')
  );
}

/**
 * Professional session kick: open a JWT-authenticated SSE stream.
 * When admin deactivates the user, the API pushes `force_logout` via Redis
 * pub/sub — no polling.
 */
export function useSessionGuard({ enabled = true } = {}) {
  const router = useRouter();
  const kickingRef = useRef(false);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;

    let cancelled = false;
    let abort = new AbortController();
    let reconnectTimer = null;

    async function kick() {
      if (kickingRef.current || cancelled) return;
      kickingRef.current = true;
      await logoutRequest();
      if (!cancelled) router.replace('/login');
    }

    function parseSseChunk(buffer) {
      const events = [];
      const parts = buffer.split('\n\n');
      const rest = parts.pop() ?? '';
      for (const part of parts) {
        const dataLines = part
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trim());
        if (!dataLines.length) continue;
        const raw = dataLines.join('\n');
        try {
          events.push(JSON.parse(raw));
        } catch {
          events.push({ type: raw });
        }
      }
      return { events, rest };
    }

    async function connect() {
      if (cancelled) return;
      abort = new AbortController();

      try {
        let { accessToken } = getStoredAuth();
        if (!accessToken) {
          await kick();
          return;
        }

        let response = await fetch(`${getApiBaseUrl()}/api/auth/session-events`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'text/event-stream',
          },
          signal: abort.signal,
        });

        if (response.status === 401) {
          accessToken = await refreshAccessToken();
          if (!accessToken) {
            await kick();
            return;
          }
          response = await fetch(`${getApiBaseUrl()}/api/auth/session-events`, {
            headers: {
              Authorization: `Bearer ${accessToken}`,
              Accept: 'text/event-stream',
            },
            signal: abort.signal,
          });
        }

        if (!response.ok || !response.body) {
          if (!cancelled) {
            reconnectTimer = window.setTimeout(() => {
              void connect();
            }, 5_000);
          }
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parsed = parseSseChunk(buffer);
          buffer = parsed.rest;
          for (const event of parsed.events) {
            if (event?.type === 'force_logout') {
              await kick();
              return;
            }
          }
        }

        if (!cancelled && !kickingRef.current) {
          reconnectTimer = window.setTimeout(() => {
            void connect();
          }, 2_000);
        }
      } catch (error) {
        // Normal on unmount / React Strict Mode remount — ignore.
        if (cancelled || isAbortError(error)) return;
        if (!kickingRef.current) {
          reconnectTimer = window.setTimeout(() => {
            void connect();
          }, 5_000);
        }
      }
    }

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      try {
        abort.abort();
      } catch {
        // ignore
      }
    };
  }, [enabled, router]);
}
