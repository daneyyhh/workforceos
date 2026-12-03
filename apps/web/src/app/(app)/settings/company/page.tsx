'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/checkbox';
import { Field, FormGrid, Input } from '@/components/ui/input';
import { EntitySelect } from '@/components/ui/entity-select';
import { ErrorState, PageHeader } from '@/components/ui/states';
import { Skeleton } from '@/components/ui/skeleton';
import { api, getErrorMessage } from '@/lib/api';
import { hasPermission } from '@/lib/permissions';

export default function CompanySettingsPage() {
  const { me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canUpdate = Boolean(hasPermission(me, 'settings', 'UPDATE'));

  const [form, setForm] = useState<Record<string, string>>({});
  const [payrollDivisorPolicy, setPayrollDivisorPolicy] = useState('CALENDAR_DAYS');
  const [paidLeavePaidInPayroll, setPaidLeavePaidInPayroll] = useState(true);
  const [financeCanFinalizePayroll, setFinanceCanFinalizePayroll] = useState(false);

  const query = useQuery({
    queryKey: ['settings', 'company'],
    queryFn: async () => (await api.get<Record<string, unknown>>('/settings/company')).data,
  });

  useEffect(() => {
    if (query.data) {
      const s = (k: string, fallback = '') => (typeof query.data![k] === 'string' ? (query.data![k] as string) : fallback);
      setForm({
        companyName: s('companyName'),
        legalName: s('legalName'),
        registrationNumber: s('registrationNumber'),
        panNumber: s('panNumber'),
        tanNumber: s('tanNumber'),
        gstNumber: s('gstNumber'),
        pfEstablishmentCode: s('pfEstablishmentCode'),
        esiCode: s('esiCode'),
        email: s('email'),
        phone: s('phone'),
        addressLine1: s('addressLine1'),
        city: s('city'),
        state: s('state'),
        postalCode: s('postalCode'),
        timezone: s('timezone', 'Asia/Kolkata'),
        currency: s('currency', 'INR'),
      });
      setPayrollDivisorPolicy(s('payrollDivisorPolicy', 'CALENDAR_DAYS'));
      setPaidLeavePaidInPayroll(query.data.paidLeavePaidInPayroll !== false);
      setFinanceCanFinalizePayroll(Boolean(query.data.financeCanFinalizePayroll));
    }
  }, [query.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      api.patch('/settings/company', {
        ...form,
        payrollDivisorPolicy,
        paidLeavePaidInPayroll,
        financeCanFinalizePayroll,
      }),
    onSuccess: () => {
      toast.success('Company settings saved');
      void queryClient.invalidateQueries({ queryKey: ['settings', 'company'] });
    },
    onError: (err) => toast.error('Save failed', getErrorMessage(err)),
  });

  if (query.isLoading) return <div className="page-shell"><Skeleton className="h-96 w-full rounded-xl" /></div>;
  if (query.isError) return <div className="page-shell"><ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} /></div>;

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Company Profile"
        description="Organization identity, Indian statutory registrations, currency (INR), and timezone (Asia/Kolkata)."
        actions={
          canUpdate ? (
            <Button size="sm" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              <Save className="h-4 w-4" /> Save changes
            </Button>
          ) : null
        }
      />

      <Card>
        <CardHeader><CardTitle>Corporate & Statutory Details</CardTitle></CardHeader>
        <CardContent>
          <FormGrid columns={2}>
            <Field label="Company display name"><Input value={form.companyName ?? ''} onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))} /></Field>
            <Field label="Legal entity name"><Input value={form.legalName ?? ''} onChange={(e) => setForm((f) => ({ ...f, legalName: e.target.value }))} /></Field>
            <Field label="CIN / Registration number"><Input value={form.registrationNumber ?? ''} onChange={(e) => setForm((f) => ({ ...f, registrationNumber: e.target.value }))} /></Field>
            <Field label="Corporate email"><Input value={form.email ?? ''} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} /></Field>
            <Field label="PAN"><Input value={form.panNumber ?? ''} onChange={(e) => setForm((f) => ({ ...f, panNumber: e.target.value }))} /></Field>
            <Field label="TAN"><Input value={form.tanNumber ?? ''} onChange={(e) => setForm((f) => ({ ...f, tanNumber: e.target.value }))} /></Field>
            <Field label="GSTIN"><Input value={form.gstNumber ?? ''} onChange={(e) => setForm((f) => ({ ...f, gstNumber: e.target.value }))} /></Field>
            <Field label="EPF establishment code"><Input value={form.pfEstablishmentCode ?? ''} onChange={(e) => setForm((f) => ({ ...f, pfEstablishmentCode: e.target.value }))} /></Field>
            <Field label="ESI code"><Input value={form.esiCode ?? ''} onChange={(e) => setForm((f) => ({ ...f, esiCode: e.target.value }))} /></Field>
            <Field label="Phone"><Input value={form.phone ?? ''} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} /></Field>
            <Field label="Address"><Input value={form.addressLine1 ?? ''} onChange={(e) => setForm((f) => ({ ...f, addressLine1: e.target.value }))} /></Field>
            <Field label="City"><Input value={form.city ?? ''} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} /></Field>
            <Field label="State"><Input value={form.state ?? ''} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))} /></Field>
            <Field label="Postal code"><Input value={form.postalCode ?? ''} onChange={(e) => setForm((f) => ({ ...f, postalCode: e.target.value }))} /></Field>
            <Field label="Timezone"><Input value={form.timezone ?? 'Asia/Kolkata'} onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))} /></Field>
            <Field label="Currency"><Input value={form.currency ?? 'INR'} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))} /></Field>
            <Field label="Payroll proration basis">
              <EntitySelect
                value={payrollDivisorPolicy}
                onValueChange={setPayrollDivisorPolicy}
                disabled={!canUpdate}
                options={[
                  { value: 'CALENDAR_DAYS', label: 'Calendar days in month (28/30/31)' },
                  { value: 'FIXED_30', label: 'Fixed 30-day month divisor' },
                  { value: 'WORKING_DAYS', label: 'Configured working days (Mon–Fri / weekly offs)' },
                ]}
              />
            </Field>
          </FormGrid>
          <div className="mt-5 flex items-center justify-between rounded-lg border border-border bg-muted/30 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-foreground">Treat approved paid leave as paid days in payroll</p>
              <p className="text-xs text-muted-foreground">
                Approved paid leave types (CL, SL, EL, AL) do not trigger salary deductions; only approved LWP / unexcused absences prorate pay.
              </p>
            </div>
            <Switch
              checked={paidLeavePaidInPayroll}
              disabled={!canUpdate}
              onCheckedChange={setPaidLeavePaidInPayroll}
            />
          </div>
          <div className="mt-5 flex items-center justify-between rounded-lg border border-border bg-muted/30 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-foreground">Allow Finance to finalize payroll runs</p>
              <p className="text-xs text-muted-foreground">
                By default only HR Admin can finalize and lock payroll runs. Enable to delegate payroll finalization to Finance.
              </p>
            </div>
            <Switch
              checked={financeCanFinalizePayroll}
              disabled={!canUpdate}
              onCheckedChange={setFinanceCanFinalizePayroll}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
