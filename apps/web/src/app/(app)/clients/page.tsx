'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus, Search, Users } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Toolbar } from '@/components/ui/filters';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { StatCard } from '@/components/ui/stat-card';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatCurrency } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';

interface ClientRow {
  id: string;
  code: string;
  name: string;
  industry?: string | null;
  contactPerson: string;
  email: string;
  phone?: string | null;
  city?: string | null;
  state?: string | null;
  monthlyRetainer?: string | null;
  status: string;
  _count?: { projects: number; assignments: number };
}

export default function ClientsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canCreate = Boolean(hasPermission(me, 'clients', 'CREATE'));

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState(false);

  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [monthlyRetainer, setMonthlyRetainer] = useState('');

  const query = useQuery({
    queryKey: ['clients', search, status],
    queryFn: async () =>
      (
        await api.get<ClientRow[]>('/clients', {
          limit: 50,
          search: search || undefined,
          status: status || undefined,
        })
      ).data,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post<ClientRow>('/clients', {
        name: name.trim(),
        industry: industry.trim() || undefined,
        contactPerson: contactPerson.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        city: city.trim() || undefined,
        state: state.trim() || undefined,
        monthlyRetainer: monthlyRetainer.trim() || undefined,
      }),
    onSuccess: (res) => {
      toast.success('Client registered', `${res.name} (${res.code}) added to client directory.`);
      setOpen(false);
      setName('');
      setIndustry('');
      setContactPerson('');
      setEmail('');
      setPhone('');
      setCity('');
      setState('');
      setMonthlyRetainer('');
      void queryClient.invalidateQueries({ queryKey: ['clients'] });
    },
    onError: (err) => toast.error('Could not create client', getErrorMessage(err)),
  });

  const rows = query.data ?? [];
  const activeCount = rows.filter((c) => c.status === 'ACTIVE').length;
  const projectCount = rows.reduce((s, c) => s + (c._count?.projects ?? 0), 0);
  const assignmentCount = rows.reduce((s, c) => s + (c._count?.assignments ?? 0), 0);

  const columns: Column<ClientRow>[] = [
    {
      key: 'name',
      header: 'Client',
      render: (r) => (
        <Link href={`/clients/${r.id}`} className="block hover:underline">
          <p className="font-medium text-foreground">{r.name}</p>
          <p className="text-2xs text-muted-foreground">{r.code} · {r.industry || 'Enterprise'}</p>
        </Link>
      ),
    },
    {
      key: 'contact',
      header: 'Primary Contact',
      render: (r) => (
        <div>
          <p className="text-sm">{r.contactPerson}</p>
          <p className="text-2xs text-muted-foreground">{r.email}</p>
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Location',
      render: (r) => [r.city, r.state].filter(Boolean).join(', ') || 'India',
    },
    {
      key: 'projects',
      header: 'Projects',
      align: 'right',
      render: (r) => r._count?.projects ?? 0,
    },
    {
      key: 'assignments',
      header: 'Assigned Staff',
      align: 'right',
      render: (r) => r._count?.assignments ?? 0,
    },
    {
      key: 'retainer',
      header: 'Monthly Retainer',
      align: 'right',
      render: (r) => (r.monthlyRetainer ? formatCurrency(r.monthlyRetainer) : 'Restricted'),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
  ];

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Operations · Client Directory"
        title="Client Management"
        description="Dedicated client organizations, active engagement projects, and assigned delivery staff (isolated from employee records)."
        actions={
          canCreate ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" /> Register client
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Total clients" value={rows.length} icon={Building2} />
        <StatCard label="Active engagements" value={activeCount} accent="success" />
        <StatCard label="Client projects" value={projectCount} accent="primary" />
        <StatCard label="Assigned staff" value={assignmentCount} icon={Users} />
      </div>

      <Card>
        <Toolbar>
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search client code, name, contact or industry…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <EntitySelect
            value={status}
            onValueChange={setStatus}
            allowEmpty
            placeholder="All statuses"
            options={[
              { value: 'ACTIVE', label: 'Active' },
              { value: 'ON_HOLD', label: 'On Hold' },
              { value: 'INACTIVE', label: 'Inactive' },
            ]}
            className="w-44"
          />
        </Toolbar>
        <DataTable
          columns={columns}
          rows={rows}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          rowKey={(r) => r.id}
          emptyTitle="No client records match your filters"
        />
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Register New Client</DialogTitle>
          </DialogHeader>
          <FormGrid columns={2}>
            <Field label="Client organization name" required className="sm:col-span-2">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Enterprise Solutions Pvt. Ltd." />
            </Field>
            <Field label="Primary contact person" required>
              <Input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} placeholder="Rajesh Mehta" />
            </Field>
            <Field label="Contact email" required>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="billing@acme.in" />
            </Field>
            <Field label="Industry">
              <Input value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="FinTech / Healthcare / SaaS" />
            </Field>
            <Field label="Phone">
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 22 4000 1200" />
            </Field>
            <Field label="City">
              <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Mumbai" />
            </Field>
            <Field label="State">
              <Input value={state} onChange={(e) => setState(e.target.value)} placeholder="Maharashtra" />
            </Field>
            <Field label="Monthly retainer (INR)" className="sm:col-span-2">
              <Input type="number" step="0.01" value={monthlyRetainer} onChange={(e) => setMonthlyRetainer(e.target.value)} placeholder="500000" />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              disabled={!name.trim() || !contactPerson.trim() || !email.trim() || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending ? 'Saving…' : 'Create client'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
