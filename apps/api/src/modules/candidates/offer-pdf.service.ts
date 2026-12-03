import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { formatINR } from '@workforceos/shared';
import { getWorkforceLogoPath, registerWorkforcePdfFonts } from '../../common/pdf/pdf-assets';

export interface OfferPdfInput {
  companyName: string;
  companyAddress: string;
  companyEmail?: string | null;
  offerNumber: string;
  issuedAt: Date;
  expiresAt?: Date | null;
  candidateName: string;
  candidateEmail: string;
  candidatePhone: string;
  offeredPosition: string;
  departmentName: string;
  designationTitle: string;
  employmentType: string;
  workLocation: string;
  offeredAnnualCtc: string;
  proposedJoiningDate: Date;
  remarks?: string | null;
}

function fmtDate(d: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(d);
}

@Injectable()
export class OfferPdfService {
  generateOfferPdf(data: OfferPdfInput): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const fonts = registerWorkforcePdfFonts(doc);
      doc.font(fonts.bold);
      const logoPath = getWorkforceLogoPath('mark');
      if (logoPath) {
        doc.image(logoPath, 50, 48, { fit: [32, 32] });
      }
      const headerX = logoPath ? 92 : 50;

      doc.font(fonts.bold).fontSize(18).fillColor('#0F172A').text(data.companyName, headerX, 48, { align: 'left' });
      doc.font(fonts.regular);
      if (data.companyAddress) {
        doc.fontSize(9).fillColor('#64748B').text(data.companyAddress, headerX);
      }
      if (data.companyEmail) {
        doc.fontSize(9).fillColor('#64748B').text(data.companyEmail, headerX);
      }
      doc.moveDown(0.8);
      doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke('#E2E8F0');
      doc.moveDown(1);

      doc.fontSize(14).fillColor('#2563EB').text('OFFER OF EMPLOYMENT', { align: 'left' });
      doc.moveDown(0.3);
      doc.fontSize(9.5).fillColor('#475569').text(`Offer Reference: ${data.offerNumber}`);
      doc.text(`Issue Date: ${fmtDate(data.issuedAt)}`);
      if (data.expiresAt) {
        doc.text(`Offer Valid Until: ${fmtDate(data.expiresAt)}`);
      }
      doc.moveDown(1);

      doc.fontSize(10.5).fillColor('#0F172A').text(`Dear ${data.candidateName},`);
      doc.moveDown(0.6);
      doc
        .fontSize(10)
        .fillColor('#334155')
        .text(
          `We are delighted to extend this formal offer of employment with ${data.companyName}. Based on our evaluations, we are pleased to offer you the position of ${data.offeredPosition} (${data.designationTitle}) in the ${data.departmentName} department.`,
          { lineGap: 3 },
        );

      doc.moveDown(1);
      const boxY = doc.y;
      doc.rect(50, boxY, 495, 138).fillAndStroke('#F8FAFC', '#CBD5E1');

      doc.fontSize(10).fillColor('#0F172A');
      doc.text('Role & Position:', 65, boxY + 14);
      doc.text(data.offeredPosition, 220, boxY + 14);

      doc.text('Department & Designation:', 65, boxY + 34);
      doc.text(`${data.departmentName} — ${data.designationTitle}`, 220, boxY + 34);

      doc.text('Employment Type:', 65, boxY + 54);
      doc.text(data.employmentType.replaceAll('_', ' '), 220, boxY + 54);

      doc.text('Work Location:', 65, boxY + 74);
      doc.text(data.workLocation, 220, boxY + 74);

      doc.text('Proposed Joining Date:', 65, boxY + 94);
      doc.text(fmtDate(data.proposedJoiningDate), 220, boxY + 94);

      doc.fontSize(10.5).fillColor('#2563EB').text('Annual Cost to Company (CTC):', 65, boxY + 114);
      doc.text(`${formatINR(data.offeredAnnualCtc)} per annum`, 220, boxY + 114);

      doc.y = boxY + 158;
      doc.moveDown(0.6);

      if (data.remarks) {
        doc.fontSize(10).fillColor('#0F172A').text('Additional Terms & Remarks:');
        doc.fontSize(9.5).fillColor('#334155').text(data.remarks, { lineGap: 2 });
        doc.moveDown(0.8);
      }

      doc
        .fontSize(9.5)
        .fillColor('#334155')
        .text(
          'Your compensation includes standard statutory benefits (EPF / Professional Tax / TDS as applicable under Indian labour and tax regulations). Employment is contingent upon verification of identity, educational qualifications, and prior employment records.',
          { lineGap: 3 },
        );

      doc.moveDown(1.5);
      doc.fontSize(10).fillColor('#0F172A').text('Sincerely,');
      doc.moveDown(0.8);
      doc.fontSize(10).text(`Human Resources — ${data.companyName}`);
      doc.fontSize(8.5).fillColor('#64748B').text(`Candidate: ${data.candidateName} (${data.candidateEmail} · ${data.candidatePhone})`);

      doc.end();
    });
  }
}
