import { inflateRawSync } from 'node:zlib';

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    });
}

function xmlToPlainText(xml: string): string {
  const withBreaks = xml
    .replace(/<\/w:p>/gi, '\n')
    .replace(/<w:br[^>]*\/>/gi, '\n')
    .replace(/<w:tab[^>]*\/>/gi, '\t')
    .replace(/<[^>]+>/g, '');
  return decodeXmlEntities(withBreaks)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Lightweight zero-dependency DOCX (ZIP + word/document.xml) text extractor.
 * Scans ZIP End-of-Central-Directory and inflates word/document.xml cleanly.
 */
export function extractDocxTextFromBuffer(buf: Buffer): string {
  if (buf.length < 22) return '';

  // Find End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  const minScan = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minScan; i -= 1) {
    if (
      buf[i] === 0x50 &&
      buf[i + 1] === 0x4b &&
      buf[i + 2] === 0x05 &&
      buf[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset < 0) {
    throw new Error('Il file Word .docx non sembra valido.');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  let cdOffset = buf.readUInt32LE(eocdOffset + 16);

  for (let entry = 0; entry < totalEntries; entry += 1) {
    if (cdOffset + 46 > buf.length) break;
    const sig = buf.readUInt32LE(cdOffset);
    if (sig !== 0x02014b50) break;

    const compressionMethod = buf.readUInt16LE(cdOffset + 10);
    const compressedSize = buf.readUInt32LE(cdOffset + 20);
    const fileNameLen = buf.readUInt16LE(cdOffset + 28);
    const extraLen = buf.readUInt16LE(cdOffset + 30);
    const commentLen = buf.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buf.readUInt32LE(cdOffset + 42);

    const fileName = buf
      .subarray(cdOffset + 46, cdOffset + 46 + fileNameLen)
      .toString('utf8');

    cdOffset += 46 + fileNameLen + extraLen + commentLen;

    if (fileName === 'word/document.xml') {
      if (localHeaderOffset + 30 > buf.length) break;
      const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const slice = buf.subarray(dataStart, dataStart + compressedSize);

      let xml = '';
      if (compressionMethod === 0) {
        xml = slice.toString('utf8');
      } else if (compressionMethod === 8) {
        xml = inflateRawSync(slice).toString('utf8');
      } else {
        throw new Error('Formato di compressione Word non supportato.');
      }

      return xmlToPlainText(xml);
    }
  }

  return '';
}
