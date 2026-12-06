import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ANALYZE_REQUEST_LIMIT_BYTES,
  EXTENDED_ANALYZE_REQUEST_LIMIT_BYTES,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_FILES,
  getAnalyzeRequestLimitBytes,
  validatePreparedImportFiles,
} from './importValidation';

const validTextFile = {
  id: 'import-text-1',
  fileName: 'ricordo.txt',
  mimeType: 'text/plain',
  sizeBytes: 16,
  kind: 'text' as const,
  textContent: 'Un ricordo di famiglia.',
};

const validPdfFile = {
  id: 'import-pdf-1',
  fileName: 'documento.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 4,
  kind: 'pdf' as const,
  base64Data: Buffer.from('%PDF').toString('base64'),
};

test('uses the conservative request limit unless the Vercel beta is enabled', () => {
  assert.equal(getAnalyzeRequestLimitBytes(false), DEFAULT_ANALYZE_REQUEST_LIMIT_BYTES);
  assert.equal(getAnalyzeRequestLimitBytes(true), EXTENDED_ANALYZE_REQUEST_LIMIT_BYTES);
});

test('accepts supported text and PDF import payloads', () => {
  assert.equal(validatePreparedImportFiles([validTextFile]), true);
  assert.equal(validatePreparedImportFiles([validPdfFile]), true);
});

test('rejects empty or oversized file collections', () => {
  assert.equal(validatePreparedImportFiles([]), false);
  assert.equal(
    validatePreparedImportFiles(Array.from({ length: MAX_IMPORT_FILES + 1 }, (_, index) => ({
      ...validTextFile,
      id: `text-${index}`,
    }))),
    false
  );
});

test('rejects unsupported MIME types and malformed Base64', () => {
  assert.equal(
    validatePreparedImportFiles([{ ...validPdfFile, mimeType: 'text/html' }]),
    false
  );
  assert.equal(
    validatePreparedImportFiles([{ ...validPdfFile, base64Data: 'not base64!' }]),
    false
  );
});

test('rejects a file that exceeds the per-file size limit', () => {
  assert.equal(
    validatePreparedImportFiles([{ ...validPdfFile, sizeBytes: MAX_IMPORT_FILE_BYTES + 1 }]),
    false
  );
});

test('rejects empty text payloads and non-text MIME types for text files', () => {
  assert.equal(
    validatePreparedImportFiles([{ ...validTextFile, textContent: '' }]),
    false
  );
  assert.equal(
    validatePreparedImportFiles([{ ...validTextFile, mimeType: 'application/octet-stream' }]),
    false
  );
});
