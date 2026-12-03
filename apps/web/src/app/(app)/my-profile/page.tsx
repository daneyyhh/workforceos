'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { primaryRole, roleAccessLevel } from '@/lib/permissions';
import { fullName } from '@/lib/utils';

export default function MyProfilePage() {
  const { me, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && me?.employee?.id) {
      router.replace(`/employees/${me.employee.id}`);
    }
  }, [loading, me, router]);

  if (loading || me?.employee?.id) {
    return (
      <div className="page-shell space-y-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="page-shell space-y-5">
      <PageHeader eyebrow="Self Service" title="My Profile" />
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            <span>{me?.employee ? fullName(me.employee) : me?.email}</span>
            <Badge variant="default">{primaryRole(me)}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm text-muted-foreground">
          <p>{me?.email}</p>
          <p>Access Level: {roleAccessLevel(me)}</p>
          <p>No employee profile record is linked to this administrative user account.</p>
        </CardContent>
      </Card>
    </div>
  );
}
