'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Briefcase,
  CalendarClock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ShieldOff,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Avatar } from '@/components/ui/avatar';
import { Alert, DetailRow } from '@/components/ui/alert';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, getErrorMessage } from '@/lib/api';
import { formatDate, formatTime, formatTimeFromMinutes, todayIso } from '@/lib/format';
import { useDepartmentOptions, useDesignationOptions } from '@/lib/options';
import { hasPermission, roleAccessLevel } from '@/lib/permissions';
import type { EmployeeSummary, LeaveBalance, LeaveRequest } from '@/lib/types';
import { fullName } from '@/lib/utils';

interface EmployeeDetail extends EmployeeSummary {
  dateOfBirth?: string | null;
  gender?: string | null;
  currentAddress?: string | null;
  permanentAddress?: string | null;
  emergencyContactName?: string | null;
  emergencyContactRelation?: string | null;
  emergencyContactPhone?: string | null;
  bankName?: string | null;
  bankAccountHolder?: string | null;
  bankAccountNumber?: string | null;
  ifscCode?: string | null;
  panNumber?: string | null;
  confirmationDate?: string | null;
  probationEndDate?: string | null;
  team?: { id: string; name: string; code?: string } | null;
  user?: {
    id: string;
    email: string;
    status: string;
    lastLoginAt?: string | null;
    userRole?: { role?: { code: string; name: string } | null } | null;
  } | null;
  directReports?: Array<{ id: string; employeeCode: string; firstName: string; lastName: string; designation?: { title: string } }>;
  employmentHistory?: Array<{ id: string; changeType?: string; effectiveDate: string; remarks?: string | null }>;
  salaryAssignments?: Array<{ id: string; annualCtc: string; effectiveFrom: string; salaryStructure?: { name: string } }>;
}

interface AttendanceTab {
  records: Array<{
    id: string;
    attendanceDate: string;
    status: string;
    checkInAt?: string | null;
    checkOutAt?: string | null;
    workedMinutes: number;
    overtimeMinutes: number;
    lateMinutes?: number;
    shift?: { name: string; code: string } | null;
  }>;
}

interface LeaveTab {
  balances: LeaveBalance[];
  requests: LeaveRequest[];
}

interface PayrollTab {
  salaryAssignments: Array<{
    id: string;
    annualCtc: string;
    effectiveFrom: string;
    taxRegime?: string;
    salaryStructure?: { name: string; code: string };
  }>;
  payslips: Array<{
    id: string;
    grossEarnings: string;
    totalDeductions: string;
    netSalary?: string;
    netPay?: string;
    payrollRun?: { month: number; year: number; status: string };
  }>;
}

const EMPLOYMENT_STATUSES = ['ACTIVE', 'PROBATION', 'NOTICE_PERIOD', 'INACTIVE', 'RESIGNED', 'TERMINATED'];

