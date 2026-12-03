import Decimal from 'decimal.js';

Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type DecimalInput = Decimal.Value;

export function d(value: DecimalInput): Decimal {
  return new Decimal(value);
}

export function roundMoney(value: DecimalInput): Decimal {
  return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function sumMoney(values: DecimalInput[]): Decimal {
  return roundMoney(values.reduce<Decimal>((acc, v) => acc.plus(new Decimal(v)), new Decimal(0)));
}

export function formatINR(value: DecimalInput, includePaise = true): string {
  const rounded = roundMoney(value);
  const numStr = rounded.toFixed(includePaise ? 2 : 0);
  const isNeg = numStr.startsWith('-');
  const unsigned = isNeg ? numStr.slice(1) : numStr;
  const [intPart, decPart] = unsigned.split('.');

  const lastThree = intPart.slice(-3);
  const otherDigits = intPart.slice(0, -3);
  const formattedInt =
    otherDigits !== ''
      ? `${otherDigits.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThree}`
      : lastThree;

  const signed = `${isNeg ? '-' : ''}₹${formattedInt}`;
  return decPart !== undefined ? `${signed}.${decPart}` : signed;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 > 0 ? ` ${ONES[n % 10]}` : ''}`.trim();
}

function integerToIndianWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  let rem = Math.floor(n);

  if (rem >= 10_000_000) {
    const crores = Math.floor(rem / 10_000_000);
    parts.push(`${integerToIndianWords(crores)} Crore`);
    rem %= 10_000_000;
  }
  if (rem >= 100_000) {
    const lakhs = Math.floor(rem / 100_000);
    parts.push(`${twoDigitsToWords(lakhs)} Lakh`);
    rem %= 100_000;
  }
  if (rem >= 1000) {
    const thousands = Math.floor(rem / 1000);
    parts.push(`${twoDigitsToWords(thousands)} Thousand`);
    rem %= 1000;
  }
  if (rem >= 100) {
    const hundreds = Math.floor(rem / 100);
    parts.push(`${ONES[hundreds]} Hundred`);
    rem %= 100;
  }
  if (rem > 0) {
    parts.push(twoDigitsToWords(rem));
  }
  return parts.join(' ').trim();
}

export function convertAmountToIndianWords(value: DecimalInput): string {
  const rounded = roundMoney(value);
  const abs = rounded.abs();
  const [rupeesStr, paiseStr] = abs.toFixed(2).split('.');
  const rupees = Number(rupeesStr);
  const paise = Number(paiseStr);
  const prefix = rounded.isNegative() ? 'Minus ' : '';
  const rupeePart = `${integerToIndianWords(rupees)} ${rupees === 1 ? 'Rupee' : 'Rupees'}`;
  if (paise > 0) {
    return `${prefix}Indian ${rupeePart} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `${prefix}Indian ${rupeePart} Only`;
}

export function maskBankAccount(accountNumber?: string | null): string {
  if (!accountNumber || !accountNumber.trim()) return 'Not on file';
  const clean = accountNumber.trim();
  if (clean.length <= 4) return clean;
  return `${'X'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}
