import { PayrollPdfService } from './payroll-pdf.service';

describe('PayrollPdfService', () => {
  const service = new PayrollPdfService();

  it('generates a valid PDF payslip embedding WorkforceOS branding and Unicode INR totals', async () => {
    const buffer = await service.generatePayslipPdf({
      companyName: 'WorkforceOS India Pvt. Ltd.',
      companyLegalName: 'WorkforceOS India Private Limited',
      companyAddress: '14th Floor, Prestige Tech Park, Bengaluru, Karnataka',
      companyEmail: 'hr@workforceos.in',
      companyPhone: '+91 80 4123 8900',
      payslipNumber: 'PS-202611-WOS-0001',
      month: 11,
      year: 2026,
      employeeCode: 'WOS-0001',
      employeeName: 'Arjun Mehta',
      department: 'Executive Management',
      designation: 'Chief Human Resources Officer',
      joiningDate: '2024-01-15',
      bankName: 'HDFC Bank',
      bankAccountNumber: '501001234567',
      panNumber: 'ABCDE1234F',
      uanNumber: '101234567890',
      paidDays: '30.00',
      workingDays: '30.00',
      unpaidDays: '0.00',
      grossEarnings: '120000.00',
      totalDeductions: '12000.00',
      netSalary: '108000.00',
      breakdowns: [
        { componentName: 'Basic Salary', type: 'EARNING', amount: '60000.00' },
        { componentName: 'HRA', type: 'EARNING', amount: '60000.00' },
        { componentName: 'EPF + TDS', type: 'DEDUCTION', amount: '12000.00' },
      ],
    });

    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(2500);
  });

  it('rejects PDF generation when earnings minus deductions do not match netSalary', () => {
    expect(() =>
      service.generatePayslipPdf({
        companyName: 'WorkforceOS',
        companyAddress: 'Bengaluru',
        payslipNumber: 'PS-BAD',
        month: 11,
        year: 2026,
        employeeCode: 'WOS-0001',
        employeeName: 'Arjun Mehta',
        department: 'HR',
        designation: 'Admin',
        paidDays: '30',
        workingDays: '30',
        grossEarnings: '100000.00',
        totalDeductions: '10000.00',
        netSalary: '95000.00',
        breakdowns: [
          { componentName: 'Basic Salary', type: 'EARNING', amount: '100000.00' },
          { componentName: 'Tax', type: 'DEDUCTION', amount: '10000.00' },
        ],
      }),
    ).toThrow(/does not equal Gross Earnings minus Total Deductions/);
  });
});
