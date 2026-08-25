'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fetchMe, getStoredAuth, logoutRequest } from '@/lib/auth-client';
import styles from './PortalShell.module.css';

export default function PortalShell({
  allowedRole,
  title,
  description,
  children,
}) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      const stored = getStoredAuth();
      if (!stored.accessToken) {
        router.replace('/login');
        return;
      }

      try {
        const me = await fetchMe(stored.accessToken);
        if (cancelled) return;
        if (me.role !== allowedRole) {
          router.replace('/login');
          return;
        }
        setUser(me);
        setReady(true);
      } catch {
        await logoutRequest();
        if (!cancelled) router.replace('/login');
      }
    }

    boot();
    return () => {
      cancelled = true;
    };
  }, [allowedRole, router]);

  const handleLogout = async () => {
    await logoutRequest();
    router.replace('/login');
  };

  if (!ready || !user) {
    return <div className={styles.loading}>Checking session…</div>;
  }

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.brand}>IELTS CBT OS</div>
        <div className={styles.meta}>
          <span>{user.fullName}</span>
          <span className={styles.role}>{user.role}</span>
          <button type="button" className={styles.logout} onClick={handleLogout}>
            Log out
          </button>
        </div>
      </header>
      <main className={styles.main}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.copy}>{description}</p>
        {children}
      </main>
    </div>
  );
}
