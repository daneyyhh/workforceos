import Decimal from 'decimal.js';
import { SalaryComponentType } from '@prisma/client';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export interface EpfRuleConfig {
  employeeRatePct: string;
  employerRatePct: string;
  wageCeiling: string;
  capAtCeiling: boolean;
}

export interface EsiRuleConfig {
  employeeRatePct: string;
  employerRatePct: string;
  grossCeiling: string;
}

export interface PtSlab {
  minGross: string;
  maxGross: string | null;
  monthlyTax: string;
  februaryTax?: string;
}

export interface PtRuleConfig {
  state: string;
  slabs: PtSlab[];
}

export interface TdsSlab {
  min: string;
  max: string | null;
  ratePct: string;
}

export interface TdsRuleConfig {
  regime: string;
  standardDeduction: string;
  cessPct: string;
  rebateMaxTaxableIncome?: string;
  slabs: TdsSlab[];
}

export interface PayrollCalculationInput {
  month: number;
  year: number;
  periodDays: number;
  paidDays: string;
  unpaidLeaveDays: string;
  overtimeHours: string;
  baseComponents: Array<{
    code: string;
    name: string;
    monthlyAmount: string;
    isProRata?: boolean;
  }>;
  adjustments: Array<{
    type: SalaryComponentType;
    label: string;
    amount: string;
  }>;
  pfApplicable: boolean;
  esiApplicable: boolean;
  epfRule?: EpfRuleConfig | null;
  esiRule?: EsiRuleConfig | null;
  ptRule?: PtRuleConfig | null;
  tdsRule?: TdsRuleConfig | null;
  taxExemptionsAnnual?: string;
  overtimeMultiplier?: string;
}

export interface BreakdownLine {
  componentCode: string;
  componentName: string;
  type: SalaryComponentType;
  amount: string;
  formulaNote: string;
}

export interface PayrollCalculationOutput {
  grossEarnings: string;
  totalDeductions: string;
  netSalary: string;
  employerPf: string;
  employerEsi: string;
  lwpDeduction: string;
  overtimePay: string;
  breakdowns: BreakdownLine[];
}

