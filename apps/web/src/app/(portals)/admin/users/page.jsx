'use client';

import { UserRole } from '@ielts/shared';
import UsersAdmin from '@/components/admin/UsersAdmin';
import PortalShell from '@/components/portals/PortalShell';

export default function AdminUsersPage() {
  return (
    <PortalShell
      allowedRole={UserRole.ADMIN}
      title="User management"
      description="Create students and faculty, deactivate accounts, and bulk-import students from CSV."
    >
      <UsersAdmin />
    </PortalShell>
  );
}
