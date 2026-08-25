'use client';

import { UserRole } from '@ielts/shared';
import PortalShell from '@/components/portals/PortalShell';
import styles from '@/components/portals/PortalShell.module.css';

export default function StudentHomePage() {
  return (
    <PortalShell
      allowedRole={UserRole.STUDENT}
      title="Student portal"
      description="Take assigned papers and track progress. Test engine arrives in Phase 3."
    >
      <div className={styles.grid}>
        <article className={styles.card}>
          <strong>—</strong>
          <span>Assigned mocks</span>
        </article>
        <article className={styles.card}>
          <strong>—</strong>
          <span>Average band</span>
        </article>
        <article className={styles.card}>
          <strong>—</strong>
          <span>Notifications</span>
        </article>
      </div>
    </PortalShell>
  );
}
