import { SalaryComponentType } from '@prisma/client';
import { convertAmountToIndianWords, maskBankAccount } from '@workforceos/shared';
import { calculateEmployeePayroll } from './payroll-calculator';

describe('Payroll Decimal Engine (calculateEmployeePayroll)', () => {
  const epfRule = {
    employeeRatePct: '12.00',
    employerRatePct: '12.00',
    wageCeiling: '15000.00',
    capAtCeiling: true,
  };
  const esiRule = {
    employeeRatePct: '0.75',
    employerRatePct: '3.25',
    grossCeiling: '21000.00',
  };
  const ptKaRule = {
    state: 'KA',
    slabs: [
      { minGross: '0', maxGross: '14999.99', monthlyTax: '0.00' },
      { minGross: '15000', maxGross: null, monthlyTax: '200.00' },
    ],
  };
  const tdsNewRule = {
    regime: 'NEW',
    standardDeduction: '75000.00',
    cessPct: '4.00',
    rebateMaxTaxableIncome: '1200000.00',
    slabs: [
      { min: '0', max: '400000', ratePct: '0' },
      { min: '400000', max: '800000', ratePct: '5' },
      { min: '800000', max: '1200000', ratePct: '10' },
      { min: '1200000', max: '1600000', ratePct: '15' },
      { min: '1600000', max: '2000000', ratePct: '20' },
      { min: '2000000', max: '2400000', ratePct: '25' },
      { min: '2400000', max: null, ratePct: '30' },
    ],
  };

  it('computes exact INR decimal earnings, statutory EPF cap, PT, and zero ESI above ₹21,000', () => {
    const out = calculateEmployeePayroll({
      month: 11,
      year: 2026,
      periodDays: 30,
      paidDays: '30.00',
      unpaidLeaveDays: '0.00',
      overtimeHours: '0.00',
      baseComponents: [
        { code: 'BASIC', name: 'Basic Salary', monthlyAmount: '50000.00' },
        { code: 'HRA', name: 'HRA', monthlyAmount: '20000.00' },
        { code: 'CONVEYANCE', name: 'Conveyance', monthlyAmount: '1600.00' },
        { code: 'SPECIAL_ALLOWANCE', name: 'Special Allowance', monthlyAmount: '28400.00' },
      ],
      adjustments: [],
      pfApplicable: true,
      esiApplicable: true,
      epfRule,
      esiRule,
      ptRule: ptKaRule,
      tdsRule: tdsNewRule,
    });

    // Gross = 1,00,000.00
    expect(out.grossEarnings).toBe('100000.00');
    // EPF capped at 15,000 * 12% = 1,800.00
    expect(out.employerPf).toBe('1800.00');
    expect(out.employerEsi).toBe('0.00');
    // Gross 1,00,000 -> Annual 12,00,000 - 75,000 std = 11,25,000 <= 12L rebate cap -> TDS 0
    // Deductions = PF 1800 + PT 200 = 2000.00
    expect(out.totalDeductions).toBe('2000.00');
    expect(out.netSalary).toBe('98000.00');
  });

  it('prorates earnings accurately for LWP days and applies ESI when monthly gross <= ₹21,000', () => {
    const out = calculateEmployeePayroll({
      month: 11,
      year: 2026,
      periodDays: 30,
      paidDays: '25.00',
      unpaidLeaveDays: '5.00',
      overtimeHours: '0.00',
      baseComponents: [
        { code: 'BASIC', name: 'Basic Salary', monthlyAmount: '10000.00' },
        { code: 'HRA', name: 'HRA', monthlyAmount: '4000.00' },
        { code: 'SPECIAL_ALLOWANCE', name: 'Special Allowance', monthlyAmount: '4000.00' },
      ],
      adjustments: [{ type: SalaryComponentType.EARNING, label: 'Spot Bonus', amount: '1000.00' }],
      pfApplicable: true,
      esiApplicable: true,
      epfRule,
      esiRule,
      ptRule: ptKaRule,
      tdsRule: tdsNewRule,
    });

    // Per-component prorated rounding ensures displayed breakdown rows always sum exactly to grossEarnings
    // (8333.33 + 3333.33 + 3333.33) + 1000.00 bonus = 15999.99
    expect(out.grossEarnings).toBe('15999.99');
    const sumEarnings = out.breakdowns
      .filter((b) => b.type === SalaryComponentType.EARNING)
      .reduce((acc, b) => acc + Number(b.amount), 0);
    expect(sumEarnings.toFixed(2)).toBe(out.grossEarnings);
    // Prorated basic = 8333.33 -> EPF 12% = 1000.00
    // ESI 0.75% of 15999.99 = 120.00
    // PT for 15999.99 in KA = 200.00
    expect(out.totalDeductions).toBe('1320.00');
    expect(out.netSalary).toBe('14679.99');
  });

  it('applies Old Regime tax declarations (80C/80D/HRA) to reduce annualized TDS and formats Indian words cleanly', () => {
    const tdsOldRule = {
      regime: 'OLD',
      standardDeduction: '50000.00',
      cessPct: '4.00',
      rebateMaxTaxableIncome: '500000.00',
      slabs: [
        { min: '0', max: '250000', ratePct: '0' },
        { min: '250000', max: '500000', ratePct: '5' },
        { min: '500000', max: '1000000', ratePct: '20' },
        { min: '1000000', max: null, ratePct: '30' },
      ],
    };
    const withoutDecl = calculateEmployeePayroll({
      month: 11,
      year: 2026,
      periodDays: 30,
      paidDays: '30.00',
      unpaidLeaveDays: '0.00',
      overtimeHours: '0.00',
      baseComponents: [{ code: 'BASIC', name: 'Basic', monthlyAmount: '100000.00' }],
      adjustments: [],
      pfApplicable: false,
      esiApplicable: false,
      tdsRule: tdsOldRule,
    });
    const withDecl = calculateEmployeePayroll({
      month: 11,
      year: 2026,
      periodDays: 30,
      paidDays: '30.00',
      unpaidLeaveDays: '0.00',
      overtimeHours: '0.00',
      baseComponents: [{ code: 'BASIC', name: 'Basic', monthlyAmount: '100000.00' }],
      adjustments: [],
      pfApplicable: false,
      esiApplicable: false,
      tdsRule: tdsOldRule,
      taxExemptionsAnnual: '250000.00',
    });

    expect(Number(withDecl.totalDeductions)).toBeLessThan(Number(withoutDecl.totalDeductions));
    expect(convertAmountToIndianWords('115200.50')).toBe(
      'Indian One Lakh Fifteen Thousand Two Hundred Rupees and Fifty Paise Only',
    );
    expect(maskBankAccount('501001234567')).toBe('XXXXXXXX4567');
  });
});
