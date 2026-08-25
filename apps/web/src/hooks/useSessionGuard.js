'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { fetchMe, getStoredAuth, logoutRequest } from '@/lib/auth-client';

const DEFAULT_INTERVAL_MS = 15_000;

/**
 * Periodically re-validates the session. When an admin deactivates the user,
 * JWT validation / refresh fails and this clears auth + redirects to login.
 */
export function useSessionGuard({ enabled = true, intervalMs = DEFAULT_INTERVAL_MS } = {}) {
  const router = useRouter();

  useEffect(() => {
    if (!enabled) return undefined;

    let cancelled = false;

    async function check() {
      const { accessToken } = getStoredAuth();
      if (!accessToken) {
        if (!cancelled) {
          await logoutRequest();
          router.replace('/login');
        }
        return;
      }

      try {
        await fetchMe(accessToken);
      } catch {
        if (!cancelled) {
          await logoutRequest();
          router.replace('/login');
        }
      }
    }

    const id = window.setInterval(check, intervalMs);
    const onFocus = () => {
      void check();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void check();
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, intervalMs, router]);
}
