'use client';

import { UserRole } from '@ielts/shared';
import PortalShell from '@/components/portals/PortalShell';
import styles from '@/components/portals/PortalShell.module.css';

export default function FacultyHomePage() {
  return (
    <PortalShell
      allowedRole={UserRole.FACULTY}
      title="Faculty portal"
      description="Review assigned writing submissions. Queue tabs arrive in Phase 4."
    >
      <div className={styles.grid}>
        <article className={styles.card}>
          <strong>—</strong>
          <span>Pending</span>
        </article>
        <article className={styles.card}>
          <strong>—</strong>
          <span>In review</span>
        </article>
        <article className={styles.card}>
          <strong>—</strong>
          <span>Reviewed</span>
        </article>
      </div>
    </PortalShell>
  );
}
