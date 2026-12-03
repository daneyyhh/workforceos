import { BadRequestException, Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import Decimal from 'decimal.js';
import {
  convertAmountToIndianWords,
  formatINR,
  maskBankAccount,
} from '@workforceos/shared';
import { getWorkforceLogoPath, registerWorkforcePdfFonts } from '../../common/pdf/pdf-assets';

export interface PayslipPdfInput {
  companyName: string;
  companyLegalName?: string | null;
  companyAddress: string;
  companyEmail?: string | null;
  companyPhone?: string | null;
  payslipNumber: string;
  month: number;
  year: number;
  revision?: number;
  isReversed?: boolean;
  employeeCode: string;
  employeeName: string;
  department: string;
  designation: string;
  joiningDate?: string | Date | null;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  panNumber?: string | null;
  uanNumber?: string | null;
  paidDays: string;
  workingDays: string;
  unpaidDays?: string;
  grossEarnings: string;
  totalDeductions: string;
  netSalary: string;
  generatedAt?: Date | string;
  breakdowns: Array<{ componentName: string; type: string; amount: string }>;
}

const MONTH_NAMES = [
  '',
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatDateIst(input?: string | Date | null): string {
  if (!input) return '—';
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(d);
}

function formatTimestampIst(input?: string | Date | null): string {
  const d = input ? (typeof input === 'string' ? new Date(input) : input) : new Date();
  return `${new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  }).format(d)} IST`;
}

function assertPayslipIntegrity(data: PayslipPdfInput): void {
  const gross = new Decimal(data.grossEarnings);
  const deductions = new Decimal(data.totalDeductions);
  const net = new Decimal(data.netSalary);
  if (gross.isNegative() || deductions.isNegative() || net.isNegative()) {
    throw new BadRequestException('Payslip contains negative financial totals and cannot be rendered');
  }

  const earningsLines = data.breakdowns.filter((b) => b.type === 'EARNING');
  const deductionLines = data.breakdowns.filter((b) => b.type === 'DEDUCTION');

  if (earningsLines.length > 0) {
    const sumEarnings = earningsLines.reduce((acc, b) => acc.plus(b.amount), new Decimal(0));
    if (sumEarnings.minus(gross).abs().greaterThan('0.05')) {
      throw new BadRequestException('Payslip earnings breakdown does not reconcile with grossEarnings');
    }
  }
  if (deductionLines.length > 0) {
    const sumDeductions = deductionLines.reduce((acc, b) => acc.plus(b.amount), new Decimal(0));
    if (sumDeductions.minus(deductions).abs().greaterThan('0.05')) {
      throw new BadRequestException('Payslip deductions breakdown does not reconcile with totalDeductions');
    }
  }
  const expectedNet = Decimal.max(new Decimal(0), gross.minus(deductions));
  if (expectedNet.minus(net).abs().greaterThan('0.05')) {
    throw new BadRequestException('Payslip Net Salary does not equal Gross Earnings minus Total Deductions');
  }
}

@Injectable()
export class PayrollPdfService {
  generatePayslipPdf(data: PayslipPdfInput): Promise<Buffer> {
    assertPayslipIntegrity(data);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const fonts = registerWorkforcePdfFonts(doc);
      const regular = fonts.regular;
      const bold = fonts.bold;
      const moneyText = (v: string) =>
        fonts.supportsRupee ? formatINR(v) : formatINR(v).replace('₹', 'INR ');

      const left = 40;
      const right = 555;
      const width = right - left;

      // Top Header Bar & Official Logo
      const logoPath = getWorkforceLogoPath('mark');
      if (logoPath) {
        doc.image(logoPath, left, 38, { fit: [38, 38] });
      }
      const textStartX = logoPath ? left + 48 : left;

      doc.font(bold).fontSize(15).fillColor('#0F172A').text(data.companyName, textStartX, 38);
      const subtitleParts = [
        data.companyLegalName && data.companyLegalName !== data.companyName
          ? data.companyLegalName
          : null,
        data.companyAddress || null,
        [data.companyEmail, data.companyPhone].filter(Boolean).join(' · ') || null,
      ].filter(Boolean);
      if (subtitleParts.length > 0) {
        doc
          .font(regular)
          .fontSize(8.2)
          .fillColor('#64748B')
          .text(subtitleParts.join('\n'), textStartX, 56, { width: 310, lineGap: 1.5 });
      }

      // Payslip Title Badge Right
      doc
        .font(bold)
        .fontSize(13)
        .fillColor('#2563EB')
        .text('PAYSLIP', right - 180, 38, { width: 180, align: 'right' });
      doc
        .font(bold)
        .fontSize(9.5)
        .fillColor('#0F172A')
        .text(`${MONTH_NAMES[data.month] ?? ''} ${data.year}`, right - 180, 56, {
          width: 180,
          align: 'right',
        });
      doc
        .font(regular)
        .fontSize(8.2)
        .fillColor('#475569')
        .text(
          `${data.payslipNumber}${data.revision && data.revision > 1 ? ` (Rev ${data.revision})` : ''}`,
          right - 180,
          70,
          { width: 180, align: 'right' },
        );

      let y = 104;
      doc.moveTo(left, y).lineTo(right, y).lineWidth(1).strokeColor('#CBD5E1').stroke();
      y += 10;

      if (data.isReversed) {
        doc.roundedRect(left, y, width, 22, 4).fillAndStroke('#FEF2F2', '#FCA5A5');
        doc
          .font(bold)
          .fontSize(9)
          .fillColor('#B91C1C')
          .text('REVERSED PAYSLIP — SUPERSEDED BY PAYROLL REVERSAL', left, y + 6, {
            width,
            align: 'center',
          });
        y += 30;
      }

      // Employee Information Grid Box
      const infoBoxHeight = 110;
      doc.roundedRect(left, y, width, infoBoxHeight, 6).fillAndStroke('#F8FAFC', '#CBD5E1');

      const unpaidVal =
        data.unpaidDays !== undefined
          ? data.unpaidDays
          : Decimal.max(
              new Decimal(0),
              new Decimal(data.workingDays).minus(new Decimal(data.paidDays)),
            ).toFixed(2);
      const maskedAcc = maskBankAccount(data.bankAccountNumber);

      const leftPairs: Array<[string, string]> = [
        ['Employee Name', data.employeeName],
        ['Employee Code', data.employeeCode],
        ['Department', data.department],
        ['Designation', data.designation],
        ['Joining Date', formatDateIst(data.joiningDate)],
      ];
      const rightPairs: Array<[string, string]> = [
        ['PAN', data.panNumber || 'Not Provided'],
        ['UAN / EPF', data.uanNumber || 'Not Applicable'],
        ['Bank Account', `${data.bankName ? `${data.bankName} · ` : ''}${maskedAcc}`],
        ['Paid / Working Days', `${Number(data.paidDays)} / ${Number(data.workingDays)} days`],
        ['Unpaid / LWP Days', `${Number(unpaidVal)} days`],
      ];

      leftPairs.forEach(([label, val], idx) => {
        const rowY = y + 10 + idx * 19;
        doc.font(regular).fontSize(8.5).fillColor('#64748B').text(label, left + 12, rowY, { width: 95 });
        doc.font(bold).fontSize(8.5).fillColor('#0F172A').text(val, left + 110, rowY, { width: 155 });
      });
      rightPairs.forEach(([label, val], idx) => {
        const rowY = y + 10 + idx * 19;
        doc.font(regular).fontSize(8.5).fillColor('#64748B').text(label, left + 278, rowY, { width: 100 });
        doc.font(bold).fontSize(8.5).fillColor('#0F172A').text(val, left + 382, rowY, { width: 162 });
      });

      y += infoBoxHeight + 16;

      // Earnings & Deductions Side-by-Side Table
      const colW = (width - 14) / 2;
      const leftColX = left;
      const rightColX = left + colW + 14;

      const earnings = data.breakdowns.filter((b) => b.type === 'EARNING');
      const deductions = data.breakdowns.filter((b) => b.type === 'DEDUCTION');
      const maxRows = Math.max(earnings.length, deductions.length, 1);
      const rowH = 19;
      const headerH = 24;
      const footerRowH = 24;
      const tableH = headerH + maxRows * rowH + footerRowH;

      // Table outlines
      doc.roundedRect(leftColX, y, colW, tableH, 4).strokeColor('#CBD5E1').stroke();
      doc.roundedRect(rightColX, y, colW, tableH, 4).strokeColor('#CBD5E1').stroke();

      // Table headers
      doc.rect(leftColX, y, colW, headerH).fill('#EFF6FF');
      doc.rect(rightColX, y, colW, headerH).fill('#FEF2F2');

      doc.font(bold).fontSize(9).fillColor('#1D4ED8').text('EARNINGS', leftColX + 10, y + 7);
      doc
        .font(bold)
        .fontSize(9)
        .fillColor('#1D4ED8')
        .text('AMOUNT', leftColX + colW - 88, y + 7, { width: 78, align: 'right' });

      doc.font(bold).fontSize(9).fillColor('#B91C1C').text('DEDUCTIONS', rightColX + 10, y + 7);
      doc
        .font(bold)
        .fontSize(9)
        .fillColor('#B91C1C')
        .text('AMOUNT', rightColX + colW - 88, y + 7, { width: 78, align: 'right' });

      let rowY = y + headerH + 4;
      for (let i = 0; i < maxRows; i++) {
        const e = earnings[i];
        const d = deductions[i];
        if (e) {
          doc.font(regular).fontSize(8.5).fillColor('#0F172A').text(e.componentName, leftColX + 10, rowY, {
            width: colW - 102,
          });
          doc
            .font(regular)
            .fontSize(8.5)
            .fillColor('#0F172A')
            .text(moneyText(e.amount), leftColX + colW - 92, rowY, { width: 82, align: 'right' });
        }
        if (d) {
          doc.font(regular).fontSize(8.5).fillColor('#0F172A').text(d.componentName, rightColX + 10, rowY, {
            width: colW - 102,
          });
          doc
            .font(regular)
            .fontSize(8.5)
            .fillColor('#0F172A')
            .text(moneyText(d.amount), rightColX + colW - 92, rowY, { width: 82, align: 'right' });
        }
        rowY += rowH;
      }

      // Column totals inside table footer
      const subtotalY = y + headerH + maxRows * rowH;
      doc.moveTo(leftColX, subtotalY).lineTo(leftColX + colW, subtotalY).strokeColor('#CBD5E1').stroke();
      doc.moveTo(rightColX, subtotalY).lineTo(rightColX + colW, subtotalY).strokeColor('#CBD5E1').stroke();

      doc.font(bold).fontSize(9).fillColor('#0F172A').text('Total Gross Earnings', leftColX + 10, subtotalY + 6);
      doc
        .font(bold)
        .fontSize(9)
        .fillColor('#0F172A')
        .text(moneyText(data.grossEarnings), leftColX + colW - 98, subtotalY + 6, { width: 88, align: 'right' });

      doc.font(bold).fontSize(9).fillColor('#0F172A').text('Total Deductions', rightColX + 10, subtotalY + 6);
      doc
        .font(bold)
        .fontSize(9)
        .fillColor('#0F172A')
        .text(moneyText(data.totalDeductions), rightColX + colW - 98, subtotalY + 6, { width: 88, align: 'right' });

      y += tableH + 18;

      // Net Salary Summary Box + Amount in Words
      const summaryH = 66;
      doc.roundedRect(left, y, width, summaryH, 6).fillAndStroke('#0F172A', '#0F172A');
      doc
        .font(bold)
        .fontSize(9.5)
        .fillColor('#94A3B8')
        .text('NET SALARY PAYABLE', left + 16, y + 12);
      doc
        .font(bold)
        .fontSize(17)
        .fillColor('#FFFFFF')
        .text(moneyText(data.netSalary), right - 220, y + 10, { width: 204, align: 'right' });
      doc
        .font(regular)
        .fontSize(8.5)
        .fillColor('#E2E8F0')
        .text(`In words: ${convertAmountToIndianWords(data.netSalary)}`, left + 16, y + 38, {
          width: width - 32,
        });

      // Fixed Footer Block at bottom of page
      const footerY = 742;
      doc.moveTo(left, footerY - 8).lineTo(right, footerY - 8).strokeColor('#E2E8F0').stroke();
      doc
        .font(bold)
        .fontSize(8)
        .fillColor('#475569')
        .text(
          'This is a computer-generated payslip issued by WorkforceOS HRMS. No physical signature is required.',
          left,
          footerY,
          { width, align: 'center' },
        );
      doc
        .font(regular)
        .fontSize(7.5)
        .fillColor('#64748B')
        .text(
          `CONFIDENTIALITY NOTICE: This document contains confidential payroll information intended solely for ${data.employeeName} (${data.employeeCode}). · Generated ${formatTimestampIst(data.generatedAt)}`,
          left,
          footerY + 14,
          { width, align: 'center' },
        );

      doc.end();
    });
  }
}
