'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, ChevronDown, ChevronRight, Network, UserCog, Users } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field } from '@/components/ui/input';
import { StatCard } from '@/components/ui/stat-card';
import { EmptyState, ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { useEmployeeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';

interface OrgNode {
  id: string;
  employeeCode: string;
  name: string;
  workEmail: string;
  designation: string;
  department: string;
  employmentStatus: string;
  children: OrgNode[];
}

interface OrgOverview {
  company: { companyName: string; city?: string; state?: string; timezone: string; currency: string } | null;
  departments: Array<{ id: string; code: string; name: string }>;
  teams: Array<{ id: string; code: string; name: string }>;
  totalEmployees: number;
}

function OrgTreeNode({ node, depth = 0 }: { node: OrgNode; depth?: number }) {
  const [expanded, setExpanded] = useState(depth < 3);
  const hasChildren = node.children && node.children.length > 0;

  return (
    <div className="space-y-1.5">
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2.5 transition-colors hover:border-primary/40"
        style={{ marginLeft: `${depth * 20}px` }}
      >
        <div className="flex items-center gap-2.5">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={expanded ? 'Collapse direct reports' : 'Expand direct reports'}
            >
              {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
          ) : (
            <span className="inline-block w-5" />
          )}
          <div>
            <p className="text-sm font-medium text-foreground">
              {node.name}{' '}
              <span className="text-xs font-normal text-muted-foreground">({node.employeeCode})</span>
            </p>
            <p className="text-xs text-muted-foreground">
              {node.designation} · {node.department}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {hasChildren ? <Badge variant="secondary">{node.children.length} reports</Badge> : null}
          <StatusBadge status={node.employmentStatus} />
        </div>
      </div>
      {expanded && hasChildren ? (
        <div className="space-y-1.5">
          {node.children.map((child) => (
            <OrgTreeNode key={child.id} node={child} depth={depth + 1} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function OrganizationPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();
  const canUpdate = Boolean(hasPermission(me, 'organization', 'UPDATE'));

  const [assignOpen, setAssignOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [reportingManagerId, setReportingManagerId] = useState('');

  const overviewQuery = useQuery({
    queryKey: ['organization', 'overview'],
    queryFn: async () => (await api.get<OrgOverview>('/organization')).data,
  });

  const chartQuery = useQuery({
    queryKey: ['organization', 'chart'],
    queryFn: async () => (await api.get<OrgNode[]>('/organization/chart')).data,
  });

  const assignMutation = useMutation({
    mutationFn: () =>
      api.post('/organization/assign-manager', {
        employeeId,
        reportingManagerId: reportingManagerId || null,
      }),
    onSuccess: () => {
      toast.success('Reporting line updated', 'Organization chart has been refreshed.');
      setAssignOpen(false);
      setEmployeeId('');
      setReportingManagerId('');
      void queryClient.invalidateQueries({ queryKey: ['organization'] });
    },
    onError: (err) => toast.error('Assignment failed', getErrorMessage(err)),
  });

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Organization structure"
        title="Organization & Hierarchy"
        description="Interactive reporting chart and corporate hierarchy with circular reporting protection."
        actions={
          canUpdate ? (
            <Button size="sm" onClick={() => setAssignOpen(true)}>
              <UserCog className="h-4 w-4" /> Assign reporting manager
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Company"
          value={overviewQuery.data?.company?.companyName ?? 'WorkforceOS'}
          hint={`${overviewQuery.data?.company?.city ?? 'Bengaluru'} · ${overviewQuery.data?.company?.timezone ?? 'Asia/Kolkata'}`}
          icon={Building2}
        />
        <StatCard
          label="Departments"
          value={overviewQuery.data?.departments.length ?? 0}
          hint="Active departments"
          icon={Network}
          href="/departments"
        />
        <StatCard
          label="Total workforce"
          value={overviewQuery.data?.totalEmployees ?? 0}
          hint={`${overviewQuery.data?.teams.length ?? 0} teams configured`}
          icon={Users}
          href="/teams"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Interactive Organization Chart</CardTitle>
        </CardHeader>
        <CardContent>
          {chartQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-lg" />
              ))}
            </div>
          ) : chartQuery.isError ? (
            <ErrorState message={getErrorMessage(chartQuery.error)} onRetry={() => void chartQuery.refetch()} />
          ) : (chartQuery.data ?? []).length === 0 ? (
            <EmptyState title="No reporting hierarchy found" description="Add employees to render the organization chart." />
          ) : (
            <div className="space-y-2">
              {(chartQuery.data ?? []).map((root) => (
                <OrgTreeNode key={root.id} node={root} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign reporting manager</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Employee" required>
              <EntitySelect
                value={employeeId}
                onValueChange={setEmployeeId}
                options={employees}
                placeholder="Select employee"
              />
            </Field>
            <Field label="Reporting manager" hint="Leave empty to place employee at root level">
              <EntitySelect
                value={reportingManagerId}
                onValueChange={setReportingManagerId}
                options={employees.filter((e) => e.value !== employeeId)}
                placeholder="No manager (root)"
                allowEmpty
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!employeeId || assignMutation.isPending}
              onClick={() => assignMutation.mutate()}
            >
              {assignMutation.isPending ? 'Saving…' : 'Save reporting line'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
