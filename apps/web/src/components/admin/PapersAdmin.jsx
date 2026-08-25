'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { listPapers } from '@/lib/auth-client';
import styles from '@/components/admin/UsersAdmin.module.css';

export default function PapersAdmin() {
  const [papers, setPapers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listPapers();
      setPapers(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load papers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className={styles.page}>
      <div className={styles.navRow}>
        <Link href="/admin" className={styles.navLink}>
          Overview
        </Link>
        <Link href="/admin/users" className={styles.navLink}>
          Users
        </Link>
        <Link href="/admin/papers" className={`${styles.navLink} ${styles.navLinkActive}`}>
          Papers
        </Link>
      </div>

      {error ? <p className={`${styles.message} ${styles.messageErr}`}>{error}</p> : null}

      <section className={styles.panel}>
        <h2 className={styles.panelTitle}>Published papers</h2>
        <p className={styles.hint}>
          Papers are loaded from the content bank (import). Admins can preview CBT layout here — not
          create or edit papers in the UI.
        </p>

        {loading ? (
          <p className={styles.hint}>Loading…</p>
        ) : papers.length === 0 ? (
          <p className={styles.hint}>No papers in the bank yet. Import content to populate this list.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Title</th>
                <th>Skill</th>
                <th>Status</th>
                <th>Sections</th>
                <th>Questions</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {papers.map((paper) => (
                <tr key={paper.id}>
                  <td>{paper.title}</td>
                  <td>{paper.skill}</td>
                  <td>{paper.status}</td>
                  <td>{paper._count?.sections ?? 0}</td>
                  <td>{paper._count?.paperQuestions ?? 0}</td>
                  <td>
                    <Link href={`/admin/papers/${paper.id}/preview`} className={styles.ghostBtn}>
                      Preview CBT
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
