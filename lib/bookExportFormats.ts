import JSZip from 'jszip';
import {
  getBookFileSlug,
  getDisplayAuthorName,
  getDisplayBookTitle,
  type ProjectState,
} from './editorial';

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function splitParagraphs(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  return normalized
    .split(/\n{2,}/)
    .flatMap((block) => {
      const lines = block
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      return lines.length > 1 ? [lines.join(' ')] : lines;
    })
    .filter(Boolean);
}

interface ParsedCoverImage {
  bytes: Uint8Array;
  mimeType: string;
  extension: string;
}

function parseCoverDataUrl(dataUrl?: string | null): ParsedCoverImage | null {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+)(?:;charset=[^;,]+)?(;base64)?,([\s\S]+)$/);
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const isBase64 = Boolean(match[2]);
  const payload = match[3];

  let ext = 'png';
  if (rawMime.includes('jpeg') || rawMime.includes('jpg')) ext = 'jpg';
  else if (rawMime.includes('svg')) ext = 'svg';
  else if (rawMime.includes('webp')) ext = 'webp';

  try {
    if (isBase64) {
      if (typeof atob === 'function') {
        const binary = atob(payload);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        return { bytes, mimeType: rawMime, extension: ext };
      }
      const buf = Buffer.from(payload, 'base64');
      return { bytes: new Uint8Array(buf), mimeType: rawMime, extension: ext };
    }
    const decoded = decodeURIComponent(payload);
    const bytes = new TextEncoder().encode(decoded);
    return { bytes, mimeType: rawMime, extension: ext };
  } catch {
    return null;
  }
}

