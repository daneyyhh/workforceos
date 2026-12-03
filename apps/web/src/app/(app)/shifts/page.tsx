'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SHIFT_PATTERN_TYPES } from '@workforceos/shared';
import { CalendarDays, Layers, Pencil, Plus, Repeat, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, getErrorMessage } from '@/lib/api';
import { useDepartmentOptions } from '@/lib/options';
import { hasPermission } from '@/lib/permissions';
import type { Shift } from '@/lib/types';

interface ShiftPatternRow {
  id: string;
  code: string;
  name: string;
  patternType: string;
  description?: string | null;
  minStaffPerShift: number;
  minRestHours: number;
  rotationCycleDays?: number | null;
  department?: { name: string } | null;
  isActive: boolean;
}

export default function ShiftsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const departments = useDepartmentOptions();

  const canCreate = Boolean(hasPermission(me, 'shifts', 'CREATE'));
  const canUpdate = Boolean(hasPermission(me, 'shifts', 'UPDATE'));
  const canDelete = Boolean(hasPermission(me, 'shifts', 'DELETE'));

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Shift | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('18:30');
  const [isOvernight, setIsOvernight] = useState(false);
  const [graceMinutesLate, setGraceMinutesLate] = useState('15');
  const [breakDurationMinutes, setBreakDurationMinutes] = useState('60');
  const [deleteTarget, setDeleteTarget] = useState<Shift | null>(null);

  const [patOpen, setPatOpen] = useState(false);
  const [patCode, setPatCode] = useState('');
  const [patName, setPatName] = useState('');
  const [patType, setPatType] = useState('FIXED');
  const [patMinStaff, setPatMinStaff] = useState('2');
  const [patMinRest, setPatMinRest] = useState('11');
  const [patDeptId, setPatDeptId] = useState('');

  const query = useQuery({
    queryKey: ['shifts'],
    queryFn: async () => (await api.get<Shift[]>('/shifts')).data,
  });

  const patternsQuery = useQuery({
    queryKey: ['shifts', 'patterns'],
    queryFn: async () => (await api.get<ShiftPatternRow[]>('/shifts/patterns')).data,
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? api.patch(`/shifts/${editing.id}`, {
            name,
            startTime,
            endTime,
            isOvernight,
            graceMinutesLate: Number(graceMinutesLate),
            breakDurationMinutes: Number(breakDurationMinutes),
          })
        : api.post('/shifts', {
            code,
            name,
            startTime,
            endTime,
            isOvernight,
            graceMinutesLate: Number(graceMinutesLate),
            breakDurationMinutes: Number(breakDurationMinutes),
          }),
    onSuccess: () => {
      toast.success(editing ? 'Shift updated' : 'Shift created');
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['shifts'] });
    },
    onError: (err) => toast.error('Save failed', getErrorMessage(err)),
  });

  const savePatternMutation = useMutation({
    mutationFn: () =>
      api.post('/shifts/patterns', {
        code: patCode || undefined,
        name: patName,
        patternType: patType,
        minStaffPerShift: Number(patMinStaff) || 1,
        minRestHours: Number(patMinRest) || 11,
        departmentId: patDeptId || undefined,
      }),
    onSuccess: () => {
      toast.success('Shift pattern created');
      setPatOpen(false);
      setPatCode('');
      setPatName('');
      void queryClient.invalidateQueries({ queryKey: ['shifts', 'patterns'] });
    },
    onError: (err) => toast.error('Pattern save failed', getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/shifts/${id}`),
    onSuccess: () => {
      toast.success('Shift deleted');
      void queryClient.invalidateQueries({ queryKey: ['shifts'] });
    },
    onError: (err) => toast.error('Cannot delete shift', getErrorMessage(err)),
  });

  const columns: Column<Shift>[] = [
    { key: 'code', header: 'Code', render: (r) => <Badge variant="secondary">{r.code}</Badge> },
    { key: 'name', header: 'Shift name', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'timing', header: 'Timing (IST)', render: (r) => `${r.startTime} – ${r.endTime}` },
    { key: 'shiftType', header: 'Type', render: (r) => <Badge variant="outline">{String((r as any).shiftType ?? 'FIXED')}</Badge> },
    { key: 'overnight', header: 'Window', render: (r) => (r.isOvernight ? <Badge variant="warning">Overnight</Badge> : 'Day') },
    { key: 'graceMinutesLate', header: 'Grace (min)', align: 'right' },
    { key: 'breakDurationMinutes', header: 'Break (min)', align: 'right' },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          {canUpdate ? (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                setEditing(r);
                setCode(r.code);
                setName(r.name);
                setStartTime(r.startTime);
                setEndTime(r.endTime);
                setIsOvernight(r.isOvernight);
                setGraceMinutesLate(String(r.graceMinutesLate));
                setBreakDurationMinutes(String(r.breakDurationMinutes));
                setOpen(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          ) : null}
          {canDelete ? (
            <Button variant="ghost" size="icon-sm" className="text-danger" onClick={() => setDeleteTarget(r)}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const patternCols: Column<ShiftPatternRow>[] = [
    { key: 'code', header: 'Code', render: (r) => <Badge variant="secondary">{r.code}</Badge> },
    { key: 'name', header: 'Pattern Name', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'patternType', header: 'Mode', render: (r) => <Badge variant="outline">{r.patternType}</Badge> },
    { key: 'department', header: 'Department', render: (r) => r.department?.name ?? 'All' },
    { key: 'minStaffPerShift', header: 'Min Staff', align: 'right' },
    { key: 'minRestHours', header: 'Min Rest (h)', align: 'right' },
    { key: 'isActive', header: 'Status', render: (r) => <StatusBadge status={r.isActive ? 'ACTIVE' : 'INACTIVE'} /> },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Time & Attendance"
        title="Shifts & Scheduling Patterns"
        description="Configure standard day, overnight, flexible, and split shifts alongside rest-hour & staffing rules."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/shifts/schedule">
                <CalendarDays className="h-4 w-4" /> Shift schedule
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/shifts/swaps">
                <Repeat className="h-4 w-4" /> Swaps
              </Link>
            </Button>
            {canCreate ? (
              <>
                <Button variant="outline" size="sm" onClick={() => setPatOpen(true)}>
                  <Layers className="h-4 w-4" /> New pattern
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setEditing(null);
                    setCode('');
                    setName('');
                    setStartTime('09:30');
                    setEndTime('18:30');
                    setIsOvernight(false);
                    setGraceMinutesLate('15');
                    setBreakDurationMinutes('60');
                    setOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" /> New shift
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <Tabs defaultValue="shifts">
        <TabsList>
          <TabsTrigger value="shifts">Shift Definitions</TabsTrigger>
          <TabsTrigger value="patterns">Shift Patterns & Rest Rules</TabsTrigger>
        </TabsList>

        <TabsContent value="shifts">
          <Card>
            <DataTable
              columns={columns}
              rows={query.data ?? []}
              loading={query.isLoading}
              error={query.isError ? getErrorMessage(query.error) : null}
              onRetry={() => void query.refetch()}
              emptyTitle="No shifts defined"
            />
          </Card>
        </TabsContent>

        <TabsContent value="patterns">
          <Card>
            <DataTable
              columns={patternCols}
              rows={patternsQuery.data ?? []}
              loading={patternsQuery.isLoading}
              emptyTitle="No shift patterns defined"
            />
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? 'Edit shift' : 'Create shift'}</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            {!editing ? (
              <Field label="Shift code" required>
                <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="GEN" />
              </Field>
            ) : null}
            <Field label="Shift name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="General Shift" />
            </Field>
            <Field label="Start time" required>
              <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </Field>
            <Field label="End time" required>
              <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </Field>
            <Field label="Late grace (min)">
              <Input type="number" value={graceMinutesLate} onChange={(e) => setGraceMinutesLate(e.target.value)} />
            </Field>
            <Field label="Break duration (min)">
              <Input type="number" value={breakDurationMinutes} onChange={(e) => setBreakDurationMinutes(e.target.value)} />
            </Field>
          </FormGrid>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isOvernight} onChange={(e) => setIsOvernight(e.target.checked)} />
            Overnight shift (crosses midnight)
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!name.trim() || (!editing && !code.trim()) || saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {saveMutation.isPending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={patOpen} onOpenChange={setPatOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create Shift Pattern</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="Pattern Code" hint="Optional; auto-generated if empty">
              <Input value={patCode} onChange={(e) => setPatCode(e.target.value)} placeholder="PAT-ENG-FLEX" />
            </Field>
            <Field label="Pattern Name" required>
              <Input value={patName} onChange={(e) => setPatName(e.target.value)} placeholder="Core Flexible Pattern" />
            </Field>
            <Field label="Pattern Type">
              <EntitySelect
                value={patType}
                onValueChange={setPatType}
                options={SHIFT_PATTERN_TYPES.map((t) => ({ value: t, label: t }))}
              />
            </Field>
            <Field label="Department Scope">
              <EntitySelect value={patDeptId} onValueChange={setPatDeptId} options={departments} placeholder="Company-wide" allowEmpty />
            </Field>
            <Field label="Min Staff Per Shift">
              <Input type="number" value={patMinStaff} onChange={(e) => setPatMinStaff(e.target.value)} />
            </Field>
            <Field label="Min Rest Hours">
              <Input type="number" value={patMinRest} onChange={(e) => setPatMinRest(e.target.value)} />
            </Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPatOpen(false)}>Cancel</Button>
            <Button disabled={!patName.trim() || savePatternMutation.isPending} onClick={() => savePatternMutation.mutate()}>
              Save pattern
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.name ?? 'shift'}?`}
        description="Unused shifts can be deleted. Shifts with active employee history are protected."
        destructive
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deleteTarget) await deleteMutation.mutateAsync(deleteTarget.id);
        }}
      />
    </div>
  );
}
