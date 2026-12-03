'use client';

import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, Loader2, Save } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useToast } from '@/components/providers/toast-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EntitySelect } from '@/components/ui/entity-select';
import { Field, FormGrid, Input, Label, Textarea } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/states';
import { Switch } from '@/components/ui/checkbox';
import { api, getErrorMessage } from '@/lib/api';
import { todayIso } from '@/lib/format';
import {
  useDepartmentOptions,
  useDesignationOptions,
  useEmployeeOptions,
  useTeamOptions,
} from '@/lib/options';
import type { EmployeeSummary } from '@/lib/types';

const GENDERS = ['MALE', 'FEMALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY'];
const TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN'];
const STATUSES = ['ACTIVE', 'PROBATION', 'NOTICE_PERIOD'];
const ROLES = [
  { value: 'EMPLOYEE', label: 'Employee' },
  { value: 'MANAGER', label: 'Manager' },
  { value: 'FINANCE', label: 'Finance' },
  { value: 'HR_ADMIN', label: 'HR Admin' },
];

interface FormState {
  employeeCode: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  personalEmail: string;
  workEmail: string;
  phone: string;
  currentAddress: string;
  permanentAddress: string;
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;
  joiningDate: string;
  employmentType: string;
  employmentStatus: string;
  departmentId: string;
  designationId: string;
  teamId: string;
  reportingManagerId: string;
  workLocation: string;
  probationPeriodDays: string;
  bankName: string;
  bankAccountHolder: string;
  bankAccountNumber: string;
  ifscCode: string;
  panNumber: string;
  createUserAccount: boolean;
  roleCode: string;
  initialPassword: string;
}

const INITIAL: FormState = {
  employeeCode: '',
  firstName: '',
  lastName: '',
  dateOfBirth: '',
  gender: '',
  personalEmail: '',
  workEmail: '',
  phone: '',
  currentAddress: '',
  permanentAddress: '',
  emergencyContactName: '',
  emergencyContactRelation: '',
  emergencyContactPhone: '',
  joiningDate: todayIso(),
  employmentType: 'FULL_TIME',
  employmentStatus: 'ACTIVE',
  departmentId: '',
  designationId: '',
  teamId: '',
  reportingManagerId: '',
  workLocation: 'Bengaluru',
  probationPeriodDays: '90',
  bankName: '',
  bankAccountHolder: '',
  bankAccountNumber: '',
  ifscCode: '',
  panNumber: '',
  createUserAccount: true,
  roleCode: 'EMPLOYEE',
  initialPassword: '',
};

