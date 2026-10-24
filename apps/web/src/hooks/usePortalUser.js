'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fetchMe, getStoredAuth, logoutRequest } from '@/lib/auth-client';
import { useSessionGuard } from '@/hooks/useSessionGuard';

/**
 * The sign-in check every portal shell (admin, faculty, student) runs: which user is signed in,
 * whether the page may be drawn, and the force-logout listener (docs/IMPROVEMENT_PLAN.md 6.5).
 *
 * `ready` is always false on the first render, on the server and in the browser alike. Seeding it
 * from localStorage made the server emit the loading skeleton while the client emitted the full
 * shell, which is the hydration mismatch React reported. An effect flips it straight after mount,
 * so the skeleton is still momentary. A signed-in user of another role is sent to /login.
 */
export function usePortalUser(role) {
  const router = useRouter();
  const [user, setUser] = useState(() => {
    if (typeof window === 'undefined') return null;
    const stored = getStoredAuth();
    return stored?.user && stored.user.role === role ? stored.user : null;
  });
  const [ready, setReady] = useState(false);

  useSessionGuard({ enabled: ready });

  useEffect(() => {
    // Recovers what the initialiser used to do, but after hydration.
    const stored = getStoredAuth();
    if (stored?.user && stored.user.role === role) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only value; see above
      setReady(true);
    }
  }, [role]);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      try {
        const me = await fetchMe();
        if (cancelled) return;
        if (me.role !== role) {
          router.replace('/login');
          return;
        }
        setUser(me);
        setReady(true);
      } catch {
        if (cancelled) return;
        const stored = getStoredAuth();
        if (!stored?.user || stored.user.role !== role) {
          await logoutRequest();
          if (!cancelled) router.replace('/login');
        }
      }
    }

    boot();
    return () => {
      cancelled = true;
    };
  }, [role, router]);

  return { user, ready };
}
