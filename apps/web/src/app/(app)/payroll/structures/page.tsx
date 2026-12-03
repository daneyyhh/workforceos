'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader, EmptyState, ErrorState } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { todayIso } from '@/lib/format';
import { useEmployeeOptions, useSalaryStructureOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';

interface Structure {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  items: Array<{ id: string; calculationType: string; value: string; component: { code: string; name: string; type: string } }>;
  _count?: { employeeAssignments: number };
}

export default function SalaryStructuresPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();
  const structureOpts = useSalaryStructureOptions();
  const canAssign = Boolean(hasPermission(me, 'employee_financial', 'CREATE'));
  const canCreateStructure = Boolean(hasPermission(me, 'payroll', 'CREATE'));

  const [assignOpen, setAssignOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [salaryStructureId, setSalaryStructureId] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(todayIso());
  const [annualCtc, setAnnualCtc] = useState('');
  const [taxRegime, setTaxRegime] = useState('NEW');
  const [ptState, setPtState] = useState('KA');
  const [revisionReason, setRevisionReason] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const query = useQuery({
    queryKey: ['payroll', 'structures'],
    queryFn: async () => (await api.get<Structure[]>('/payroll/structures')).data,
  });

  const compQuery = useQuery({
    queryKey: ['payroll', 'components'],
    queryFn: async () =>
      (await api.get<Array<{ id: string; code: string; calculationType: string; defaultValue: string }>>('/payroll/components'))
        .data,
  });

  const assignMutation = useMutation({
    mutationFn: () =>
      api.post('/payroll/assignments', {
        employeeId,
        salaryStructureId,
        effectiveFrom,
        annualCtc,
        taxRegime,
        ptState,
        revisionReason: revisionReason || undefined,
      }),
    onSuccess: () => {
      toast.success('Salary assigned successfully');
      setAssignOpen(false);
      setAnnualCtc('');
      void queryClient.invalidateQueries({ queryKey: ['payroll'] });
    },
    onError: (err) => toast.error('Assignment failed', getErrorMessage(err)),
  });

  const createMutation = useMutation({
    mutationFn: () => {
      const defaults = (compQuery.data ?? []).slice(0, 4).map((c, idx) => ({
        componentId: c.id,
        calculationType: c.calculationType,
        value: c.defaultValue,
        sortOrder: idx + 1,
      }));
      return api.post('/payroll/structures', { code, name, description: description || undefined, items: defaults });
    },
    onSuccess: () => {
      toast.success('Salary structure created');
      setCreateOpen(false);
      setCode('');
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['payroll'] });
    },
    onError: (err) => toast.error('Creation failed', getErrorMessage(err)),
  });

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Payroll & Compensation"
        title="Salary Structures & Assignments"
        description="Configure Indian compensation templates and assign effective-dated CTC revisions."
        actions={
          <>
            {canCreateStructure ? (
              <Button variant="outline" size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" /> New structure
              </Button>
            ) : null}
            {canAssign ? (
              <Button size="sm" onClick={() => setAssignOpen(true)}>
                <UserCheck className="h-4 w-4" /> Assign salary
              </Button>
            ) : null}
          </>
        }
      />

      {query.isLoading ? (
        <Skeleton className="h-56 w-full rounded-xl" />
      ) : query.isError ? (
        <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (query.data ?? []).length === 0 ? (
        <EmptyState title="No salary structures configured" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {(query.data ?? []).map((s) => (
            <Card key={s.id}>
              <CardHeader className="flex-row items-start justify-between">
                <div>
                  <CardTitle>{s.name}</CardTitle>
                  <p className="text-xs text-muted-foreground">{s.description ?? s.code}</p>
                </div>
                <Badge variant="secondary">{s._count?.employeeAssignments ?? 0} assigned</Badge>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {s.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-xs border-b border-border/60 py-1.5 last:border-0">
                    <span>{item.component.name}</span>
                    <span className="text-muted-foreground">
                      {item.calculationType.replaceAll('_', ' ')} ({item.value})
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Assign / Revise Employee Salary</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Employee" required className="sm:col-span-2">
              <EntitySelect value={employeeId} onValueChange={setEmployeeId} options={employees} placeholder="Select employee" />
            </Field>
            <Field label="Salary structure" required className="sm:col-span-2">
              <EntitySelect value={salaryStructureId} onValueChange={setSalaryStructureId} options={structureOpts} placeholder="Select structure" />
            </Field>
            <Field label="Annual CTC (INR)" required>
              <Input type="number" step="0.01" value={annualCtc} onChange={(e) => setAnnualCtc(e.target.value)} placeholder="1200000" />
            </Field>
            <Field label="Effective from" required>
              <Input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
            </Field>
            <Field label="Income tax regime">
              <EntitySelect
                value={taxRegime}
                onValueChange={setTaxRegime}
                options={[
                  { value: 'NEW', label: 'New Regime' },
                  { value: 'OLD', label: 'Old Regime' },
                ]}
              />
            </Field>
            <Field label="PT state">
              <EntitySelect
                value={ptState}
                onValueChange={setPtState}
                options={[
                  { value: 'KA', label: 'Karnataka (KA)' },
                  { value: 'MH', label: 'Maharashtra (MH)' },
                ]}
              />
            </Field>
          </FormGrid>
          <Field label="Revision reason" className="mt-2">
            <Input value={revisionReason} onChange={(e) => setRevisionReason(e.target.value)} placeholder="Annual appraisal / Promotion" />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignOpen(false)}>Cancel</Button>
            <Button disabled={!employeeId || !salaryStructureId || !annualCtc || assignMutation.isPending} onClick={() => assignMutation.mutate()}>
              {assignMutation.isPending ? 'Saving…' : 'Assign salary'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create salary structure</DialogTitle></DialogHeader>
          <FormGrid columns={1}>
            <Field label="Structure code" required>
              <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="INDIA_EXEC_2026" />
            </Field>
            <Field label="Structure name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Executive CTC Structure" />
            </Field>
            <Field label="Description">
              <Input value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button disabled={!code.trim() || !name.trim() || createMutation.isPending} onClick={() => createMutation.mutate()}>
              {createMutation.isPending ? 'Creating…' : 'Create structure'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
