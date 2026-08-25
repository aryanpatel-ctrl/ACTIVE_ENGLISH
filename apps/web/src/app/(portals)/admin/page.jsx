'use client';

import Link from 'next/link';
import { UserRole } from '@ielts/shared';
import PortalShell from '@/components/portals/PortalShell';
import styles from '@/components/portals/PortalShell.module.css';
import adminStyles from '@/components/admin/UsersAdmin.module.css';

export default function AdminHomePage() {
  return (
    <PortalShell
      allowedRole={UserRole.ADMIN}
      title="Admin portal"
      description="Manage users, papers, mock launches and institute analytics."
    >
      <div className={adminStyles.navRow}>
        <Link href="/admin" className={`${adminStyles.navLink} ${adminStyles.navLinkActive}`}>
          Overview
        </Link>
        <Link href="/admin/users" className={adminStyles.navLink}>
          Users
        </Link>
        <Link href="/admin/papers" className={adminStyles.navLink}>
          Papers
        </Link>
      </div>

      <div className={styles.grid}>
        <Link href="/admin/users" className={styles.card} style={{ textDecoration: 'none' }}>
          <strong>Users</strong>
          <span>Create, deactivate, CSV import</span>
        </Link>
        <Link href="/admin/papers" className={styles.card} style={{ textDecoration: 'none' }}>
          <strong>Papers</strong>
          <span>Browse bank + CBT preview</span>
        </Link>
        <article className={styles.card}>
          <strong>—</strong>
          <span>Active mocks (Phase 5)</span>
        </article>
        <article className={styles.card}>
          <strong>—</strong>
          <span>Pending writing reviews (Phase 4)</span>
        </article>
      </div>
    </PortalShell>
  );
}
