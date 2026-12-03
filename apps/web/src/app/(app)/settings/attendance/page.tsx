'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { hasPermission } from '@/lib/permissions';

const WEEKDAYS = [
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
  { day: 0, label: 'Sun' },
];

export default function AttendancePolicySettingsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canUpdate = Boolean(hasPermission(me, 'settings', 'UPDATE'));

  const [workingDays, setWorkingDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [officeStartTime, setOfficeStartTime] = useState('09:30');
  const [officeEndTime, setOfficeEndTime] = useState('18:30');
  const [graceMinutes, setGraceMinutes] = useState('15');
  const [halfDayMinutes, setHalfDayMinutes] = useState('240');
  const [overtimeThresholdMins, setOvertimeThresholdMins] = useState('540');

  const [minRestHours, setMinRestHours] = useState('11');
  const [maxDailyOt, setMaxDailyOt] = useState('240');
  const [defaultOtMult, setDefaultOtMult] = useState('1.50');
  const [weekendOtMult, setWeekendOtMult] = useState('2.00');
  const [retentionDays, setRetentionDays] = useState('180');
  const [requireDualOt, setRequireDualOt] = useState(true);
  const [requireLocationOffice, setRequireLocationOffice] = useState(true);
  const [allowWfh, setAllowWfh] = useState(true);

  const query = useQuery({
    queryKey: ['settings', 'attendance-policy'],
    queryFn: async () => (await api.get<Record<string, any>>('/settings/attendance-policy')).data,
  });

  const v2PolicyQuery = useQuery({
    queryKey: ['attendance', 'policies'],
    queryFn: async () => (await api.get<Array<Record<string, any>>>('/attendance/policies')).data,
  });

  useEffect(() => {
    const first = v2PolicyQuery.data?.[0];
    if (first) {
      setMinRestHours(String(first.minRestHoursBetweenShifts ?? 11));
      setMaxDailyOt(String(first.maxDailyOvertimeMinutes ?? 240));
      setDefaultOtMult(String(first.defaultOvertimeMultiplier ?? '1.50'));
      setWeekendOtMult(String(first.weekendOvertimeMultiplier ?? '2.00'));
      setRetentionDays(String(first.locationRetentionDays ?? 180));
      setRequireDualOt(Boolean(first.requireDualOvertimeApproval ?? true));
      setRequireLocationOffice(Boolean(first.requireLocationForOfficeCheckIn ?? true));
      setAllowWfh(Boolean(first.allowWfhMode ?? true));
    }
  }, [v2PolicyQuery.data]);

  useEffect(() => {
    if (query.data) {
      setWorkingDays(Array.isArray(query.data.workingDays) ? query.data.workingDays : [1, 2, 3, 4, 5]);
      setOfficeStartTime(query.data.officeStartTime ?? '09:30');
      setOfficeEndTime(query.data.officeEndTime ?? '18:30');
      setGraceMinutes(String(query.data.attendanceGraceMinutes ?? 15));
      setHalfDayMinutes(String(query.data.halfDayMinutes ?? 240));
      setOvertimeThresholdMins(String(query.data.overtimeThresholdMins ?? 540));
    }
  }, [query.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      api.patch('/settings/attendance-policy', {
        workingDays,
        officeStartTime,
        officeEndTime,
        attendanceGraceMinutes: Number(graceMinutes),
        halfDayMinutes: Number(halfDayMinutes),
        overtimeThresholdMins: Number(overtimeThresholdMins),
      }),
    onSuccess: () => {
      toast.success('Attendance policy updated');
      void queryClient.invalidateQueries({ queryKey: ['settings', 'attendance-policy'] });
    },
    onError: (err) => toast.error('Save failed', getErrorMessage(err)),
  });

  const saveV2Mutation = useMutation({
    mutationFn: () =>
      api.post('/attendance/policies', {
        officeStartTime,
        officeEndTime,
        graceMinutesLate: Number(graceMinutes),
        halfDayMinutes: Number(halfDayMinutes),
        overtimeThresholdMinutes: Number(overtimeThresholdMins),
        minRestHoursBetweenShifts: Number(minRestHours),
        maxDailyOvertimeMinutes: Number(maxDailyOt),
        defaultOvertimeMultiplier: Number(defaultOtMult),
        weekendOvertimeMultiplier: Number(weekendOtMult),
        locationRetentionDays: Number(retentionDays),
        requireDualOvertimeApproval: requireDualOt,
        requireLocationForOfficeCheckIn: requireLocationOffice,
        allowWfhMode: allowWfh,
      }),
    onSuccess: () => {
      toast.success('V2.0 Workforce Policy saved');
      void queryClient.invalidateQueries({ queryKey: ['attendance', 'policies'] });
    },
    onError: (err) => toast.error('Workforce policy failed', getErrorMessage(err)),
  });

  if (query.isLoading) return <div className="page-shell"><Skeleton className="h-72 w-full rounded-xl" /></div>;
  if (query.isError) return <div className="page-shell"><ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} /></div>;

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Attendance & Working Days Policy"
        description="Configure standard office hours, working days, late grace periods, and overtime rules."
        actions={
          canUpdate ? (
            <Button size="sm" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              <Save className="h-4 w-4" /> Save policy
            </Button>
          ) : null
        }
      />

      <Card>
        <CardHeader><CardTitle>Policy Configuration</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <Field label="Standard working days">
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((w) => {
                const active = workingDays.includes(w.day);
                return (
                  <button
                    key={w.day}
                    type="button"
                    onClick={() =>
                      setWorkingDays((prev) =>
                        active ? prev.filter((d) => d !== w.day) : [...prev, w.day],
                      )
                    }
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                      active ? 'border-primary bg-primary text-white' : 'border-border bg-surface text-muted-foreground'
                    }`}
                  >
                    {w.label}
                  </button>
                );
              })}
            </div>
          </Field>

          <FormGrid columns={2}>
            <Field label="Office start time"><Input type="time" value={officeStartTime} onChange={(e) => setOfficeStartTime(e.target.value)} /></Field>
            <Field label="Office end time"><Input type="time" value={officeEndTime} onChange={(e) => setOfficeEndTime(e.target.value)} /></Field>
            <Field label="Grace period (minutes)"><Input type="number" value={graceMinutes} onChange={(e) => setGraceMinutes(e.target.value)} /></Field>
            <Field label="Half-day threshold (minutes)"><Input type="number" value={halfDayMinutes} onChange={(e) => setHalfDayMinutes(e.target.value)} /></Field>
            <Field label="Overtime threshold (minutes)"><Input type="number" value={overtimeThresholdMins} onChange={(e) => setOvertimeThresholdMins(e.target.value)} /></Field>
          </FormGrid>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>V2.0 Workforce Rules, Overtime & Location Privacy Policy</CardTitle>
          {canUpdate ? (
            <Button size="sm" variant="outline" disabled={saveV2Mutation.isPending} onClick={() => saveV2Mutation.mutate()}>
              <Save className="h-4 w-4" /> Save V2.0 rules
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          <FormGrid columns={3}>
            <Field label="Min Rest Between Shifts (hrs)"><Input type="number" value={minRestHours} onChange={(e) => setMinRestHours(e.target.value)} /></Field>
            <Field label="Max Daily Overtime (min)"><Input type="number" value={maxDailyOt} onChange={(e) => setMaxDailyOt(e.target.value)} /></Field>
            <Field label="Weekday OT Multiplier"><Input value={defaultOtMult} onChange={(e) => setDefaultOtMult(e.target.value)} /></Field>
            <Field label="Weekend OT Multiplier"><Input value={weekendOtMult} onChange={(e) => setWeekendOtMult(e.target.value)} /></Field>
            <Field label="GPS Coordinate Retention (days)"><Input type="number" value={retentionDays} onChange={(e) => setRetentionDays(e.target.value)} /></Field>
          </FormGrid>
          <div className="flex flex-wrap gap-6 pt-2 text-xs">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={requireDualOt} onChange={(e) => setRequireDualOt(e.target.checked)} />
              Require dual Manager + HR approval for overtime
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={requireLocationOffice} onChange={(e) => setRequireLocationOffice(e.target.checked)} />
              Require geofence verification for In-Office check-ins
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={allowWfh} onChange={(e) => setAllowWfh(e.target.checked)} />
              Enable Work-From-Home attendance mode
            </label>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
