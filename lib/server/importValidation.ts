import type { PreparedImportFile } from '../fileImport';

export const DEFAULT_ANALYZE_REQUEST_LIMIT_BYTES = 4_000_000;
export const EXTENDED_ANALYZE_REQUEST_LIMIT_BYTES = 19 * 1024 * 1024;
export const DEFAULT_MAX_IMPORT_PAYLOAD_BYTES = 2_500_000;
export const MAX_IMPORT_FILE_BYTES = 14 * 1024 * 1024;
export const MAX_IMPORT_FILES = 8;

export function getAnalyzeRequestLimitBytes(largeRequestBodyEnabled: boolean): number {
  return largeRequestBodyEnabled
    ? EXTENDED_ANALYZE_REQUEST_LIMIT_BYTES
    : DEFAULT_ANALYZE_REQUEST_LIMIT_BYTES;
}

export function getMaxImportPayloadBytes(largeRequestBodyEnabled: boolean): number {
  return largeRequestBodyEnabled
    ? MAX_IMPORT_FILE_BYTES
    : DEFAULT_MAX_IMPORT_PAYLOAD_BYTES;
}

export function getPreparedImportPayloadBytes(file: PreparedImportFile): number {
  if (file.kind === 'text') {
    return typeof file.textContent === 'string'
      ? Buffer.byteLength(file.textContent, 'utf8')
      : Number.POSITIVE_INFINITY;
  }

  if (typeof file.base64Data !== 'string') return Number.POSITIVE_INFINITY;
  const encoded = file.base64Data;
  const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
  return Math.floor((encoded.length * 3) / 4) - padding;
}

export function validatePreparedImportFiles(
  files: unknown,
  maxPayloadBytes = DEFAULT_MAX_IMPORT_PAYLOAD_BYTES
): files is PreparedImportFile[] {
  if (
    !Number.isSafeInteger(maxPayloadBytes) ||
    maxPayloadBytes <= 0 ||
    !Array.isArray(files) ||
    files.length === 0 ||
    files.length > MAX_IMPORT_FILES
  ) {
    return false;
  }

  return files.every((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
    const file = entry as Partial<PreparedImportFile>;
    if (
      typeof file.fileName !== 'string' ||
      !file.fileName.trim() ||
      file.fileName.length > 180 ||
      typeof file.sizeBytes !== 'number' ||
      !Number.isFinite(file.sizeBytes) ||
      file.sizeBytes < 0 ||
      file.sizeBytes > MAX_IMPORT_FILE_BYTES
    ) {
      return false;
    }

    if (file.kind === 'text') {
      return (
        typeof file.textContent === 'string' &&
        file.textContent.length > 0 &&
        file.textContent.length <= 80_000 &&
        (file.mimeType === 'application/json' ||
          file.mimeType === 'application/rtf' ||
          file.mimeType === 'application/x-rtf' ||
          file.mimeType?.startsWith('text/')) &&
        Buffer.byteLength(file.textContent, 'utf8') <= maxPayloadBytes
      );
    }

    const allowedMimeTypes: Record<'image' | 'pdf' | 'docx', string[]> = {
      image: [
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/heic',
        'image/heif',
        'image/avif',
      ],
      pdf: ['application/pdf'],
      docx: [
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ],
    };

    if (
      file.kind !== 'image' &&
      file.kind !== 'pdf' &&
      file.kind !== 'docx'
    ) {
      return false;
    }
    if (!file.mimeType || !allowedMimeTypes[file.kind].includes(file.mimeType)) {
      return false;
    }
    if (
      typeof file.base64Data !== 'string' ||
      file.base64Data.length === 0 ||
      file.base64Data.length > Math.ceil((maxPayloadBytes * 4) / 3) ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
        file.base64Data
      )
    ) {
      return false;
    }

    return getPreparedImportPayloadBytes(file as PreparedImportFile) <= maxPayloadBytes;
  });
}
