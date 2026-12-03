'use client';

import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useToast } from '@/components/providers/toast-provider';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/states';
import { api, getErrorMessage } from '@/lib/api';
import { downloadBlob, formatCurrency, monthName } from '@/lib/format';

interface PayslipRow {
  id: string;
  payslipNumber: string;
  month: number;
  year: number;
  grossEarnings: string;
  totalDeductions: string;
  netSalary: string;
  employee?: { employeeCode: string; firstName: string; lastName: string };
  payrollRun?: { status: string };
}

export default function PayslipsPage() {
  const toast = useToast();

  const query = useQuery({
    queryKey: ['payroll', 'payslips'],
    queryFn: async () => (await api.get<PayslipRow[]>('/payroll/payslips')).data,
  });

  async function downloadPdf(row: PayslipRow) {
    try {
      const blob = await api.blob(`/payroll/payslips/${row.id}/pdf`);
      downloadBlob(blob, `${row.payslipNumber}.pdf`);
    } catch (err) {
      toast.error('Download failed', getErrorMessage(err));
    }
  }

  const columns: Column<PayslipRow>[] = [
    { key: 'payslipNumber', header: 'Payslip No.', render: (r) => <span className="font-medium">{r.payslipNumber}</span> },
    {
      key: 'employee',
      header: 'Employee',
      hideOnMobile: true,
      render: (r) => (r.employee ? `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})` : '—'),
    },
    { key: 'period', header: 'Period', render: (r) => `${monthName(r.month)} ${r.year}` },
    { key: 'grossEarnings', header: 'Gross', align: 'right', hideOnMobile: true, render: (r) => formatCurrency(r.grossEarnings) },
    { key: 'totalDeductions', header: 'Deductions', align: 'right', hideOnMobile: true, render: (r) => formatCurrency(r.totalDeductions) },
    { key: 'netSalary', header: 'Net salary', align: 'right', render: (r) => <span className="font-semibold">{formatCurrency(r.netSalary)}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.payrollRun?.status ?? 'FINALIZED'} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <Button size="sm" variant="outline" onClick={() => void downloadPdf(r)}>
          <Download className="h-3.5 w-3.5" /> Download PDF
        </Button>
      ),
    },
  ];

  return (
    <div className="page-shell space-y-5">
      <PageHeader
        eyebrow="Payroll & Compensation"
        title="Payslips"
        description="Immutable monthly salary statements with role-restricted PDF download."
      />
      <Card>
        <DataTable
          columns={columns}
          rows={query.data ?? []}
          loading={query.isLoading}
          error={query.isError ? getErrorMessage(query.error) : null}
          onRetry={() => void query.refetch()}
          emptyTitle="No finalized payslips available yet"
        />
      </Card>
    </div>
  );
}
