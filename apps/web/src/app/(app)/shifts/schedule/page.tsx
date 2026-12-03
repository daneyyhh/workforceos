'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Layers, Plus, Repeat } from 'lucide-react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, todayIso } from '@/lib/format';
import { useDepartmentOptions, useEmployeeOptions, useShiftOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';

interface ScheduleRow {
  id: string;
  effectiveFrom: string;
  effectiveTo?: string | null;
  rotationGroup?: string | null;
  shift: { code: string; name: string; startTime: string; endTime: string };
  employee: { id: string; employeeCode: string; firstName: string; lastName: string; department?: { name: string } };
}

interface CalendarPayload {
  fromDate: string;
  toDate: string;
  days: string[];
  dailyCoverage: Array<{
    date: string;
    scheduledCount: number;
    minStaffTarget: number;
    understaffed: boolean;
  }>;
  rows: Array<{
    employee: { id: string; employeeCode: string; firstName: string; lastName: string; department?: { name: string } };
    cells: Array<{
      date: string;
      shift: { code: string; name: string; startTime: string; endTime: string } | null;
      isWeeklyOff: boolean;
      holidayName: string | null;
      leaveCode: string | null;
      isUnavailable: boolean;
    }>;
  }>;
}

export default function ShiftSchedulePage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const employees = useEmployeeOptions();
  const shifts = useShiftOptions();
  const departments = useDepartmentOptions();
  const canUpdate = Boolean(hasPermission(me, 'shifts', 'UPDATE'));

  const [assignOpen, setAssignOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(todayIso());
  const [effectiveTo, setEffectiveTo] = useState('');

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkShiftId, setBulkShiftId] = useState('');
  const [bulkDeptId, setBulkDeptId] = useState('');
  const [bulkFrom, setBulkFrom] = useState(todayIso());
  const [bulkTo, setBulkTo] = useState('');
  const [bulkReplace, setBulkReplace] = useState(true);
  const [bulkOverride, setBulkOverride] = useState(false);

  const [rotOpen, setRotOpen] = useState(false);
  const [rotEmployees, setRotEmployees] = useState<string[]>([]);
  const [rotShifts, setRotShifts] = useState<string[]>([]);
  const [rotStart, setRotStart] = useState(todayIso());
  const [rotWeeks, setRotWeeks] = useState('2');

  const query = useQuery({
    queryKey: ['shifts', 'schedule'],
    queryFn: async () => (await api.get<ScheduleRow[]>('/shifts/schedule')).data,
  });

  const calendarQuery = useQuery({
    queryKey: ['shifts', 'calendar'],
    queryFn: async () => (await api.get<CalendarPayload>('/shifts/calendar')).data,
  });

  const assignMutation = useMutation({
    mutationFn: () =>
      api.post('/shifts/assign', {
        employeeId,
        shiftId,
        effectiveFrom,
        effectiveTo: effectiveTo || undefined,
      }),
    onSuccess: () => {
      toast.success('Shift assigned');
      setAssignOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['shifts'] });
    },
    onError: (err) => toast.error('Assignment failed', getErrorMessage(err)),
  });

  const bulkMutation = useMutation({
    mutationFn: () =>
      api.post('/shifts/bulk-assign', {
        shiftId: bulkShiftId,
        departmentId: bulkDeptId,
        effectiveFrom: bulkFrom,
        effectiveTo: bulkTo || undefined,
        replaceOpenEnded: bulkReplace,
        overrideConflicts: bulkOverride,
      }),
    onSuccess: (res: any) => {
      const data = res?.data;
      toast.success(
        `Bulk assigned ${data?.assignedCount ?? 0} employee(s)`,
        data?.conflicts?.length ? `${data.conflicts.length} advisory warning(s) noted.` : 'Zero conflicts detected.',
      );
      setBulkOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['shifts'] });
    },
    onError: (err) => toast.error('Bulk schedule conflict detected', getErrorMessage(err)),
  });

  const rotateMutation = useMutation({
    mutationFn: () =>
      api.post('/shifts/rotate', {
        employeeIds: rotEmployees,
        shiftSequenceIds: rotShifts,
        startDate: rotStart,
        weeksCount: Number(rotWeeks) || 2,
      }),
    onSuccess: (res: any) => {
      toast.success('Rotating schedule generated', `${res.data?.createdCount ?? res.createdCount ?? 0} assignment(s) created.`);
      setRotOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['shifts'] });
    },
    onError: (err) => toast.error('Rotation failed', getErrorMessage(err)),
  });

  const columns: Column<ScheduleRow>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})`,
    },
    { key: 'dept', header: 'Department', render: (r) => r.employee.department?.name ?? '—' },
    {
      key: 'shift',
      header: 'Shift',
      render: (r) => (
        <span className="font-medium">
          {r.shift.name} ({r.shift.startTime}–{r.shift.endTime})
        </span>
      ),
    },
    { key: 'from', header: 'Effective from', render: (r) => formatDate(r.effectiveFrom) },
    { key: 'to', header: 'Effective to', render: (r) => (r.effectiveTo ? formatDate(r.effectiveTo) : 'Ongoing') },
    { key: 'rot', header: 'Group', render: (r) => (r.rotationGroup ? <Badge variant="outline">{r.rotationGroup}</Badge> : '—') },
  ];

  const cal = calendarQuery.data;

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Time & Attendance"
        title="Shift Schedule & Staffing Calendar"
        description="Conflict-checked shift planning across departments, rest windows, approved leaves, holidays, and employee availability."
        actions={
          canUpdate ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setRotOpen(true)}>
                <Repeat className="h-4 w-4" /> Rotating schedule
              </Button>
              <Button variant="outline" size="sm" onClick={() => setBulkOpen(true)}>
                <Layers className="h-4 w-4" /> Bulk dept assign
              </Button>
              <Button size="sm" onClick={() => setAssignOpen(true)}>
                <Plus className="h-4 w-4" /> Assign shift
              </Button>
            </div>
          ) : null
        }
      />

      <Tabs defaultValue="calendar">
        <TabsList>
          <TabsTrigger value="calendar">7-Day Roster Matrix</TabsTrigger>
          <TabsTrigger value="assignments">Assignment Records</TabsTrigger>
        </TabsList>

        <TabsContent value="calendar">
          <Card className="p-4">
            {cal ? (
              <div className="table-scroll">
                <table className="w-full min-w-[780px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Employee</th>
                    {cal.days.map((d, i) => {
                      const cov = cal.dailyCoverage[i];
                      return (
                        <th key={d} className="min-w-[115px] px-2 py-2 font-medium">
                          <div>{formatDate(d)}</div>
                          <div className="mt-0.5 flex items-center gap-1 text-2xs">
                            <span>Staff: {cov?.scheduledCount ?? 0}</span>
                            {cov?.understaffed ? (
                              <span className="inline-flex items-center gap-0.5 text-warning">
                                <AlertTriangle className="h-3 w-3" /> Low
                              </span>
                            ) : null}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {cal.rows.map((row) => (
                    <tr key={row.employee.id} className="border-b border-border last:border-b-0">
                      <td className="py-2.5 pr-4 font-medium">
                        <div>{row.employee.firstName} {row.employee.lastName}</div>
                        <div className="text-2xs text-muted-foreground">{row.employee.department?.name ?? row.employee.employeeCode}</div>
                      </td>
                      {row.cells.map((c) => (
                        <td key={c.date} className="px-2 py-2 align-top">
                          {c.holidayName ? (
                            <Badge variant="default">{c.holidayName}</Badge>
                          ) : c.leaveCode ? (
                            <Badge variant="warning">Leave: {c.leaveCode}</Badge>
                          ) : c.isWeeklyOff ? (
                            <span className="text-muted-foreground">Weekly Off</span>
                          ) : c.shift ? (
                            <div>
                              <Badge variant={c.isUnavailable ? 'danger' : 'secondary'}>{c.shift.code}</Badge>
                              <div className="mt-0.5 text-2xs text-muted-foreground">
                                {c.shift.startTime}–{c.shift.endTime}
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">Unassigned</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            ) : (
              <p className="p-4 text-xs text-muted-foreground">Loading shift calendar…</p>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="assignments">
          <Card>
            <DataTable
              columns={columns}
              rows={query.data ?? []}
              loading={query.isLoading}
              error={query.isError ? getErrorMessage(query.error) : null}
              onRetry={() => void query.refetch()}
              emptyTitle="No shift assignments found"
            />
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Assign employee shift</DialogTitle></DialogHeader>
          <FormGrid columns={1}>
            <Field label="Employee" required>
              <EntitySelect value={employeeId} onValueChange={setEmployeeId} options={employees} placeholder="Select employee" />
            </Field>
            <Field label="Shift" required>
              <EntitySelect value={shiftId} onValueChange={setShiftId} options={shifts} placeholder="Select shift" />
            </Field>
            <Field label="Effective from" required>
              <Input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
            </Field>
            <Field label="Effective to (optional)">
              <Input type="date" value={effectiveTo} onChange={(e) => setEffectiveTo(e.target.value)} />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignOpen(false)}>Cancel</Button>
            <Button disabled={!employeeId || !shiftId || assignMutation.isPending} onClick={() => assignMutation.mutate()}>
              {assignMutation.isPending ? 'Assigning…' : 'Assign'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Bulk Conflict-Checked Shift Assignment</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Department" required>
              <EntitySelect value={bulkDeptId} onValueChange={setBulkDeptId} options={departments} placeholder="Select department" />
            </Field>
            <Field label="Target Shift" required>
              <EntitySelect value={bulkShiftId} onValueChange={setBulkShiftId} options={shifts} placeholder="Select shift" />
            </Field>
            <Field label="Effective From" required>
              <Input type="date" value={bulkFrom} onChange={(e) => setBulkFrom(e.target.value)} />
            </Field>
            <Field label="Effective To (Optional)">
              <Input type="date" value={bulkTo} onChange={(e) => setBulkTo(e.target.value)} />
            </Field>
          </FormGrid>
          <div className="space-y-2 pt-2 text-xs">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={bulkReplace} onChange={(e) => setBulkReplace(e.target.checked)} />
              Close prior open-ended assignments before start date
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={bulkOverride} onChange={(e) => setBulkOverride(e.target.checked)} />
              Override blocking conflicts (HR override)
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkOpen(false)}>Cancel</Button>
            <Button disabled={!bulkDeptId || !bulkShiftId || bulkMutation.isPending} onClick={() => bulkMutation.mutate()}>
              Run conflict check & assign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rotOpen} onOpenChange={setRotOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Generate weekly rotating schedule</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <FormGrid columns={2}>
              <Field label="Start date" required>
                <Input type="date" value={rotStart} onChange={(e) => setRotStart(e.target.value)} />
              </Field>
              <Field label="Number of weeks" required>
                <Input type="number" min={1} max={12} value={rotWeeks} onChange={(e) => setRotWeeks(e.target.value)} />
              </Field>
            </FormGrid>
            <Field label="Select employees" required>
              <div className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
                {employees.map((e) => (
                  <label key={e.value} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={rotEmployees.includes(e.value)}
                      onChange={(ev) =>
                        setRotEmployees((prev) =>
                          ev.target.checked ? [...prev, e.value] : prev.filter((id) => id !== e.value),
                        )
                      }
                    />
                    {e.label}
                  </label>
                ))}
              </div>
            </Field>
            <Field label="Select shifts in rotation order" required>
              <div className="max-h-28 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
                {shifts.map((s) => (
                  <label key={s.value} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={rotShifts.includes(s.value)}
                      onChange={(ev) =>
                        setRotShifts((prev) =>
                          ev.target.checked ? [...prev, s.value] : prev.filter((id) => id !== s.value),
                        )
                      }
                    />
                    {s.label}
                  </label>
                ))}
              </div>
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRotOpen(false)}>Cancel</Button>
            <Button
              disabled={rotEmployees.length === 0 || rotShifts.length === 0 || rotateMutation.isPending}
              onClick={() => rotateMutation.mutate()}
            >
              {rotateMutation.isPending ? 'Generating…' : 'Generate rotation'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
