'use client';

import { api, getErrorMessage } from '@/lib/api';
import { downloadBlob } from '@/lib/format';

export async function downloadCandidateResume(
  candidateId: string,
  toast: { error: (title: string, msg?: string) => void; success: (title: string, msg?: string) => void },
  documentId?: string,
) {
  try {
    const signed = (
      await api.get<{ url: string; fileName: string; mimeType: string }>(
        `/talent/candidates/${candidateId}/resume-url`,
        documentId ? { documentId } : undefined,
      )
    ).data;
    const response = await fetch(signed.url, { credentials: 'include' });
    if (!response.ok) {
      throw new Error(`Download failed with status ${response.status}`);
    }
    const blob = await response.blob();
    downloadBlob(blob, signed.fileName || 'resume.pdf');
    toast.success('Resume downloaded', signed.fileName);
  } catch (err) {
    toast.error('Download failed', getErrorMessage(err));
  }
}

export async function downloadOfferLetterPdf(
  offerId: string,
  offerNumber: string | null | undefined,
  toast: { error: (title: string, msg?: string) => void; success: (title: string, msg?: string) => void },
) {
  try {
    const blob = await api.blob(`/talent/offers/${offerId}/pdf`);
    downloadBlob(blob, `${offerNumber || 'WorkforceOS-Offer'}.pdf`);
    toast.success('Offer letter downloaded');
  } catch (err) {
    toast.error('Offer download failed', getErrorMessage(err));
  }
}