export async function buildBookEpubUint8Array(
  state: ProjectState,
  coverDataUrl?: string | null
): Promise<Uint8Array> {
  const zip = new JSZip();
  const title = getDisplayBookTitle(state.registry.bookWorkingTitle);
  const subtitle = state.registry.bookSubtitle?.trim() || '';
  const author = getDisplayAuthorName(state.registry.authorName);
  const sortedChapters = [...state.chapters].sort((a, b) => a.order - b.order);
  const parsedCover = parseCoverDataUrl(coverDataUrl);
  const bookUid = `urn:uuid:${getBookFileSlug(title)}-${Date.now()}`;

  // 1. mimetype MUST be first and uncompressed per EPUB OCF specification
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  // 2. META-INF/container.xml
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  // 3. CSS
  zip.file(
    'OEBPS/styles.css',
    `body {
  font-family: Georgia, "Times New Roman", serif;
  line-height: 1.7;
  color: #181715;
  margin: 1.5em auto;
  max-width: 38em;
  padding: 0 1em;
}
h1, h2 {
  font-weight: normal;
  line-height: 1.25;
  color: #141413;
}
.title-page {
  text-align: center;
  margin-top: 15%;
}
.book-title {
  font-size: 2.1em;
  margin-bottom: 0.35em;
}
.book-subtitle {
  font-size: 1.15em;
  font-style: italic;
  color: #5C5953;
  margin-bottom: 1.4em;
}
.book-author {
  font-size: 1.05em;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #A9583E;
}
.chapter-kicker {
  font-size: 0.8em;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #A9583E;
  margin-bottom: 0.4em;
}
.chapter-summary {
  font-style: italic;
  color: #5C5953;
  border-bottom: 1px solid #E6DFD8;
  padding-bottom: 0.8em;
  margin-bottom: 1.2em;
}
p {
  margin: 0 0 1em 0;
  text-align: left;
}
.cover-wrap {
  text-align: center;
  margin: 0;
  padding: 0;
}
.cover-wrap img {
  max-width: 100%;
  max-height: 95vh;
  height: auto;
}`
  );

  const manifestItems: string[] = [
    `<item id="css" href="styles.css" media-type="text/css"/>`,
    `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`,
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="titlepage" href="titlepage.xhtml" media-type="application/xhtml+xml"/>`,
  ];
  const spineRefs: string[] = [];

  if (parsedCover) {
    const coverAssetName = `images/cover.${parsedCover.extension}`;
    zip.file(`OEBPS/${coverAssetName}`, parsedCover.bytes);
    manifestItems.push(
      `<item id="cover-image" href="${coverAssetName}" media-type="${parsedCover.mimeType}" properties="cover-image"/>`,
      `<item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml"/>`
    );
    zip.file(
      'OEBPS/cover.xhtml',
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="it" xml:lang="it">
<head>
  <title>Copertina — ${escapeXml(title)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body class="cover-wrap">
  <img src="${coverAssetName}" alt="Copertina di ${escapeXml(title)}"/>
</body>
</html>`
    );
    spineRefs.push(`<itemref idref="cover-page"/>`);
  }

  // Frontespizio
  const purposeNote =
    state.registry.bookMeaning?.trim() ||
    state.registry.bookConcept?.trim() ||
    '';
  zip.file(
    'OEBPS/titlepage.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="it" xml:lang="it">
<head>
  <title>${escapeXml(title)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <div class="title-page">
    <h1 class="book-title">${escapeXml(title)}</h1>
    ${subtitle ? `<p class="book-subtitle">${escapeXml(subtitle)}</p>` : ''}
    <p class="book-author">${escapeXml(author)}</p>
    ${
      purposeNote
        ? `<p style="margin-top:2.2em;font-style:italic;color:#5C5953;">${escapeXml(purposeNote)}</p>`
        : ''
    }
  </div>
</body>
</html>`
  );
  spineRefs.push(`<itemref idref="titlepage"/>`);

  interface TocChapterEntry {
    id: string;
    href: string;
    label: string;
  }
  const tocEntries: TocChapterEntry[] = [
    { id: 'titlepage', href: 'titlepage.xhtml', label: 'Frontespizio' },
  ];

  if (sortedChapters.length > 0) {
    sortedChapters.forEach((chap, idx) => {
      const id = `chap-${idx + 1}`;
      const href = `chapter-${String(idx + 1).padStart(2, '0')}.xhtml`;
      const paragraphs = splitParagraphs(chap.content || '');
      const bodyHtml =
        paragraphs.length > 0
          ? paragraphs.map((p) => `  <p>${escapeXml(p)}</p>`).join('\n')
          : '  <p><em>Capitolo in preparazione.</em></p>';
      const notesHtml =
        chap.missingDetails && chap.missingDetails.length > 0
          ? `<div style="margin-top:1.5em;padding:0.9em;border:1px solid #E8A55A;background:#FFF9F2;font-size:0.9em;">
  <strong>Dettagli da chiarire con l’autore:</strong>
  <ul>${chap.missingDetails.map((d) => `<li>${escapeXml(d)}</li>`).join('')}</ul>
</div>`
          : '';

      zip.file(
        `OEBPS/${href}`,
        `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="it" xml:lang="it">
<head>
  <title>${escapeXml(chap.title)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <p class="chapter-kicker">Capitolo ${chap.order}</p>
  <h1>${escapeXml(chap.title)}</h1>
  ${chap.summary ? `<p class="chapter-summary">${escapeXml(chap.summary)}</p>` : ''}
${bodyHtml}
${notesHtml}
</body>
</html>`
      );
      manifestItems.push(
        `<item id="${id}" href="${href}" media-type="application/xhtml+xml"/>`
      );
      spineRefs.push(`<itemref idref="${id}"/>`);
      tocEntries.push({
        id,
        href,
        label: `Capitolo ${chap.order}: ${chap.title}`,
      });
    });
  } else {
    const href = 'chapter-01.xhtml';
    const ideasHtml =
      state.ideas.length > 0
        ? state.ideas
            .map(
              (idea) =>
                `  <h2>${escapeXml(idea.title)}</h2>\n  <p>${escapeXml(idea.content)}</p>`
            )
            .join('\n')
        : '  <p>Nessun appunto o capitolo scritto ancora.</p>';
    zip.file(
      `OEBPS/${href}`,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="it" xml:lang="it">
<head>
  <title>Appunti e Ricordi</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <h1>Appunti e Ricordi Raccolti</h1>
${ideasHtml}
</body>
</html>`
    );
    manifestItems.push(
      `<item id="chap-1" href="${href}" media-type="application/xhtml+xml"/>`
    );
    spineRefs.push(`<itemref idref="chap-1"/>`);
    tocEntries.push({ id: 'chap-1', href, label: 'Appunti e Ricordi' });
  }

  // nav.xhtml
  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="it" xml:lang="it">
<head>
  <title>Indice — ${escapeXml(title)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Indice</h1>
    <ol>
      ${tocEntries
        .map((e) => `<li><a href="${e.href}">${escapeXml(e.label)}</a></li>`)
        .join('\n      ')}
    </ol>
  </nav>
</body>
</html>`
  );

  // toc.ncx
  zip.file(
    'OEBPS/toc.ncx',
    `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${escapeXml(bookUid)}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${escapeXml(title)}</text></docTitle>
  <navMap>
    ${tocEntries
      .map(
        (e, i) => `<navPoint id="navPoint-${i + 1}" playOrder="${i + 1}">
      <navLabel><text>${escapeXml(e.label)}</text></navLabel>
      <content src="${e.href}"/>
    </navPoint>`
      )
      .join('\n    ')}
  </navMap>
</ncx>`
  );

  // content.opf
  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="BookId" xml:lang="it">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="BookId">${escapeXml(bookUid)}</dc:identifier>
    <dc:title>${escapeXml(title)}</dc:title>
    <dc:creator>${escapeXml(author)}</dc:creator>
    <dc:language>it</dc:language>
    ${purposeNote ? `<dc:description>${escapeXml(purposeNote)}</dc:description>` : ''}
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')}</meta>
    ${parsedCover ? '<meta name="cover" content="cover-image"/>' : ''}
  </metadata>
  <manifest>
    ${manifestItems.join('\n    ')}
  </manifest>
  <spine toc="ncx">
    ${spineRefs.join('\n    ')}
  </spine>
</package>`
  );

  return zip.generateAsync({
    type: 'uint8array',
    mimeType: 'application/epub+zip',
    compression: 'DEFLATE',
  });
}

export async function buildBookEpubBlob(
  state: ProjectState,
  coverDataUrl?: string | null
): Promise<Blob> {
  const bytes = await buildBookEpubUint8Array(state, coverDataUrl);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/epub+zip' });
}

function wParagraph(
  text: string,
  options?: {
    style?: string;
    bold?: boolean;
    italic?: boolean;
    align?: 'left' | 'center';
    pageBreakBefore?: boolean;
    spaceAfter?: number;
  }
): string {
  const pProps: string[] = [];
  if (options?.style) pProps.push(`<w:pStyle w:val="${options.style}"/>`);
  if (options?.align) pProps.push(`<w:jc w:val="${options.align}"/>`);
  if (options?.pageBreakBefore) pProps.push('<w:pageBreakBefore/>');
  if (typeof options?.spaceAfter === 'number') {
    pProps.push(`<w:spacing w:after="${options.spaceAfter}"/>`);
  }

  const rProps: string[] = [];
  if (options?.bold) rProps.push('<w:b/>');
  if (options?.italic) rProps.push('<w:i/>');

  const pPrXml = pProps.length > 0 ? `<w:pPr>${pProps.join('')}</w:pPr>` : '';
  const rPrXml = rProps.length > 0 ? `<w:rPr>${rProps.join('')}</w:rPr>` : '';

  return `<w:p>${pPrXml}<w:r>${rPrXml}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

export async function buildBookDocxUint8Array(
  state: ProjectState
): Promise<Uint8Array> {
  const zip = new JSZip();
  const title = getDisplayBookTitle(state.registry.bookWorkingTitle);
  const subtitle = state.registry.bookSubtitle?.trim() || '';
  const author = getDisplayAuthorName(state.registry.authorName);
  const sortedChapters = [...state.chapters].sort((a, b) => a.order - b.order);

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
  );

  zip.file(
    'word/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/>
        <w:sz w:val="24"/>
        <w:lang w:val="it-IT"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:pPr><w:spacing w:after="160" w:line="320" w:lineRule="auto"/></w:pPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/>
    <w:pPr><w:jc w:val="center"/><w:spacing w:before="1200" w:after="200"/></w:pPr>
    <w:rPr><w:sz w:val="52"/><w:b/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Subtitle">
    <w:name w:val="Subtitle"/>
    <w:pPr><w:jc w:val="center"/><w:spacing w:after="240"/></w:pPr>
    <w:rPr><w:sz w:val="28"/><w:i/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:pPr><w:spacing w:before="360" w:after="160"/><w:keepNext/></w:pPr>
    <w:rPr><w:sz w:val="36"/><w:b/></w:rPr>
  </w:style>
</w:styles>`
  );

  const paragraphs: string[] = [
    wParagraph(title, { style: 'Title', bold: true, align: 'center' }),
  ];
  if (subtitle) {
    paragraphs.push(
      wParagraph(subtitle, { style: 'Subtitle', italic: true, align: 'center' })
    );
  }
  paragraphs.push(
    wParagraph(`Di ${author}`, { align: 'center', spaceAfter: 360 })
  );

  const purpose =
    state.registry.bookMeaning?.trim() ||
    state.registry.bookConcept?.trim() ||
    '';
  if (purpose) {
    paragraphs.push(wParagraph(purpose, { italic: true, align: 'center', spaceAfter: 360 }));
  }

  if (sortedChapters.length > 0) {
    sortedChapters.forEach((chap, idx) => {
      paragraphs.push(
        wParagraph(`Capitolo ${chap.order}: ${chap.title}`, {
          style: 'Heading1',
          bold: true,
          pageBreakBefore: idx === 0 || sortedChapters.length > 1,
        })
      );
      if (chap.summary) {
        paragraphs.push(wParagraph(chap.summary, { italic: true, spaceAfter: 200 }));
      }
      const bodyParas = splitParagraphs(chap.content || '');
      if (bodyParas.length > 0) {
        bodyParas.forEach((p) => paragraphs.push(wParagraph(p)));
      } else {
        paragraphs.push(wParagraph('Capitolo ancora in preparazione.', { italic: true }));
      }
      if (chap.missingDetails && chap.missingDetails.length > 0) {
        paragraphs.push(
          wParagraph(
            `Dettagli da chiarire: ${chap.missingDetails.join(' · ')}`,
            { italic: true }
          )
        );
      }
    });
  } else if (state.ideas.length > 0) {
    paragraphs.push(
      wParagraph('Appunti e Ricordi Raccolti', {
        style: 'Heading1',
        bold: true,
        pageBreakBefore: true,
      })
    );
    state.ideas.forEach((idea) => {
      paragraphs.push(wParagraph(idea.title, { bold: true }));
      paragraphs.push(wParagraph(idea.content));
    });
  } else {
    paragraphs.push(
      wParagraph('Il tuo libro è pronto per essere scritto. Aggiungi ricordi o capitoli dall’app.', {
        italic: true,
        pageBreakBefore: true,
      })
    );
  }

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphs.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`
  );

  return zip.generateAsync({
    type: 'uint8array',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    compression: 'DEFLATE',
  });
}

export async function buildBookDocxBlob(state: ProjectState): Promise<Blob> {
  const bytes = await buildBookDocxUint8Array(state);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
