'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Briefcase, Plus, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { DetailRow } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState, PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatCurrency, formatDate, todayIso } from '@/lib/format';
import { useDepartmentOptions, useEmployeeOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';

interface ClientProject {
  id: string;
  code: string;
  name: string;
  billingType: string;
  budgetAmount?: string | null;
  startDate: string;
  endDate?: string | null;
  status: string;
  department?: { id: string; name: string } | null;
}

interface ClientAssignment {
  id: string;
  roleTitle: string;
  allocationPercent: number;
  startDate: string;
  endDate?: string | null;
  isActive: boolean;
  project?: { id: string; code: string; name: string } | null;
  employee: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    department?: { name: string };
    designation?: { title: string };
  };
}

interface ClientDetail {
  id: string;
  code: string;
  name: string;
  industry?: string | null;
  contactPerson: string;
  email: string;
  phone?: string | null;
  gstNumber?: string | null;
  panNumber?: string | null;
  billingAddress?: string | null;
  city?: string | null;
  state?: string | null;
  country: string;
  contractStartDate?: string | null;
  contractEndDate?: string | null;
  monthlyRetainer?: string | null;
  status: string;
  notes?: string | null;
  projects: ClientProject[];
  assignments: ClientAssignment[];
}

export default function ClientDetailPage() {
  const params = useParams();
  const id = String(params.id ?? '');
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canCreate = Boolean(hasPermission(me, 'clients', 'CREATE'));

  const departments = useDepartmentOptions();
  const employees = useEmployeeOptions();

  const [projOpen, setProjOpen] = useState(false);
  const [projName, setProjName] = useState('');
  const [projDeptId, setProjDeptId] = useState('');
  const [projStart, setProjStart] = useState(todayIso());
  const [projBudget, setProjBudget] = useState('');

  const [assignOpen, setAssignOpen] = useState(false);
  const [assignEmpId, setAssignEmpId] = useState('');
  const [assignProjectId, setAssignProjectId] = useState('');
  const [assignRole, setAssignRole] = useState('');
  const [assignAlloc, setAssignAlloc] = useState('50');
  const [assignStart, setAssignStart] = useState(todayIso());

  const query = useQuery({
    queryKey: ['client', id],
    queryFn: async () => (await api.get<ClientDetail>(`/clients/${id}`)).data,
    enabled: Boolean(id),
  });

  const addProjMutation = useMutation({
    mutationFn: () =>
      api.post(`/clients/${id}/projects`, {
        name: projName.trim(),
        departmentId: projDeptId || undefined,
        startDate: projStart,
        budgetAmount: projBudget.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Project added');
      setProjOpen(false);
      setProjName('');
      setProjBudget('');
      void queryClient.invalidateQueries({ queryKey: ['client', id] });
    },
    onError: (err) => toast.error('Failed to add project', getErrorMessage(err)),
  });

  const assignMutation = useMutation({
    mutationFn: () =>
      api.post(`/clients/${id}/assignments`, {
        employeeId: assignEmpId,
        projectId: assignProjectId || undefined,
        roleTitle: assignRole.trim(),
        allocationPercent: Number(assignAlloc || 50),
        startDate: assignStart,
      }),
    onSuccess: () => {
      toast.success('Employee assigned to client');
      setAssignOpen(false);
      setAssignEmpId('');
      setAssignRole('');
      void queryClient.invalidateQueries({ queryKey: ['client', id] });
    },
    onError: (err) => toast.error('Assignment failed', getErrorMessage(err)),
  });

  if (query.isLoading) {
    return (
      <div className="page-shell space-y-5">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="page-shell">
        <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      </div>
    );
  }

  const client = query.data;

  const projectColumns: Column<ClientProject>[] = [
    { key: 'name', header: 'Project', render: (p) => <div><p className="font-medium">{p.name}</p><p className="text-2xs text-muted-foreground">{p.code}</p></div> },
    { key: 'dept', header: 'Department', render: (p) => p.department?.name ?? 'Cross-functional' },
    { key: 'dates', header: 'Timeline', render: (p) => `${formatDate(p.startDate)} → ${p.endDate ? formatDate(p.endDate) : 'Ongoing'}` },
    { key: 'budget', header: 'Budget', align: 'right', render: (p) => (p.budgetAmount ? formatCurrency(p.budgetAmount) : 'Restricted') },
    { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
  ];

  const assignColumns: Column<ClientAssignment>[] = [
    {
      key: 'employee',
      header: 'Assigned Employee',
      render: (a) => (
        <div>
          <p className="font-medium">{a.employee.firstName} {a.employee.lastName}</p>
          <p className="text-2xs text-muted-foreground">{a.employee.employeeCode} · {a.employee.department?.name ?? '—'}</p>
        </div>
      ),
    },
    { key: 'role', header: 'Client Role', render: (a) => a.roleTitle },
    { key: 'project', header: 'Project', render: (a) => a.project?.name ?? 'General Retainer' },
    { key: 'alloc', header: 'Allocation', align: 'right', render: (a) => `${a.allocationPercent}%` },
    { key: 'status', header: 'State', render: (a) => <StatusBadge status={a.isActive ? 'ACTIVE' : 'INACTIVE'} /> },
  ];

  return (
    <div className="page-shell space-y-6">
      <div className="flex items-center justify-between">
        <Button asChild variant="ghost" size="sm">
          <Link href="/clients"><ArrowLeft className="h-3.5 w-3.5" /> Clients</Link>
        </Button>
        <StatusBadge status={client.status} />
      </div>

      <PageHeader
        eyebrow={`${client.code} · ${client.industry || 'Enterprise Client'}`}
        title={client.name}
        description={`Contact: ${client.contactPerson} (${client.email})`}
        actions={
          canCreate ? (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setProjOpen(true)}>
                <Briefcase className="h-4 w-4" /> Add project
              </Button>
              <Button size="sm" onClick={() => setAssignOpen(true)}>
                <UserPlus className="h-4 w-4" /> Assign employee
              </Button>
            </div>
          ) : null
        }
      />

      <Card>
        <CardHeader><CardTitle>Client Profile & Contract Metadata</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <DetailRow label="Primary Contact" value={client.contactPerson} />
          <DetailRow label="Email" value={client.email} />
          <DetailRow label="Phone" value={client.phone || '—'} />
          <DetailRow label="Location" value={[client.city, client.state, client.country].filter(Boolean).join(', ')} />
          <DetailRow label="GSTIN / PAN" value={client.gstNumber || client.panNumber ? `${client.gstNumber ?? '—'} / ${client.panNumber ?? '—'}` : 'Restricted'} />
          <DetailRow label="Monthly Retainer" value={client.monthlyRetainer ? formatCurrency(client.monthlyRetainer) : 'Restricted'} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Projects ({client.projects.length})</CardTitle></CardHeader>
        <DataTable columns={projectColumns} rows={client.projects} rowKey={(p) => p.id} emptyTitle="No projects added yet" />
      </Card>

      <Card>
        <CardHeader><CardTitle>Assigned Workforce ({client.assignments.length})</CardTitle></CardHeader>
        <DataTable columns={assignColumns} rows={client.assignments} rowKey={(a) => a.id} emptyTitle="No employees assigned yet" />
      </Card>

      <Dialog open={projOpen} onOpenChange={setProjOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Client Project</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Project name" required className="sm:col-span-2">
              <Input value={projName} onChange={(e) => setProjName(e.target.value)} placeholder="Enterprise Cloud Migration" />
            </Field>
            <Field label="Department">
              <EntitySelect value={projDeptId} onValueChange={setProjDeptId} options={departments} allowEmpty placeholder="Select department" />
            </Field>
            <Field label="Start date" required>
              <Input type="date" value={projStart} onChange={(e) => setProjStart(e.target.value)} />
            </Field>
            <Field label="Budget (INR)" className="sm:col-span-2">
              <Input type="number" step="0.01" value={projBudget} onChange={(e) => setProjBudget(e.target.value)} />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setProjOpen(false)}>Cancel</Button>
            <Button disabled={!projName.trim() || addProjMutation.isPending} onClick={() => addProjMutation.mutate()}>
              <Plus className="h-4 w-4" /> Save project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Assign Employee to Client</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Employee" required className="sm:col-span-2">
              <EntitySelect value={assignEmpId} onValueChange={setAssignEmpId} options={employees} placeholder="Select employee" />
            </Field>
            <Field label="Project">
              <EntitySelect
                value={assignProjectId}
                onValueChange={setAssignProjectId}
                allowEmpty
                placeholder="General retainer"
                options={client.projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))}
              />
            </Field>
            <Field label="Allocation %" required>
              <Input type="number" min="1" max="100" value={assignAlloc} onChange={(e) => setAssignAlloc(e.target.value)} />
            </Field>
            <Field label="Client role title" required>
              <Input value={assignRole} onChange={(e) => setAssignRole(e.target.value)} placeholder="Technical Lead" />
            </Field>
            <Field label="Start date" required>
              <Input type="date" value={assignStart} onChange={(e) => setAssignStart(e.target.value)} />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignOpen(false)}>Cancel</Button>
            <Button disabled={!assignEmpId || !assignRole.trim() || assignMutation.isPending} onClick={() => assignMutation.mutate()}>
              Confirm assignment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
