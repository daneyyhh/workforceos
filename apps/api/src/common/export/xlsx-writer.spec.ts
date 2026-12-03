import { buildXlsxBuffer } from './xlsx-writer';

describe('OOXML XLSX Writer', () => {
  it('builds a valid PKZIP XLSX workbook buffer containing header and rows', () => {
    const buf = buildXlsxBuffer({
      sheetName: 'Payroll',
      title: 'WorkforceOS Payroll Export',
      columns: [
        { key: 'period', label: 'Period' },
        { key: 'employees', label: 'Employees' },
        { key: 'net', label: 'Net (INR)' },
      ],
      rows: [{ period: '11/2026', employees: 9, net: '895000.00' }],
      summary: [{ label: 'Runs', value: 1 }],
    });

    expect(buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBe(true);
    expect(buf.length).toBeGreaterThan(500);
  });
});
