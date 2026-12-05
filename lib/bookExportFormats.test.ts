import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { createInitialProjectState } from './editorial';
import {
  buildBookDocxUint8Array,
  buildBookEpubUint8Array,
} from './bookExportFormats';

test('buildBookEpubUint8Array creates a valid EPUB 3 package with mimetype, chapters, and cover', async () => {
  const state = createInitialProjectState({
    authorName: 'Tina Mautone',
    bookWorkingTitle: 'I Giorni del Sole',
  });
  state.registry.bookSubtitle = 'Ricordi di famiglia';
  state.registry.bookConcept = 'Una raccolta di storie vere tra Napoli e Roma.';
  state.chapters = [
    {
      id: 'c1',
      order: 1,
      title: 'La casa sul mare',
      summary: 'Estati d’infanzia negli anni sessanta.',
      content: 'Ogni mattina sentivamo il profumo del pane caldo.\n\nNonna preparava la tavola.',
      status: 'approvata',
      missingDetails: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const svgCover = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="150"><rect width="100" height="150" fill="#181715"/></svg>'
  )}`;
  const bytes = await buildBookEpubUint8Array(state, svgCover);
  const zip = await JSZip.loadAsync(bytes);

  assert.equal(await zip.file('mimetype')?.async('string'), 'application/epub+zip');
  const opf = await zip.file('OEBPS/content.opf')?.async('string');
  assert.ok(opf?.includes('I Giorni del Sole'));
  assert.ok(opf?.includes('Tina Mautone'));
  assert.ok(opf?.includes('images/cover.svg'));

  const chap = await zip.file('OEBPS/chapter-01.xhtml')?.async('string');
  assert.ok(chap?.includes('La casa sul mare'));
  assert.ok(chap?.includes('profumo del pane caldo'));
});

test('buildBookDocxUint8Array creates a valid Word DOCX package with chapters and author', async () => {
  const state = createInitialProjectState({
    authorName: 'Luisa Mautone',
    bookWorkingTitle: 'Le Nostre Domeniche',
  });
  state.chapters = [
    {
      id: 'c1',
      order: 1,
      title: 'Il pranzo in giardino',
      summary: 'Tutti intorno al tavolo.',
      content: 'Era sempre una festa piena di risate.',
      status: 'proposta',
      missingDetails: ['Anno esatto'],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const bytes = await buildBookDocxUint8Array(state);
  const zip = await JSZip.loadAsync(bytes);

  const types = await zip.file('[Content_Types].xml')?.async('string');
  assert.ok(types?.includes('wordprocessingml.document.main+xml'));

  const docXml = await zip.file('word/document.xml')?.async('string');
  assert.ok(docXml?.includes('Le Nostre Domeniche'));
  assert.ok(docXml?.includes('Luisa Mautone'));
  assert.ok(docXml?.includes('Il pranzo in giardino'));
  assert.ok(docXml?.includes('Era sempre una festa piena di risate.'));
});
