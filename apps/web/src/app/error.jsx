'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import styles from '@/components/system/SystemPage.module.css';

export default function ErrorPage({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className={styles.wrap}>
      <p className={styles.kicker}>Error</p>
      <h1 className={styles.title}>Something went wrong</h1>
      <p className={styles.copy}>The page failed to load. You can retry or return home.</p>
      <div className={styles.actions}>
        <button type="button" className={styles.solid} onClick={reset}>
          Try again
        </button>
        <Link className={styles.ghost} href="/">
          Back to home
        </Link>
      </div>
    </div>
  );
}
