'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Repeat, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input, Textarea } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, todayIso } from '@/lib/format';
import { useEmployeeOptions, useShiftOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';

interface SwapRow {
  id: string;
  requestType: string;
  swapDate: string;
  reason: string;
  status: string;
  targetEmployeeId?: string | null;
  requesterEmployee: { id: string; employeeCode: string; firstName: string; lastName: string };
  targetEmployee?: { id: string; employeeCode: string; firstName: string; lastName: string } | null;
  requesterShift: { code: string; name: string; startTime: string; endTime: string };
  targetShift?: { code: string; name: string; startTime: string; endTime: string } | null;
}

export default function ShiftSwapsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();
  const shifts = useShiftOptions();

  const canApprove = Boolean(hasPermission(me, 'workforce', 'APPROVE') || hasPermission(me, 'shifts', 'APPROVE'));

  const [open, setOpen] = useState(false);
  const [requestType, setRequestType] = useState('SWAP');
  const [swapDate, setSwapDate] = useState(todayIso());
  const [requesterShiftId, setRequesterShiftId] = useState('');
  const [targetShiftId, setTargetShiftId] = useState('');
  const [targetEmployeeId, setTargetEmployeeId] = useState('');
  const [reason, setReason] = useState('');

  const query = useQuery({
    queryKey: ['shifts', 'swaps'],
    queryFn: async () => (await api.get<SwapRow[]>('/shifts/swaps')).data,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/shifts/swaps', {
        requestType,
        swapDate,
        requesterShiftId,
        targetShiftId: targetShiftId || undefined,
        targetEmployeeId: targetEmployeeId || undefined,
        reason,
      }),
    onSuccess: () => {
      toast.success('Shift swap request submitted');
      setOpen(false);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['shifts', 'swaps'] });
    },
    onError: (err) => toast.error('Swap request failed', getErrorMessage(err)),
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'accept-target' | 'decline-target' | 'approve' | 'reject' }) =>
      api.post(`/shifts/swaps/${id}/${action}`, {}),
    onSuccess: () => {
      toast.success('Shift swap updated');
      void queryClient.invalidateQueries({ queryKey: ['shifts'] });
    },
    onError: (err) => toast.error('Action failed', getErrorMessage(err)),
  });

  const columns: Column<SwapRow>[] = [
    { key: 'swapDate', header: 'Date', render: (r) => formatDate(r.swapDate) },
    { key: 'requestType', header: 'Type', render: (r) => <Badge variant="outline">{r.requestType}</Badge> },
    {
      key: 'requester',
      header: 'Requester',
      render: (r) => `${r.requesterEmployee.firstName} ${r.requesterEmployee.lastName}`,
    },
    {
      key: 'coworker',
      header: 'Swap / Cover With',
      render: (r) => (r.targetEmployee ? `${r.targetEmployee.firstName} ${r.targetEmployee.lastName}` : 'Any coverage'),
    },
    {
      key: 'shifts',
      header: 'Shift Exchange',
      render: (r) => `${r.requesterShift.name} → ${r.targetShift?.name ?? 'Cover'}`,
    },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          {r.status === 'PENDING_TARGET' && r.targetEmployeeId === me?.employee?.id ? (
            <>
              <Button size="sm" variant="outline" onClick={() => actionMutation.mutate({ id: r.id, action: 'accept-target' })}>
                Accept
              </Button>
              <Button size="sm" variant="ghost" onClick={() => actionMutation.mutate({ id: r.id, action: 'decline-target' })}>
                Decline
              </Button>
            </>
          ) : null}
          {canApprove && (r.status === 'PENDING_MANAGER' || r.status === 'PENDING_TARGET') ? (
            <>
              <Button size="icon-sm" variant="outline" onClick={() => actionMutation.mutate({ id: r.id, action: 'approve' })}>
                <Check className="h-3.5 w-3.5 text-success" />
              </Button>
              <Button size="icon-sm" variant="outline" onClick={() => actionMutation.mutate({ id: r.id, action: 'reject' })}>
                <X className="h-3.5 w-3.5 text-danger" />
              </Button>
            </>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Shift Coordination"
        title="Shift Swaps & Replacements"
        description="Collaborate on shift swaps and coverage replacements with automated schedule updates upon manager approval."
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> Request swap
          </Button>
        }
      />

      <Card>
        <DataTable columns={columns} rows={query.data ?? []} loading={query.isLoading} emptyTitle="No shift swap requests yet" />
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Request Shift Swap or Replacement</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Request Type">
              <EntitySelect
                value={requestType}
                onValueChange={setRequestType}
                options={[
                  { value: 'SWAP', label: 'Mutual Shift Swap' },
                  { value: 'REPLACEMENT', label: 'Coverage Replacement' },
                ]}
              />
            </Field>
            <Field label="Swap Date" required>
              <Input type="date" value={swapDate} onChange={(e) => setSwapDate(e.target.value)} />
            </Field>
            <Field label="Your Assigned Shift" required>
              <EntitySelect value={requesterShiftId} onValueChange={setRequesterShiftId} options={shifts} placeholder="Select current shift" />
            </Field>
            <Field label="Requested Target Shift">
              <EntitySelect value={targetShiftId} onValueChange={setTargetShiftId} options={shifts} placeholder="Target shift" allowEmpty />
            </Field>
            <Field label="Coworker (Optional)" className="sm:col-span-2">
              <EntitySelect value={targetEmployeeId} onValueChange={setTargetEmployeeId} options={employees} placeholder="Select teammate" allowEmpty />
            </Field>
            <Field label="Reason" required className="sm:col-span-2">
              <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain swap / coverage need" />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!requesterShiftId || !reason.trim() || createMutation.isPending} onClick={() => createMutation.mutate()}>
              <Repeat className="h-4 w-4" /> Submit request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