export default function EmployeeDetailPage() {
  const params = useParams();
  const id = String(params.id ?? '');
  const queryClient = useQueryClient();
  const toast = useToast();
  const { me } = useAuth();
  const [tab, setTab] = useState('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [exitDate, setExitDate] = useState(todayIso());
  const [exitReason, setExitReason] = useState('');
  const [editForm, setEditForm] = useState<Record<string, string>>({});

  const departments = useDepartmentOptions();
  const designations = useDesignationOptions();
  const canUpdate = Boolean(hasPermission(me, 'employees', 'UPDATE'));

  const query = useQuery({
    queryKey: ['employee', id],
    queryFn: async () => (await api.get<EmployeeDetail>(`/employees/${id}`)).data,
    enabled: Boolean(id),
  });

  const tabQuery = useQuery({
    queryKey: ['employee-tab', id, tab],
    queryFn: async () => (await api.get<Record<string, unknown>>(`/employees/${id}/tabs/${tab}`)).data,
    enabled: Boolean(id) && tab !== 'overview',
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(editForm)) {
        if (value !== undefined && value !== '') payload[key] = value;
      }
      return api.patch<EmployeeDetail>(`/employees/${id}`, payload);
    },
    onSuccess: () => {
      toast.success('Employee updated', 'Changes were saved and audited.');
      setEditOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['employee', id] });
    },
    onError: (error) => toast.error('Update failed', getErrorMessage(error)),
  });

  const deactivateMutation = useMutation({
    mutationFn: async () =>
      api.post(`/employees/${id}/deactivate`, {
        exitDate,
        reason: exitReason.trim(),
      }),
    onSuccess: () => {
      toast.success('Employee deactivated', 'Access has been revoked and records preserved.');
      setDeactivateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['employee', id] });
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (error) => toast.error('Deactivation failed', getErrorMessage(error)),
  });

  function openEdit(employee: EmployeeDetail) {
    setEditForm({
      firstName: employee.firstName ?? '',
      lastName: employee.lastName ?? '',
      phone: (employee.phone as string) ?? '',
      personalEmail: (employee.personalEmail as string) ?? '',
      dateOfBirth: employee.dateOfBirth ? String(employee.dateOfBirth).slice(0, 10) : '',
      gender: employee.gender ?? '',
      employmentStatus: employee.employmentStatus ?? '',
      departmentId: employee.department?.id ?? '',
      designationId: employee.designation?.id ?? '',
      workLocation: (employee.workLocation as string) ?? '',
      bankName: employee.bankName ?? '',
      bankAccountHolder: employee.bankAccountHolder ?? '',
      bankAccountNumber: employee.bankAccountNumber ?? '',
      ifscCode: employee.ifscCode ?? '',
      panNumber: employee.panNumber ?? '',
      currentAddress: employee.currentAddress ?? '',
      permanentAddress: employee.permanentAddress ?? '',
      emergencyContactName: employee.emergencyContactName ?? '',
      emergencyContactRelation: employee.emergencyContactRelation ?? '',
      emergencyContactPhone: employee.emergencyContactPhone ?? '',
    });
    setEditOpen(true);
  }

  if (query.isLoading) {
    return (
      <div className="page-shell space-y-5">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-9 w-80" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="page-shell">
        <ErrorState
          title="Employee unavailable"
          message={getErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }

  const employee = query.data;
  const attendance = (tabQuery.data as unknown as AttendanceTab | undefined) ?? undefined;
  const leave = (tabQuery.data as unknown as LeaveTab | undefined) ?? undefined;
  const payroll = (tabQuery.data as unknown as PayrollTab | undefined) ?? undefined;

  const attendanceColumns: Column<AttendanceTab['records'][number]>[] = [
    { key: 'attendanceDate', header: 'Date', render: (row) => formatDate(row.attendanceDate) },
    { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status} /> },
    { key: 'checkInAt', header: 'Check in', render: (row) => formatTime(row.checkInAt) },
    { key: 'checkOutAt', header: 'Check out', render: (row) => formatTime(row.checkOutAt) },
    { key: 'worked', header: 'Worked', align: 'right', render: (row) => formatTimeFromMinutes(row.workedMinutes) },
    { key: 'overtime', header: 'Overtime', align: 'right', render: (row) => formatTimeFromMinutes(row.overtimeMinutes) },
    { key: 'shift', header: 'Shift', render: (row) => row.shift?.name ?? '—' },
  ];

  const leaveColumns: Column<LeaveRequest>[] = [
    { key: 'leaveType', header: 'Type', render: (row) => row.leaveType?.name ?? '—' },
    { key: 'dates', header: 'Dates', render: (row) => `${formatDate(row.startDate)} → ${formatDate(row.endDate)}` },
    { key: 'totalDays', header: 'Days', align: 'right', render: (row) => Number(row.totalDays).toFixed(1) },
    { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status} /> },
    { key: 'reason', header: 'Reason', render: (row) => <span className="line-clamp-1 max-w-[240px]">{row.reason}</span> },
  ];

  return (
    <div className="page-shell space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link href="/employees">
            <ArrowLeft className="h-3.5 w-3.5" /> Employees
          </Link>
        </Button>
        <div className="flex gap-2">
          {canUpdate ? (
            <Button variant="outline" size="sm" onClick={() => openEdit(employee)}>
              <Pencil className="h-3.5 w-3.5" /> Edit
            </Button>
          ) : null}
          {canUpdate && !['INACTIVE', 'RESIGNED', 'TERMINATED'].includes(employee.employmentStatus) ? (
            <Button variant="outline" size="sm" className="text-danger" onClick={() => setDeactivateOpen(true)}>
              <ShieldOff className="h-3.5 w-3.5" /> Deactivate
            </Button>
          ) : null}
        </div>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar firstName={employee.firstName} lastName={employee.lastName} size="lg" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight">{fullName(employee)}</h1>
                <StatusBadge status={employee.employmentStatus} />
                {employee.user?.userRole?.role ? (
                  <Badge variant="default">{employee.user.userRole.role.name}</Badge>
                ) : null}
              </div>
              <p className="text-sm text-muted-foreground">
                {employee.employeeCode} · {employee.designation?.title ?? 'No designation'} ·{' '}
                {employee.department?.name ?? 'No department'}
              </p>
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3 w-3" /> {(employee.workEmail as string) ?? '—'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3 w-3" /> {(employee.phone as string) ?? '—'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> {(employee.workLocation as string) ?? '—'}
                </span>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs sm:text-right">
            <div>
              <p className="text-muted-foreground">Joined</p>
              <p className="font-medium">{formatDate(employee.joiningDate)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Employment type</p>
              <p className="font-medium">{String(employee.employmentType ?? '—').replaceAll('_', ' ')}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="attendance">Attendance</TabsTrigger>
          <TabsTrigger value="leave">Leave</TabsTrigger>
          <TabsTrigger value="payroll">Payroll</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><UserRound className="h-4 w-4 text-primary" /> Personal</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="divide-y divide-border">
                  <DetailRow label="Date of birth" value={formatDate(employee.dateOfBirth)} />
                  <DetailRow label="Gender" value={employee.gender ? String(employee.gender).replaceAll('_', ' ') : '—'} />
                  <DetailRow label="Personal email" value={(employee.personalEmail as string) ?? '—'} />
                  <DetailRow label="PAN" value={employee.panNumber ?? '—'} />
                  <DetailRow label="Current address" value={employee.currentAddress ?? '—'} />
                  <DetailRow label="Permanent address" value={employee.permanentAddress ?? '—'} />
                  <DetailRow
                    label="Emergency contact"
                    value={
                      employee.emergencyContactName
                        ? `${employee.emergencyContactName}${employee.emergencyContactRelation ? ` (${employee.emergencyContactRelation})` : ''} · ${employee.emergencyContactPhone ?? ''}`
                        : '—'
                    }
                  />
                </dl>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Briefcase className="h-4 w-4 text-primary" /> Employment</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="divide-y divide-border">
                  <DetailRow label="Department" value={employee.department?.name ?? '—'} />
                  <DetailRow label="Designation" value={employee.designation?.title ?? '—'} />
                  <DetailRow label="Team" value={employee.team?.name ?? '—'} />
                  <DetailRow
                    label="Reporting manager"
                    value={
                      employee.reportingManager
                        ? `${employee.reportingManager.firstName} ${employee.reportingManager.lastName}`
                        : '—'
                    }
                  />
                  <DetailRow label="Work location" value={(employee.workLocation as string) ?? '—'} />
                  <DetailRow label="Confirmation date" value={formatDate(employee.confirmationDate)} />
                  {employee.user?.userRole?.role ? (
                    <>
                      <DetailRow label="System role" value={employee.user.userRole.role.name} />
                      <DetailRow
                        label="Access level"
                        value={roleAccessLevel(employee.user.userRole.role.code)}
                      />
                    </>
                  ) : null}
                </dl>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><CalendarClock className="h-4 w-4 text-primary" /> Bank & compliance</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="divide-y divide-border">
                  <DetailRow label="Bank" value={employee.bankName ?? '—'} />
                  <DetailRow label="Account holder" value={employee.bankAccountHolder ?? '—'} />
                  <DetailRow label="Account number" value={employee.bankAccountNumber ?? '—'} />
                  <DetailRow label="IFSC" value={employee.ifscCode ?? '—'} />
                  <DetailRow label="PAN" value={employee.panNumber ?? '—'} />
                </dl>
                <p className="mt-3 text-2xs text-muted-foreground">
                  Sensitive fields are masked unless you hold payroll or HR scope for this employee.
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Direct reports</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {(employee.directReports ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">No direct reports.</p>
                ) : (
                  employee.directReports?.map((report) => (
                    <div key={report.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                      <div>
                        <p className="text-sm font-medium">{report.firstName} {report.lastName}</p>
                        <p className="text-xs text-muted-foreground">{report.designation?.title ?? '—'}</p>
                      </div>
                      <Button asChild variant="ghost" size="sm">
                        <Link href={`/employees/${report.id}`}>View</Link>
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Employment history</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {(employee.employmentHistory ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">No recorded changes.</p>
                ) : (
                  employee.employmentHistory?.slice(0, 8).map((entry) => (
                    <div key={entry.id} className="border-l-2 border-border pl-3">
                      <p className="text-sm font-medium">{String(entry.changeType ?? 'Change').replaceAll('_', ' ')}</p>
                      <p className="text-xs text-muted-foreground">{formatDate(entry.effectiveDate)} · {entry.remarks ?? ''}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="attendance">
          <Card>
            <CardHeader><CardTitle>Recent attendance</CardTitle></CardHeader>
            <DataTable
              columns={attendanceColumns}
              rows={attendance?.records ?? []}
              loading={tabQuery.isLoading}
              error={tabQuery.isError ? getErrorMessage(tabQuery.error) : null}
              onRetry={() => void tabQuery.refetch()}
              emptyTitle="No attendance records"
            />
          </Card>
        </TabsContent>

        <TabsContent value="leave">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(leave?.balances ?? []).map((balance) => (
                <Card key={balance.id}>
                  <CardContent className="p-4">
                    <p className="text-xs font-medium text-muted-foreground">{balance.leaveType?.name ?? 'Leave'}</p>
                    <p className="mt-1 text-xl font-semibold">{Number(balance.availableDays).toFixed(1)}</p>
                    <p className="text-2xs text-muted-foreground">
                      Allocated {Number(balance.allocatedDays).toFixed(1)} · Used {Number(balance.usedDays).toFixed(1)}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
            <Card>
              <CardHeader><CardTitle>Leave requests</CardTitle></CardHeader>
              <DataTable
                columns={leaveColumns}
                rows={leave?.requests ?? []}
                loading={tabQuery.isLoading}
                error={tabQuery.isError ? getErrorMessage(tabQuery.error) : null}
                emptyTitle="No leave requests"
              />
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="payroll">
          <div className="space-y-4">
            {tabQuery.isError ? (
              <Alert variant="warning" title="Payroll data restricted">
                {getErrorMessage(tabQuery.error)}
              </Alert>
            ) : null}
            <Card>
              <CardHeader><CardTitle>Salary assignments</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {tabQuery.isLoading ? <Skeleton className="h-16 w-full" /> : null}
                {(payroll?.salaryAssignments ?? []).length === 0 && !tabQuery.isLoading ? (
                  <p className="text-sm text-muted-foreground">No salary assigned.</p>
                ) : (
                  payroll?.salaryAssignments?.map((assignment) => (
                    <div key={assignment.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                      <div>
                        <p className="text-sm font-medium">{assignment.salaryStructure?.name ?? 'Structure'}</p>
                        <p className="text-xs text-muted-foreground">Effective {formatDate(assignment.effectiveFrom)} · {assignment.taxRegime ?? 'NEW'} regime</p>
                      </div>
                      <Badge variant="secondary">₹{Number(assignment.annualCtc).toLocaleString('en-IN')} CTC</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Payslips</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {(payroll?.payslips ?? []).length === 0 && !tabQuery.isLoading ? (
                  <p className="text-sm text-muted-foreground">No payslips generated.</p>
                ) : (
                  payroll?.payslips?.map((payslip) => (
                    <div key={payslip.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                      <p className="text-sm">
                        {payslip.payrollRun ? `${payslip.payrollRun.month}/${payslip.payrollRun.year}` : 'Payroll'}
                      </p>
                      <div className="text-right">
                        <p className="text-sm font-medium">₹{Number(payslip.netSalary ?? payslip.netPay ?? 0).toLocaleString('en-IN')}</p>
                        <p className="text-2xs text-muted-foreground">Net pay</p>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>Edit employee</DialogTitle></DialogHeader>
          <FormGrid columns={2}>
            <Field label="First name"><Input value={editForm.firstName ?? ''} onChange={(e) => setEditForm((f) => ({ ...f, firstName: e.target.value }))} /></Field>
            <Field label="Last name"><Input value={editForm.lastName ?? ''} onChange={(e) => setEditForm((f) => ({ ...f, lastName: e.target.value }))} /></Field>
            <Field label="Phone"><Input value={editForm.phone ?? ''} onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))} /></Field>
            <Field label="Personal email"><Input type="email" value={editForm.personalEmail ?? ''} onChange={(e) => setEditForm((f) => ({ ...f, personalEmail: e.target.value }))} /></Field>
            <Field label="Date of birth"><Input type="date" value={editForm.dateOfBirth ?? ''} onChange={(e) => setEditForm((f) => ({ ...f, dateOfBirth: e.target.value }))} /></Field>
            <Field label="Employment status">
              <EntitySelect value={editForm.employmentStatus ?? ''} onValueChange={(value) => setEditForm((f) => ({ ...f, employmentStatus: value }))} options={EMPLOYMENT_STATUSES.map((value) => ({ value, label: value.replaceAll('_', ' ') }))} />
            </Field>
            <Field label="Department">
              <EntitySelect value={editForm.departmentId ?? ''} onValueChange={(value) => setEditForm((f) => ({ ...f, departmentId: value }))} options={departments} placeholder="Select department" />
            </Field>
            <Field label="Designation">
              <EntitySelect value={editForm.designationId ?? ''} onValueChange={(value) => setEditForm((f) => ({ ...f, designationId: value }))} options={designations} placeholder="Select designation" />
            </Field>
            <Field label="Work location"><Input value={editForm.workLocation ?? ''} onChange={(e) => setEditForm((f) => ({ ...f, workLocation: e.target.value }))} /></Field>
            <Field label="Bank name"><Input value={editForm.bankName ?? ''} onChange={(e) => setEditForm((f) => ({ ...f, bankName: e.target.value }))} /></Field>
            <Field label="Account holder"><Input value={editForm.bankAccountHolder ?? ''} onChange={(e) => setEditForm((f) => ({ ...f, bankAccountHolder: e.target.value }))} /></Field>
            <Field label="Account number"><Input value={editForm.bankAccountNumber ?? ''} onChange={(e) => setEditForm((f) => ({ ...f, bankAccountNumber: e.target.value }))} /></Field>
            <Field label="IFSC"><Input value={editForm.ifscCode ?? ''} onChange={(e) => setEditForm((f) => ({ ...f, ifscCode: e.target.value.toUpperCase() }))} /></Field>
            <Field label="PAN"><Input value={editForm.panNumber ?? ''} onChange={(e) => setEditForm((f) => ({ ...f, panNumber: e.target.value.toUpperCase() }))} /></Field>
            <Field label="Emergency contact"><Input value={editForm.emergencyContactName ?? ''} onChange={(e) => setEditForm((f) => ({ ...f, emergencyContactName: e.target.value }))} /></Field>
            <Field label="Emergency phone"><Input value={editForm.emergencyContactPhone ?? ''} onChange={(e) => setEditForm((f) => ({ ...f, emergencyContactPhone: e.target.value }))} /></Field>
          </FormGrid>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button onClick={() => updateMutation.mutate()} disabled={updateMutation.isPending}>
              {updateMutation.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deactivateOpen} onOpenChange={setDeactivateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Deactivate employee</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Alert variant="warning" title="Access will be revoked">
              The employee record and statutory history are preserved. Login access is disabled immediately.
            </Alert>
            <Field label="Exit date" htmlFor="exitDate" required>
              <Input id="exitDate" type="date" value={exitDate} onChange={(e) => setExitDate(e.target.value)} />
            </Field>
            <Field label="Reason" htmlFor="exitReason" required>
              <Input id="exitReason" value={exitReason} onChange={(e) => setExitReason(e.target.value)} placeholder="Resignation, termination, contract end…" />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeactivateOpen(false)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={!exitReason.trim() || deactivateMutation.isPending}
              onClick={() => deactivateMutation.mutate()}
            >
              {deactivateMutation.isPending ? 'Deactivating…' : 'Deactivate'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
