import * as fs from 'fs';
import * as path from 'path';

export interface PdfFontTarget {
  registerFont(name: string, src: string, family?: string): unknown;
}

function findAsset(relativeSubPath: string): string | null {
  const candidates = [
    path.resolve(__dirname, '../../../assets', relativeSubPath),
    path.resolve(__dirname, '../../../../assets', relativeSubPath),
    path.resolve(process.cwd(), 'assets', relativeSubPath),
    path.resolve(process.cwd(), 'apps/api/assets', relativeSubPath),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export function registerWorkforcePdfFonts(doc: PdfFontTarget): {
  regular: string;
  bold: string;
  supportsRupee: boolean;
} {
  const regularPath = findAsset('fonts/segoeui.ttf');
  const boldPath = findAsset('fonts/segoeuib.ttf');

  if (regularPath && boldPath) {
    doc.registerFont('WOS-Regular', regularPath);
    doc.registerFont('WOS-Bold', boldPath);
    return { regular: 'WOS-Regular', bold: 'WOS-Bold', supportsRupee: true };
  }

  return { regular: 'Helvetica', bold: 'Helvetica-Bold', supportsRupee: false };
}

export function getWorkforceLogoPath(variant: 'full' | 'mark' = 'full'): string | null {
  const rel = variant === 'full' ? 'brand/workforceos-logo-full.png' : 'brand/workforceos-logo.png';
  return findAsset(rel) ?? findAsset('brand/workforceos-logo.png');
}
