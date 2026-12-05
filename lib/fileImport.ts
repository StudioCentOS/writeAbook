'use client';

import type { BookChapter, IdeaNote } from './editorial';

export interface PreparedImportFile {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'pdf' | 'docx' | 'text';
  base64Data?: string;
  textContent?: string;
}

export interface AnalyzedFileReport {
  fileName: string;
  detectedDateOrPeriod: string;
  ocrTranscript: string;
  summary: string;
  missingDetails: string[];
}

export interface AnalyzedImportResult {
  summaryForUncle: string;
  detectedThemes: string[];
  suggestedOrderNote: string;
  filesReport: AnalyzedFileReport[];
  extractedSources: Array<{
    title: string;
    content: string;
    category: IdeaNote['category'];
    factType: IdeaNote['factType'];
  }>;
  proposedChapters: Array<{
    order: number;
    title: string;
    summary: string;
    content: string;
    missingDetails: string[];
  }>;
  assistantFollowUpQuestion: string;
}

function readBlobAsBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Errore nella lettura del file.'));
    reader.readAsDataURL(blob);
  });
}

async function compressImageForOcr(file: File): Promise<{
  base64Data: string;
  mimeType: string;
}> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    const base64Data = await readBlobAsBase64(file);
    return { base64Data, mimeType: file.type || 'image/jpeg' };
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxEdge = 1800;
      let targetW = img.naturalWidth || img.width;
      let targetH = img.naturalHeight || img.height;

      if (targetW > maxEdge || targetH > maxEdge) {
        if (targetW >= targetH) {
          targetH = Math.round((targetH * maxEdge) / targetW);
          targetW = maxEdge;
        } else {
          targetW = Math.round((targetW * maxEdge) / targetH);
          targetH = maxEdge;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, targetW);
      canvas.height = Math.max(1, targetH);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        void readBlobAsBase64(file)
          .then((b64) => resolve({ base64Data: b64, mimeType: file.type || 'image/jpeg' }))
          .catch(reject);
        return;
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      const commaIdx = dataUrl.indexOf(',');
      resolve({
        base64Data: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
        mimeType: 'image/jpeg',
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      void readBlobAsBase64(file)
        .then((b64) => resolve({ base64Data: b64, mimeType: file.type || 'image/jpeg' }))
        .catch(reject);
    };
    img.src = objectUrl;
  });
}

export async function prepareFileForBookAnalysis(
  file: File
): Promise<PreparedImportFile> {
  const lower = file.name.toLowerCase();
  const mime = (file.type || '').toLowerCase();

  if (file.size > 14 * 1024 * 1024) {
    throw new Error(
      `Il file «${file.name}» supera 14 MB. Dividilo in pagine più piccole oppure fotografa le pagine.`
    );
  }

  if (
    mime.startsWith('image/') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.heic') ||
    lower.endsWith('.heif')
  ) {
    const compressed = await compressImageForOcr(file);
    return {
      id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fileName: file.name,
      mimeType: compressed.mimeType,
      sizeBytes: file.size,
      kind: 'image',
      base64Data: compressed.base64Data,
    };
  }

  if (mime === 'application/pdf' || lower.endsWith('.pdf')) {
    const base64Data = await readBlobAsBase64(file);
    return {
      id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fileName: file.name,
      mimeType: 'application/pdf',
      sizeBytes: file.size,
      kind: 'pdf',
      base64Data,
    };
  }

  if (
    lower.endsWith('.docx') ||
    mime ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const base64Data = await readBlobAsBase64(file);
    return {
      id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fileName: file.name,
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      sizeBytes: file.size,
      kind: 'docx',
      base64Data,
    };
  }

  if (
    mime.startsWith('text/') ||
    lower.endsWith('.txt') ||
    lower.endsWith('.md') ||
    lower.endsWith('.csv') ||
    lower.endsWith('.json') ||
    lower.endsWith('.rtf')
  ) {
    const textContent = (await file.text()).slice(0, 80000);
    return {
      id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fileName: file.name,
      mimeType: mime || 'text/plain',
      sizeBytes: file.size,
      kind: 'text',
      textContent,
    };
  }

  if (lower.endsWith('.doc')) {
    throw new Error(
      `Il vecchio formato «${file.name}» (.doc) non è leggibile direttamente: salvalo in PDF o .docx oppure fai una foto con il telefono.`
    );
  }

  throw new Error(
    `Formato non riconosciuto per «${file.name}». Puoi caricare foto, PDF, file Word (.docx) o testo (.txt / .md).`
  );
}

export function materializeImportedSources(
  sources: AnalyzedImportResult['extractedSources']
): IdeaNote[] {
  const now = Date.now();
  return sources
    .filter((s) => s.title.trim() && s.content.trim())
    .map((s, idx) => ({
      id: `src_ocr_${now}_${idx}`,
      title: s.title.trim().slice(0, 200),
      content: s.content.trim().slice(0, 15000),
      category: s.category,
      factType: s.factType,
      createdAt: new Date(now + idx).toISOString(),
    }));
}

export function mergeProposedChaptersFromImport(
  existingChapters: BookChapter[],
  proposedChapters: AnalyzedImportResult['proposedChapters']
): {
  nextChapters: BookChapter[];
  changedChapters: BookChapter[];
} {
  const nowIso = new Date().toISOString();
  const approvedTitles = new Set(
    existingChapters
      .filter((c) => c.status === 'approvata')
      .map((c) => c.title.trim().toLowerCase())
  );

  let maxOrder = existingChapters.reduce((acc, ch) => Math.max(acc, ch.order), 0);
  const changedChapters: BookChapter[] = [];
  const nextChapters = [...existingChapters];

  for (let i = 0; i < proposedChapters.length; i += 1) {
    const prop = proposedChapters[i];
    const cleanTitle = prop.title.trim().slice(0, 200);
    if (!cleanTitle || !prop.content.trim()) continue;
    if (approvedTitles.has(cleanTitle.toLowerCase())) continue;

    maxOrder += 1;
    const created: BookChapter = {
      id: `chap_ocr_${Date.now()}_${i}`,
      order: Math.min(100, maxOrder),
      title: cleanTitle,
      summary: (prop.summary || '').trim().slice(0, 1000),
      content: prop.content.trim().slice(0, 25000),
      status: prop.missingDetails.length > 0 ? 'da_completare' : 'proposta',
      missingDetails: (prop.missingDetails ?? [])
        .map((d) => d.trim())
        .filter(Boolean)
        .slice(0, 20),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    nextChapters.push(created);
    changedChapters.push(created);
  }

  return { nextChapters, changedChapters };
}
