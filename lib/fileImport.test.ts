import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { extractDocxTextFromBuffer } from './docxExtract';
import {
  materializeImportedSources,
  mergeProposedChaptersFromImport,
} from './fileImport';
import type { BookChapter } from './editorial';

function buildMinimalZipWithFile(fileName: string, contentUtf8: string): Buffer {
  const fileNameBuf = Buffer.from(fileName, 'utf8');
  const rawBuf = Buffer.from(contentUtf8, 'utf8');
  const compressedBuf = deflateRawSync(rawBuf);

  // Local file header (30 bytes + fileName)
  const localHeader = Buffer.alloc(30 + fileNameBuf.length);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4); // version needed
  localHeader.writeUInt16LE(0, 6); // flags
  localHeader.writeUInt16LE(8, 8); // deflate
  localHeader.writeUInt16LE(0, 10);
  localHeader.writeUInt16LE(0, 12);
  localHeader.writeUInt32LE(0, 14); // crc32 ignored by extractor
  localHeader.writeUInt32LE(compressedBuf.length, 18);
  localHeader.writeUInt32LE(rawBuf.length, 22);
  localHeader.writeUInt16LE(fileNameBuf.length, 26);
  localHeader.writeUInt16LE(0, 28);
  fileNameBuf.copy(localHeader, 30);

  const centralDirOffset = localHeader.length + compressedBuf.length;

  // Central directory header (46 bytes + fileName)
  const centralHeader = Buffer.alloc(46 + fileNameBuf.length);
  centralHeader.writeUInt32LE(0x02014b50, 0);
  centralHeader.writeUInt16LE(20, 4);
  centralHeader.writeUInt16LE(20, 6);
  centralHeader.writeUInt16LE(0, 8);
  centralHeader.writeUInt16LE(8, 10); // deflate
  centralHeader.writeUInt16LE(0, 12);
  centralHeader.writeUInt16LE(0, 14);
  centralHeader.writeUInt32LE(0, 16);
  centralHeader.writeUInt32LE(compressedBuf.length, 20);
  centralHeader.writeUInt32LE(rawBuf.length, 24);
  centralHeader.writeUInt16LE(fileNameBuf.length, 28);
  centralHeader.writeUInt16LE(0, 30);
  centralHeader.writeUInt16LE(0, 32);
  centralHeader.writeUInt16LE(0, 34);
  centralHeader.writeUInt16LE(0, 36);
  centralHeader.writeUInt32LE(0, 38);
  centralHeader.writeUInt32LE(0, 42); // local header offset = 0
  fileNameBuf.copy(centralHeader, 46);

  // End of Central Directory (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(centralHeader.length, 12);
  eocd.writeUInt32LE(centralDirOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([localHeader, compressedBuf, centralHeader, eocd]);
}

test('extractDocxTextFromBuffer extracts paragraphs and entities from compressed DOCX', () => {
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<w:document><w:body>' +
    '<w:p><w:r><w:t>Estate 1968 &amp; il mare di Rimini</w:t></w:r></w:p>' +
    '<w:p><w:r><w:t>Con mio fratello Franco alle cinque del mattino.</w:t></w:r></w:p>' +
    '</w:body></w:document>';
  const zipBuf = buildMinimalZipWithFile('word/document.xml', xml);
  const extracted = extractDocxTextFromBuffer(zipBuf);

  assert.match(extracted, /Estate 1968 & il mare di Rimini/);
  assert.match(extracted, /Con mio fratello Franco alle cinque del mattino\./);
});

test('extractDocxTextFromBuffer rejects invalid non-ZIP buffers', () => {
  assert.throws(
    () => extractDocxTextFromBuffer(Buffer.from('not a real docx file here!!', 'utf8')),
    /non sembra valido/i
  );
});

test('materializeImportedSources clamps lengths and assigns Firestore-safe IDs', () => {
  const ideas = materializeImportedSources([
    {
      title: 'A'.repeat(260),
      content: 'B'.repeat(16000),
      category: 'ricordo',
      factType: 'ricordo_personale',
    },
    {
      title: '   ',
      content: 'ignored',
      category: 'idea',
      factType: 'opinione',
    },
  ]);

  assert.equal(ideas.length, 1);
  assert.match(ideas[0].id, /^[a-zA-Z0-9_-]+$/);
  assert.equal(ideas[0].title.length, 200);
  assert.equal(ideas[0].content.length, 15000);
});

test('mergeProposedChaptersFromImport protects approved chapters and enforces Firestore limits', () => {
  const existing: BookChapter[] = [
    {
      id: 'chap_1',
      order: 1,
      title: 'La mia infanzia',
      summary: 'Già approvato',
      content: 'Testo approvato immutabile',
      status: 'approvata',
      missingDetails: [],
      approvedAt: '2026-01-01T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const { nextChapters, changedChapters } = mergeProposedChaptersFromImport(existing, [
    {
      order: 1,
      title: 'la mia infanzia',
      summary: 'Tentativo di sovrascrittura',
      content: 'Altro testo',
      missingDetails: [],
    },
    {
      order: 2,
      title: 'Il primo lavoro in officina',
      summary: 'Anno 1974',
      content: 'Nel 1974 entrai in officina.',
      missingDetails: ['Nome del caporeparto'],
    },
  ]);

  assert.equal(changedChapters.length, 1);
  assert.equal(nextChapters.length, 2);
  assert.equal(nextChapters[0].content, 'Testo approvato immutabile');
  assert.equal(changedChapters[0].order, 2);
  assert.equal(changedChapters[0].status, 'da_completare');
  assert.match(changedChapters[0].id, /^[a-zA-Z0-9_-]+$/);
});