function money(val: Decimal.Value): Decimal {
  return new Decimal(val).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function calculateEmployeePayroll(input: PayrollCalculationInput): PayrollCalculationOutput {
  const periodDays = new Decimal(input.periodDays);
  const paidDays = new Decimal(input.paidDays);
  const unpaidDays = new Decimal(input.unpaidLeaveDays);
  const prorationRatio = periodDays.greaterThan(0)
    ? Decimal.min(new Decimal(1), Decimal.max(new Decimal(0), paidDays.div(periodDays)))
    : new Decimal(1);

  const breakdowns: BreakdownLine[] = [];
  let earnedBasic = new Decimal(0);
  let fullMonthlyGross = new Decimal(0);
  let proratedEarningsTotal = new Decimal(0);

  for (const comp of input.baseComponents) {
    const fullAmt = money(comp.monthlyAmount);
    fullMonthlyGross = fullMonthlyGross.plus(fullAmt);

    const effectiveAmt =
      comp.isProRata !== false ? money(fullAmt.times(prorationRatio)) : fullAmt;
    if (comp.code === 'BASIC') {
      earnedBasic = effectiveAmt;
    }
    proratedEarningsTotal = proratedEarningsTotal.plus(effectiveAmt);

    if (effectiveAmt.greaterThan(0)) {
      breakdowns.push({
        componentCode: comp.code,
        componentName: comp.name,
        type: SalaryComponentType.EARNING,
        amount: effectiveAmt.toFixed(2),
        formulaNote: prorationRatio.lessThan(1)
          ? `${fullAmt.toFixed(2)} × (${paidDays.toFixed(2)}/${periodDays.toFixed(2)} days)`
          : '100% monthly component',
      });
    }
  }

  // Overtime earning
  let overtimePay = new Decimal(0);
  const otHours = new Decimal(input.overtimeHours);
  if (otHours.greaterThan(0) && fullMonthlyGross.greaterThan(0) && periodDays.greaterThan(0)) {
    const multiplier = new Decimal(input.overtimeMultiplier || '1.5');
    const hourlyRate = fullMonthlyGross.div(periodDays.times(8));
    overtimePay = money(hourlyRate.times(otHours).times(multiplier));
    if (overtimePay.greaterThan(0)) {
      breakdowns.push({
        componentCode: 'OVERTIME',
        componentName: 'Overtime Pay',
        type: SalaryComponentType.EARNING,
        amount: overtimePay.toFixed(2),
        formulaNote: `${otHours.toFixed(2)} hrs × ₹${hourlyRate.toFixed(2)}/hr × ${multiplier.toFixed(2)}x`,
      });
    }
  }

  // Custom earning & deduction adjustments
  let bonusEarnings = new Decimal(0);
  let customDeductions = new Decimal(0);

  for (const adj of input.adjustments) {
    const amt = money(adj.amount);
    if (amt.lessThanOrEqualTo(0)) continue;
    if (adj.type === SalaryComponentType.EARNING) {
      bonusEarnings = bonusEarnings.plus(amt);
      breakdowns.push({
        componentCode: 'ADJ_EARNING',
        componentName: adj.label,
        type: SalaryComponentType.EARNING,
        amount: amt.toFixed(2),
        formulaNote: 'Payroll adjustment earning',
      });
    } else {
      customDeductions = customDeductions.plus(amt);
      breakdowns.push({
        componentCode: 'ADJ_DEDUCTION',
        componentName: adj.label,
        type: SalaryComponentType.DEDUCTION,
        amount: amt.toFixed(2),
        formulaNote: 'Payroll adjustment deduction',
      });
    }
  }

  const grossEarnings = money(proratedEarningsTotal.plus(overtimePay).plus(bonusEarnings));

  // Unpaid Leave informational LWP delta (already excluded via proration, tracked for reporting transparency)
  const lwpDeduction = unpaidDays.greaterThan(0)
    ? money(fullMonthlyGross.minus(proratedEarningsTotal))
    : new Decimal(0);

  // Statutory 1: EPF
  let employeePf = new Decimal(0);
  let employerPf = new Decimal(0);
  if (input.pfApplicable && input.epfRule && earnedBasic.greaterThan(0)) {
    const ceiling = new Decimal(input.epfRule.wageCeiling);
    const pfWage = input.epfRule.capAtCeiling ? Decimal.min(earnedBasic, ceiling) : earnedBasic;
    employeePf = money(pfWage.times(new Decimal(input.epfRule.employeeRatePct)).div(100));
    employerPf = money(pfWage.times(new Decimal(input.epfRule.employerRatePct)).div(100));
    if (employeePf.greaterThan(0)) {
      breakdowns.push({
        componentCode: 'PF_EMPLOYEE',
        componentName: 'Provident Fund (EPF)',
        type: SalaryComponentType.DEDUCTION,
        amount: employeePf.toFixed(2),
        formulaNote: `${input.epfRule.employeeRatePct}% of PF wage ₹${pfWage.toFixed(2)}`,
      });
    }
  }

  // Statutory 2: ESI (eligibility evaluated on gross ceiling)
  let employeeEsi = new Decimal(0);
  let employerEsi = new Decimal(0);
  if (input.esiApplicable && input.esiRule && grossEarnings.greaterThan(0)) {
    const grossCeiling = new Decimal(input.esiRule.grossCeiling);
    if (fullMonthlyGross.lessThanOrEqualTo(grossCeiling)) {
      employeeEsi = money(grossEarnings.times(new Decimal(input.esiRule.employeeRatePct)).div(100));
      employerEsi = money(grossEarnings.times(new Decimal(input.esiRule.employerRatePct)).div(100));
      if (employeeEsi.greaterThan(0)) {
        breakdowns.push({
          componentCode: 'ESI_EMPLOYEE',
          componentName: 'Employee State Insurance (ESI)',
          type: SalaryComponentType.DEDUCTION,
          amount: employeeEsi.toFixed(2),
          formulaNote: `${input.esiRule.employeeRatePct}% of Gross ₹${grossEarnings.toFixed(2)}`,
        });
      }
    }
  }

  // Statutory 3: Professional Tax (state slab lookup)
  let ptAmount = new Decimal(0);
  if (input.ptRule && grossEarnings.greaterThan(0)) {
    for (const slab of input.ptRule.slabs) {
      const min = new Decimal(slab.minGross);
      const max = slab.maxGross ? new Decimal(slab.maxGross) : null;
      if (grossEarnings.greaterThanOrEqualTo(min) && (!max || grossEarnings.lessThanOrEqualTo(max))) {
        const rawTax =
          input.month === 2 && slab.februaryTax ? slab.februaryTax : slab.monthlyTax;
        ptAmount = money(rawTax);
        break;
      }
    }
    if (ptAmount.greaterThan(0)) {
      breakdowns.push({
        componentCode: 'PT',
        componentName: `Professional Tax (${input.ptRule.state})`,
        type: SalaryComponentType.DEDUCTION,
        amount: ptAmount.toFixed(2),
        formulaNote: `State slab (${input.ptRule.state}) for Gross ₹${grossEarnings.toFixed(2)}`,
      });
    }
  }

  // Statutory 4: Annualized Income Tax TDS
  let tdsMonthly = new Decimal(0);
  if (input.tdsRule && grossEarnings.greaterThan(0)) {
    const projectedAnnual = grossEarnings.times(12);
    const stdDed = new Decimal(input.tdsRule.standardDeduction || '0');
    const declaredExemptions = input.taxExemptionsAnnual
      ? new Decimal(input.taxExemptionsAnnual)
      : new Decimal(0);
    const totalAnnualDeduction =
      input.tdsRule.regime === 'OLD' ? stdDed.plus(declaredExemptions) : stdDed;
    const taxableAnnual = Decimal.max(new Decimal(0), projectedAnnual.minus(totalAnnualDeduction));
    const rebateCap = input.tdsRule.rebateMaxTaxableIncome
      ? new Decimal(input.tdsRule.rebateMaxTaxableIncome)
      : null;

    if (!rebateCap || taxableAnnual.greaterThan(rebateCap)) {
      let annualTax = new Decimal(0);
      for (const slab of input.tdsRule.slabs) {
        const min = new Decimal(slab.min);
        const max = slab.max ? new Decimal(slab.max) : null;
        const rate = new Decimal(slab.ratePct);
        if (taxableAnnual.greaterThan(min)) {
          const upper = max ? Decimal.min(taxableAnnual, max) : taxableAnnual;
          const slice = upper.minus(min);
          if (slice.greaterThan(0)) {
            annualTax = annualTax.plus(slice.times(rate).div(100));
          }
        }
      }
      const cessPct = new Decimal(input.tdsRule.cessPct || '0');
      const totalAnnualTax = annualTax.times(new Decimal(1).plus(cessPct.div(100)));
      tdsMonthly = money(totalAnnualTax.div(12));
    }

    if (tdsMonthly.greaterThan(0)) {
      breakdowns.push({
        componentCode: 'TDS',
        componentName: `Income Tax TDS (${input.tdsRule.regime})`,
        type: SalaryComponentType.DEDUCTION,
        amount: tdsMonthly.toFixed(2),
        formulaNote: `Projected annualized (${input.tdsRule.regime} regime${input.tdsRule.regime === 'OLD' && declaredExemptions.greaterThan(0) ? `, Exemptions ₹${declaredExemptions.toFixed(0)}` : ''}) ÷ 12`,
      });
    }
  }

  const totalDeductions = money(
    employeePf.plus(employeeEsi).plus(ptAmount).plus(tdsMonthly).plus(customDeductions),
  );
  const netSalary = money(Decimal.max(new Decimal(0), grossEarnings.minus(totalDeductions)));

  return {
    grossEarnings: grossEarnings.toFixed(2),
    totalDeductions: totalDeductions.toFixed(2),
    netSalary: netSalary.toFixed(2),
    employerPf: employerPf.toFixed(2),
    employerEsi: employerEsi.toFixed(2),
    lwpDeduction: lwpDeduction.toFixed(2),
    overtimePay: overtimePay.toFixed(2),
    breakdowns,
  };
}
