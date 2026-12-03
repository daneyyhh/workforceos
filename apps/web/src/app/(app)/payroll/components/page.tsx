'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { hasPermission } from '@/lib/permissions';

interface ComponentRow {
  id: string;
  code: string;
  name: string;
  type: 'EARNING' | 'DEDUCTION';
  calculationType: string;
  defaultValue: string;
  isTaxable: boolean;
  isStatutory: boolean;
}

export default function PayrollComponentsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canCreate = Boolean(hasPermission(me, 'payroll', 'CREATE'));

  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<'EARNING' | 'DEDUCTION'>('EARNING');
  const [calculationType, setCalculationType] = useState('FIXED');
  const [defaultValue, setDefaultValue] = useState('0');
  const [isTaxable, setIsTaxable] = useState(true);

  const query = useQuery({
    queryKey: ['payroll', 'components'],
    queryFn: async () => (await api.get<ComponentRow[]>('/payroll/components')).data,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/payroll/components', {
        code,
        name,
        type,
        calculationType,
        defaultValue,
        isTaxable,
        isStatutory: false,
      }),
    onSuccess: () => {
      toast.success('Salary component created');
      setOpen(false);
      setCode('');
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['payroll', 'components'] });
    },
    onError: (err) => toast.error('Creation failed', getErrorMessage(err)),
  });

  const columns: Column<ComponentRow>[] = [
    { key: 'code', header: 'Code', render: (r) => <Badge variant="secondary">{r.code}</Badge> },
    { key: 'name', header: 'Component', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'type', header: 'Type', render: (r) => <Badge variant={r.type === 'EARNING' ? 'success' : 'warning'}>{r.type}</Badge> },
    { key: 'calculationType', header: 'Calculation', render: (r) => r.calculationType.replaceAll('_', ' ') },
    { key: 'defaultValue', header: 'Default', align: 'right' },
    { key: 'statutory', header: 'Statutory', render: (r) => (r.isStatutory ? 'Yes' : 'No') },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Payroll & Compensation"
        title="Salary Components"
        description="Configurable earning and deduction building blocks."
        actions={
          canCreate ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" /> New component
            </Button>
          ) : null
        }
      />

      <Card>
        <DataTable
          columns={columns}
          rows={query.data ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
        />
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create salary component</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Code" required>
              <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="MEDICAL_ALLOWANCE" />
            </Field>
            <Field label="Name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Medical Allowance" />
            </Field>
            <Field label="Type">
              <EntitySelect
                value={type}
                onValueChange={(v) => setType(v as 'EARNING' | 'DEDUCTION')}
                options={[
                  { value: 'EARNING', label: 'Earning' },
                  { value: 'DEDUCTION', label: 'Deduction' },
                ]}
              />
            </Field>
            <Field label="Calculation method">
              <EntitySelect
                value={calculationType}
                onValueChange={setCalculationType}
                options={['FIXED', 'PERCENTAGE_OF_BASIC', 'PERCENTAGE_OF_GROSS'].map((c) => ({
                  value: c,
                  label: c.replaceAll('_', ' '),
                }))}
              />
            </Field>
            <Field label="Default value">
              <Input type="number" step="0.01" value={defaultValue} onChange={(e) => setDefaultValue(e.target.value)} />
            </Field>
          </FormGrid>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isTaxable} onChange={(e) => setIsTaxable(e.target.checked)} />
            Taxable under income tax TDS
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!code.trim() || !name.trim() || createMutation.isPending} onClick={() => createMutation.mutate()}>
              {createMutation.isPending ? 'Saving…' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