export default function NewEmployeePage() {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState<FormState>(INITIAL);
  const [formError, setFormError] = useState<string | null>(null);

  const departments = useDepartmentOptions();
  const designations = useDesignationOptions();
  const teams = useTeamOptions();
  const managers = useEmployeeOptions();

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const mutation = useMutation({
    mutationFn: async () => {
      const required: Array<[keyof FormState, string]> = [
        ['firstName', 'First name'],
        ['lastName', 'Last name'],
        ['workEmail', 'Work email'],
        ['phone', 'Phone'],
        ['joiningDate', 'Joining date'],
        ['departmentId', 'Department'],
        ['designationId', 'Designation'],
        ['workLocation', 'Work location'],
      ];
      const missing = required.filter(([key]) => !String(form[key] ?? '').trim());
      if (missing.length) {
        throw new Error(`Please complete: ${missing.map(([, label]) => label).join(', ')}`);
      }
      const payload: Record<string, unknown> = {
        ...(form.employeeCode.trim() ? { employeeCode: form.employeeCode.trim() } : {}),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        workEmail: form.workEmail.trim(),
        phone: form.phone.trim(),
        joiningDate: form.joiningDate,
        employmentType: form.employmentType,
        employmentStatus: form.employmentStatus,
        departmentId: form.departmentId,
        designationId: form.designationId,
        workLocation: form.workLocation.trim(),
        probationPeriodDays: Number(form.probationPeriodDays || 90),
        createUserAccount: form.createUserAccount,
        roleCode: form.roleCode,
      };
      if (form.dateOfBirth) payload.dateOfBirth = form.dateOfBirth;
      if (form.gender) payload.gender = form.gender;
      if (form.personalEmail) payload.personalEmail = form.personalEmail;
      if (form.currentAddress) payload.currentAddress = form.currentAddress;
      if (form.permanentAddress) payload.permanentAddress = form.permanentAddress;
      if (form.emergencyContactName) payload.emergencyContactName = form.emergencyContactName;
      if (form.emergencyContactRelation) payload.emergencyContactRelation = form.emergencyContactRelation;
      if (form.emergencyContactPhone) payload.emergencyContactPhone = form.emergencyContactPhone;
      if (form.teamId) payload.teamId = form.teamId;
      if (form.reportingManagerId) payload.reportingManagerId = form.reportingManagerId;
      if (form.bankName) payload.bankName = form.bankName;
      if (form.bankAccountHolder) payload.bankAccountHolder = form.bankAccountHolder;
      if (form.bankAccountNumber) payload.bankAccountNumber = form.bankAccountNumber;
      if (form.ifscCode) payload.ifscCode = form.ifscCode.toUpperCase();
      if (form.panNumber) payload.panNumber = form.panNumber.toUpperCase();
      if (form.initialPassword) payload.initialPassword = form.initialPassword;
      return api.post<EmployeeSummary>('/employees', payload);
    },
    onSuccess: (employee) => {
      toast.success('Employee created', `${employee.firstName} ${employee.lastName} has been onboarded.`);
      router.push(`/employees/${employee.id}`);
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  });

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="People directory"
        title="Register employee"
        description="Create the employee record, reporting line, statutory identifiers and login account in one step."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/employees">
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Link>
          </Button>
        }
      />

      {formError ? <Alert variant="danger" title="Could not create employee">{formError}</Alert> : null}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          setFormError(null);
          mutation.mutate();
        }}
        className="space-y-5"
      >
        <Card>
          <CardHeader>
            <CardTitle>Identity & contact</CardTitle>
          </CardHeader>
          <CardContent>
            <FormGrid columns={3}>
              <Field label="Employee code" htmlFor="employeeCode" required>
                <Input id="employeeCode" value={form.employeeCode} onChange={(e) => set('employeeCode', e.target.value)} placeholder="WOS-0001" />
              </Field>
              <Field label="First name" htmlFor="firstName" required>
                <Input id="firstName" value={form.firstName} onChange={(e) => set('firstName', e.target.value)} />
              </Field>
              <Field label="Last name" htmlFor="lastName" required>
                <Input id="lastName" value={form.lastName} onChange={(e) => set('lastName', e.target.value)} />
              </Field>
              <Field label="Work email" htmlFor="workEmail" required>
                <Input id="workEmail" type="email" value={form.workEmail} onChange={(e) => set('workEmail', e.target.value)} placeholder="name@company.in" />
              </Field>
              <Field label="Personal email" htmlFor="personalEmail">
                <Input id="personalEmail" type="email" value={form.personalEmail} onChange={(e) => set('personalEmail', e.target.value)} />
              </Field>
              <Field label="Phone" htmlFor="phone" required>
                <Input id="phone" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+91 98765 43210" />
              </Field>
              <Field label="Date of birth" htmlFor="dateOfBirth">
                <Input id="dateOfBirth" type="date" value={form.dateOfBirth} onChange={(e) => set('dateOfBirth', e.target.value)} />
              </Field>
              <Field label="Gender" htmlFor="gender">
                <EntitySelect
                  value={form.gender}
                  onValueChange={(value) => set('gender', value)}
                  options={GENDERS.map((value) => ({ value, label: value.replaceAll('_', ' ') }))}
                  placeholder="Not specified"
                  allowNone
                  noneLabel="Not specified"
                />
              </Field>
              <Field label="PAN" htmlFor="panNumber" hint="Format ABCDE1234F">
                <Input id="panNumber" value={form.panNumber} onChange={(e) => set('panNumber', e.target.value.toUpperCase())} maxLength={10} />
              </Field>
              <Field label="Current address" htmlFor="currentAddress" className="sm:col-span-2">
                <Textarea id="currentAddress" rows={2} value={form.currentAddress} onChange={(e) => set('currentAddress', e.target.value)} />
              </Field>
              <Field label="Permanent address" htmlFor="permanentAddress">
                <Textarea id="permanentAddress" rows={2} value={form.permanentAddress} onChange={(e) => set('permanentAddress', e.target.value)} />
              </Field>
              <Field label="Emergency contact" htmlFor="emergencyContactName">
                <Input id="emergencyContactName" value={form.emergencyContactName} onChange={(e) => set('emergencyContactName', e.target.value)} />
              </Field>
              <Field label="Relationship" htmlFor="emergencyContactRelation">
                <Input id="emergencyContactRelation" value={form.emergencyContactRelation} onChange={(e) => set('emergencyContactRelation', e.target.value)} />
              </Field>
              <Field label="Emergency phone" htmlFor="emergencyContactPhone">
                <Input id="emergencyContactPhone" value={form.emergencyContactPhone} onChange={(e) => set('emergencyContactPhone', e.target.value)} />
              </Field>
            </FormGrid>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Employment</CardTitle>
          </CardHeader>
          <CardContent>
            <FormGrid columns={3}>
              <Field label="Joining date" htmlFor="joiningDate" required>
                <Input id="joiningDate" type="date" value={form.joiningDate} onChange={(e) => set('joiningDate', e.target.value)} />
              </Field>
              <Field label="Employment type" htmlFor="employmentType">
                <EntitySelect
                  value={form.employmentType}
                  onValueChange={(value) => set('employmentType', value)}
                  options={TYPES.map((value) => ({ value, label: value.replaceAll('_', ' ') }))}
                />
              </Field>
              <Field label="Employment status" htmlFor="employmentStatus">
                <EntitySelect
                  value={form.employmentStatus}
                  onValueChange={(value) => set('employmentStatus', value)}
                  options={STATUSES.map((value) => ({ value, label: value.replaceAll('_', ' ') }))}
                />
              </Field>
              <Field label="Department" htmlFor="departmentId" required>
                <EntitySelect value={form.departmentId} onValueChange={(value) => set('departmentId', value)} options={departments} placeholder="Select department" />
              </Field>
              <Field label="Designation" htmlFor="designationId" required>
                <EntitySelect value={form.designationId} onValueChange={(value) => set('designationId', value)} options={designations} placeholder="Select designation" />
              </Field>
              <Field label="Team" htmlFor="teamId">
                <EntitySelect value={form.teamId} onValueChange={(value) => set('teamId', value)} options={teams} placeholder="No team" allowNone noneLabel="No team" />
              </Field>
              <Field label="Reporting manager" htmlFor="reportingManagerId">
                <EntitySelect value={form.reportingManagerId} onValueChange={(value) => set('reportingManagerId', value)} options={managers} placeholder="No manager" allowNone noneLabel="No manager" />
              </Field>
              <Field label="Work location" htmlFor="workLocation" required>
                <Input id="workLocation" value={form.workLocation} onChange={(e) => set('workLocation', e.target.value)} />
              </Field>
              <Field label="Probation period (days)" htmlFor="probationPeriodDays">
                <Input id="probationPeriodDays" type="number" min={0} max={365} value={form.probationPeriodDays} onChange={(e) => set('probationPeriodDays', e.target.value)} />
              </Field>
            </FormGrid>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bank & payroll</CardTitle>
          </CardHeader>
          <CardContent>
            <FormGrid columns={2}>
              <Field label="Bank name" htmlFor="bankName">
                <Input id="bankName" value={form.bankName} onChange={(e) => set('bankName', e.target.value)} />
              </Field>
              <Field label="Account holder" htmlFor="bankAccountHolder">
                <Input id="bankAccountHolder" value={form.bankAccountHolder} onChange={(e) => set('bankAccountHolder', e.target.value)} />
              </Field>
              <Field label="Account number" htmlFor="bankAccountNumber" hint="Masked for users without payroll access">
                <Input id="bankAccountNumber" value={form.bankAccountNumber} onChange={(e) => set('bankAccountNumber', e.target.value)} />
              </Field>
              <Field label="IFSC code" htmlFor="ifscCode">
                <Input id="ifscCode" value={form.ifscCode} onChange={(e) => set('ifscCode', e.target.value.toUpperCase())} maxLength={11} />
              </Field>
            </FormGrid>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Login account</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-3">
              <div>
                <Label htmlFor="createUserAccount">Create a login account</Label>
                <p className="text-xs text-muted-foreground">
                  The employee can sign in immediately with the work email and initial password.
                </p>
              </div>
              <Switch
                id="createUserAccount"
                checked={form.createUserAccount}
                onCheckedChange={(checked) => set('createUserAccount', checked)}
              />
            </div>
            {form.createUserAccount ? (
              <FormGrid columns={2}>
                <Field label="Access role" htmlFor="roleCode">
                  <EntitySelect value={form.roleCode} onValueChange={(value) => set('roleCode', value)} options={ROLES} />
                </Field>
                <Field label="Initial password" htmlFor="initialPassword" hint="Leave blank to use Workforce@123; the user must change it on first login.">
                  <Input id="initialPassword" type="text" value={form.initialPassword} onChange={(e) => set('initialPassword', e.target.value)} placeholder="Workforce@123" />
                </Field>
              </FormGrid>
            ) : null}
          </CardContent>
        </Card>

        <div className="flex flex-wrap justify-end gap-2">
          <Button asChild variant="outline">
            <Link href="/employees">Cancel</Link>
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {mutation.isPending ? 'Creating…' : 'Create employee'}
          </Button>
        </div>
      </form>
    </div>
  );
}
