'use client';

import { UserRole } from '@ielts/shared';
import PapersAdmin from '@/components/admin/PapersAdmin';
import PortalShell from '@/components/portals/PortalShell';

export default function AdminPapersPage() {
  return (
    <PortalShell
      allowedRole={UserRole.ADMIN}
      title="Papers"
      description="Browse imported papers and preview the CBT layout. Papers are not created in the admin UI."
    >
      <PapersAdmin />
    </PortalShell>
  );
}
