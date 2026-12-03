import { formatINR, roundMoney, sumMoney } from '../utils/currency';
import { formatCompanyDate, parseTimeToMinutes } from '../utils/timezone';

describe('WorkforceOS Shared Currency & Timezone Utilities', () => {
  it('formats INR using Indian numbering system without floating point loss', () => {
    expect(formatINR('125000.50')).toBe('₹1,25,000.50');
    expect(formatINR('10000000')).toBe('₹1,00,00,000.00');
    expect(formatINR('-4500.25')).toBe('-₹4,500.25');
  });

  it('adds decimal values cleanly without IEEE-754 drift', () => {
    const sum = sumMoney(['0.10', '0.20', '100000.05']);
    expect(sum.toFixed(2)).toBe('100000.35');
    expect(roundMoney('1234.565').toFixed(2)).toBe('1234.57');
  });

  it('formats UTC dates in Asia/Kolkata timezone', () => {
    // 2026-01-15T19:00:00Z is 2026-01-16 00:30 AM IST
    const formatted = formatCompanyDate('2026-01-15T19:00:00.000Z', 'yyyy-MM-dd HH:mm');
    expect(formatted).toBe('2026-01-16 00:30');
    expect(parseTimeToMinutes('09:30')).toBe(570);
  });
});
