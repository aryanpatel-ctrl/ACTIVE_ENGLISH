import { Suspense } from 'react';
import UsersAdmin from '@/components/admin/UsersAdmin';
import { Skeleton } from '@/components/ui/skeleton';

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[36rem]" />}>
      <UsersAdmin />
    </Suspense>
  );
}
