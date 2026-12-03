'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AVAILABILITY_TYPES } from '@workforceos/shared';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, todayIso } from '@/lib/format';
import { useDepartmentOptions, useShiftOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';

interface AvailabilityRow {
  id: string;
  employeeId: string;
  availabilityType: string;
  dayOfWeek?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  preferredStartTime?: string | null;
  preferredEndTime?: string | null;
  reason?: string | null;
  status: string;
  employee: { id: string; employeeCode: string; firstName: string; lastName: string };
  preferredShift?: { name: string } | null;
}

interface OverviewDay {
  date: string;
  totalEmployees: number;
  available: number;
  preferred: number;
  unavailable: number;
  onLeave: number;
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function AvailabilityPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const shifts = useShiftOptions();
  const departments = useDepartmentOptions();

  const canApprove = Boolean(hasPermission(me, 'workforce', 'APPROVE'));

  const [open, setOpen] = useState(false);
  const [availType, setAvailType] = useState('PREFERRED');
  const [modeKind, setModeKind] = useState<'WEEKLY' | 'DATES'>('DATES');
  const [dayOfWeek, setDayOfWeek] = useState('1');
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(todayIso());
  const [preferredShiftId, setPreferredShiftId] = useState('');
  const [reason, setReason] = useState('');
  const [deptFilter, setDeptFilter] = useState('');

  const listQuery = useQuery({
    queryKey: ['workforce', 'availability'],
    queryFn: async () => (await api.get<AvailabilityRow[]>('/workforce/availability')).data,
  });

  const overviewQuery = useQuery({
    queryKey: ['workforce', 'availability', 'overview', deptFilter],
    queryFn: async () =>
      (
        await api.get<{ summary: OverviewDay[] }>('/workforce/availability/department-overview', {
          departmentId: deptFilter || undefined,
          days: 7,
        })
      ).data,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/workforce/availability', {
        availabilityType: availType,
        ...(modeKind === 'WEEKLY'
          ? { dayOfWeek: Number(dayOfWeek) }
          : { startDate, endDate }),
        preferredShiftId: preferredShiftId || undefined,
        reason: reason || undefined,
      }),
    onSuccess: () => {
      toast.success('Availability submitted');
      setOpen(false);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['workforce', 'availability'] });
    },
    onError: (err) => toast.error('Submission failed', getErrorMessage(err)),
  });

  const decideMutation = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      api.post(`/workforce/availability/${id}/${approve ? 'approve' : 'reject'}`, {}),
    onSuccess: () => {
      toast.success('Availability decision saved');
      void queryClient.invalidateQueries({ queryKey: ['workforce', 'availability'] });
    },
    onError: (err) => toast.error('Decision failed', getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/workforce/availability/${id}`),
    onSuccess: () => {
      toast.success('Availability entry removed');
      void queryClient.invalidateQueries({ queryKey: ['workforce', 'availability'] });
    },
    onError: (err) => toast.error('Delete failed', getErrorMessage(err)),
  });

  const columns: Column<AvailabilityRow>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})`,
    },
    { key: 'availabilityType', header: 'Type', render: (r) => <StatusBadge status={r.availabilityType} /> },
    {
      key: 'window',
      header: 'Schedule Window',
      render: (r) =>
        r.dayOfWeek !== null && r.dayOfWeek !== undefined
          ? `Every ${WEEKDAY_NAMES[r.dayOfWeek]}`
          : `${formatDate(r.startDate)} – ${formatDate(r.endDate)}`,
    },
    { key: 'preferredShift', header: 'Preferred Shift', render: (r) => r.preferredShift?.name ?? '—' },
    { key: 'status', header: 'Approval', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'reason', header: 'Notes', render: (r) => r.reason ?? '—' },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          {canApprove && r.status === 'PENDING' ? (
            <>
              <Button size="icon-sm" variant="outline" onClick={() => decideMutation.mutate({ id: r.id, approve: true })}>
                <Check className="h-3.5 w-3.5 text-success" />
              </Button>
              <Button size="icon-sm" variant="outline" onClick={() => decideMutation.mutate({ id: r.id, approve: false })}>
                <X className="h-3.5 w-3.5 text-danger" />
              </Button>
            </>
          ) : null}
          {r.employeeId === me?.employee?.id ? (
            <Button size="icon-sm" variant="ghost" onClick={() => deleteMutation.mutate(r.id)}>
              <Trash2 className="h-3.5 w-3.5 text-danger" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const overviewCols: Column<OverviewDay>[] = [
    { key: 'date', header: 'Date', render: (r) => formatDate(r.date) },
    { key: 'totalEmployees', header: 'Headcount', align: 'right' },
    { key: 'available', header: 'Available', align: 'right', render: (r) => <Badge variant="success">{r.available}</Badge> },
    { key: 'preferred', header: 'Preferred Window', align: 'right' },
    { key: 'unavailable', header: 'Unavailable', align: 'right', render: (r) => <Badge variant="warning">{r.unavailable}</Badge> },
    { key: 'onLeave', header: 'On Leave', align: 'right', render: (r) => <Badge variant="secondary">{r.onLeave}</Badge> },
  ];

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        eyebrow="Workforce Planning"
        title="Workforce Availability & Preferences"
        description="Capture weekly preferences, unavailable dates, and temporary schedule overrides for conflict-aware shift planning."
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> Submit availability
          </Button>
        }
      />

      <Tabs defaultValue="requests">
        <TabsList>
          <TabsTrigger value="requests">Availability Entries</TabsTrigger>
          <TabsTrigger value="overview">7-Day Staffing Capacity</TabsTrigger>
        </TabsList>

        <TabsContent value="requests">
          <Card>
            <DataTable
              columns={columns}
              rows={listQuery.data ?? []}
              loading={listQuery.isLoading}
              emptyTitle="No availability entries found"
            />
          </Card>
        </TabsContent>

        <TabsContent value="overview" className="space-y-4">
          <div className="w-64">
            <EntitySelect
              value={deptFilter}
              onValueChange={setDeptFilter}
              options={departments}
              placeholder="All departments"
              allowEmpty
            />
          </div>
          <Card>
            <DataTable
              columns={overviewCols}
              rows={overviewQuery.data?.summary ?? []}
              loading={overviewQuery.isLoading}
              emptyTitle="No availability overview computed"
            />
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Submit Availability / Unavailability</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Availability Type" required>
              <EntitySelect
                value={availType}
                onValueChange={setAvailType}
                options={AVAILABILITY_TYPES.map((t) => ({ value: t, label: t.replaceAll('_', ' ') }))}
              />
            </Field>
            <Field label="Schedule Scope">
              <EntitySelect
                value={modeKind}
                onValueChange={(v) => setModeKind(v as 'WEEKLY' | 'DATES')}
                options={[
                  { value: 'DATES', label: 'Specific Date Range' },
                  { value: 'WEEKLY', label: 'Recurring Weekday' },
                ]}
              />
            </Field>
            {modeKind === 'WEEKLY' ? (
              <Field label="Weekday" className="sm:col-span-2">
                <EntitySelect
                  value={dayOfWeek}
                  onValueChange={setDayOfWeek}
                  options={WEEKDAY_NAMES.map((label, idx) => ({ value: String(idx), label }))}
                />
              </Field>
            ) : (
              <>
                <Field label="Start Date" required><Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></Field>
                <Field label="End Date" required><Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></Field>
              </>
            )}
            <Field label="Preferred Shift (Optional)" className="sm:col-span-2">
              <EntitySelect value={preferredShiftId} onValueChange={setPreferredShiftId} options={shifts} placeholder="Any shift" allowEmpty />
            </Field>
            <Field label="Reason / Details" className="sm:col-span-2">
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Personal commitment / preferred working hours" />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={createMutation.isPending} onClick={() => createMutation.mutate()}>
              Save availability
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
