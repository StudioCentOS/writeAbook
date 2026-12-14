import JSZip from 'jszip';
import { loadComicPageAsset } from './comicAssetStorage';
import {
  KDP_MANIFEST_FILE_NAME,
  buildKdpComicManifest,
  serializeKdpComicManifest,
  validateKdpComicManifest,
  type ComicManifestChapter,
  type ComicManifestRegistry,
  type KdpComicManifest,
} from './comicManifest';
import type { ComicImageExtension } from './comicModel';
import type { ProjectState } from './editorial';

export const COMIC_PACKAGE_README_FILE_NAME = 'LEGGIMI.txt';

export interface ComicExportImage {
  mimeType: string;
  dataUrl: string;
}

export type ComicImageLoader = (
  bookId: string,
  pageId: string
) => Promise<ComicExportImage | null>;

export interface BuildComicPrintPackageOptions {
  state: ProjectState;
  loadImage?: ComicImageLoader;
  generatedAt?: string;
  language?: string;
}

export interface ComicPrintPackage {
  bytes: Uint8Array;
  manifest: KdpComicManifest;
  missingPageIds: string[];
  problems: string[];
}

const MIME_EXTENSIONS: Record<string, ComicImageExtension> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
};

export function getComicExportExtension(mimeType: string): ComicImageExtension {
  if (typeof mimeType !== 'string') return 'png';
  return MIME_EXTENSIONS[mimeType.trim().toLowerCase()] ?? 'png';
}

export function decodeBase64ToBytes(base64: string): Uint8Array {
  const payload = base64.replace(/\s+/g, '');
  if (!payload) return new Uint8Array(0);
  if (typeof atob === 'function') {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  const buffer = Buffer.from(payload, 'base64');
  return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
}

export function parseComicImageDataUrl(
  dataUrl: string
): { mimeType: string; bytes: Uint8Array } | null {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(
    /^data:(image\/[a-zA-Z0-9.+-]+)(?:;charset=[^;,]+)?;base64,([\s\S]+)$/
  );
  if (!match) return null;
  const bytes = decodeBase64ToBytes(match[2]);
  if (bytes.length === 0) return null;
  return { mimeType: match[1].toLowerCase(), bytes };
}

function manifestChaptersFromState(state: ProjectState): ComicManifestChapter[] {
  return [...state.chapters]
    .sort((a, b) => a.order - b.order)
    .map((chapter) => ({
      id: chapter.id,
      order: chapter.order,
      title: chapter.title,
      summary: chapter.summary,
    }));
}

function manifestRegistryFromState(state: ProjectState): ComicManifestRegistry {
  const registry = state.registry;
  return {
    workType: registry.workType === 'fumetto' ? 'fumetto' : 'libro',
    bookWorkingTitle: registry.bookWorkingTitle,
    bookSubtitle: registry.bookSubtitle,
    authorName: registry.authorName,
    seriesName: registry.seriesName,
    volumeNumber: registry.volumeNumber,
    comicSpec: registry.comicSpec,
  };
}

function buildPackageReadme(
  manifest: KdpComicManifest,
  missingPageIds: string[],
  problems: string[]
): string {
  const lines: string[] = [
    'PACCHETTO DI STAMPA FUMETTO',
    '',
    'Titolo: ' + manifest.metadata.title,
    'Autore: ' + manifest.metadata.author,
    'Formato: ' + manifest.spec.trimSize + ' (' + manifest.spec.pageWidthMm.toFixed(3) + ' × ' + manifest.spec.pageHeightMm.toFixed(3) + ' mm)',
    'DPI consigliati: ' + manifest.spec.dpi,
    'Colore: ' + (manifest.spec.colorMode === 'colore' ? 'Colore' : 'Bianco e nero'),
    'Lettura: ' + (manifest.spec.readingDirection === 'rtl' ? 'Da destra a sinistra' : 'Da sinistra a destra'),
    '',
    'Tavole: ' + manifest.checks.pageCount,
    'Pagine di stampa: ' + manifest.checks.printPageCount,
    'Minimo KDP: ' + manifest.spec.minPrintPages,
    '',
    'File del pacchetto',
    '- ' + KDP_MANIFEST_FILE_NAME + ': dati di stampa letti dal costruttore Rust.',
    '- pages/: una immagine per tavola, nell’ordine di stampa.',
    '',
  ];

  if (manifest.episodes.length > 0) {
    lines.push('Episodi');
    for (const episode of manifest.episodes) {
      lines.push(
        '- ' + episode.order + '. ' + episode.title + ' (' + episode.pageCount + ' tavole)'
      );
    }
    lines.push('');
  }

  if (manifest.checks.warnings.length > 0) {
    lines.push('Avvisi');
    for (const warning of manifest.checks.warnings) {
      lines.push('- ' + warning);
    }
    lines.push('');
  }

  if (missingPageIds.length > 0) {
    lines.push('Tavole senza immagine nel pacchetto');
    for (const pageId of missingPageIds) {
      lines.push('- ' + pageId);
    }
    lines.push('');
  }

  if (problems.length > 0) {
    lines.push('Problemi bloccanti');
    for (const problem of problems) {
      lines.push('- ' + problem);
    }
    lines.push('');
  }

  lines.push('Le immagini restano nel browser e non vengono caricate su Firestore.');
  lines.push('');
  return lines.join('\n');
}

export async function buildComicPrintPackage(
  options: BuildComicPrintPackageOptions
): Promise<ComicPrintPackage> {
  const { state } = options;
  const bookId = state.id;
  const loader: ComicImageLoader = options.loadImage ?? loadComicPageAsset;
  const missingPageIds: string[] = [];
  const imageExtensions: Record<string, ComicImageExtension> = {};
  const imagesByPageId = new Map<string, { bytes: Uint8Array; extension: ComicImageExtension }>();

  for (const page of state.pages) {
    let image: ComicExportImage | null = null;
    try {
      image = await loader(bookId, page.id);
    } catch {
      image = null;
    }
    const parsed = image ? parseComicImageDataUrl(image.dataUrl) : null;
    if (!parsed) {
      missingPageIds.push(page.id);
      continue;
    }
    const extension = getComicExportExtension(parsed.mimeType);
    imageExtensions[page.id] = extension;
    imagesByPageId.set(page.id, { bytes: parsed.bytes, extension });
  }

  const manifest = buildKdpComicManifest({
    registry: manifestRegistryFromState(state),
    chapters: manifestChaptersFromState(state),
    pages: state.pages.map((page) =>
      missingPageIds.includes(page.id)
        ? { ...page, imageWidthPx: 0, imageHeightPx: 0 }
        : page
    ),
    generatedAt: options.generatedAt,
    language: options.language,
    imageExtensions,
  });

  const problems = validateKdpComicManifest(manifest);

  const zip = new JSZip();
  zip.file(KDP_MANIFEST_FILE_NAME, serializeKdpComicManifest(manifest));

  for (const page of manifest.pages) {
    const image = imagesByPageId.get(page.id);
    if (!image) continue;
    zip.file(page.image, image.bytes);
  }

  zip.file(
    COMIC_PACKAGE_README_FILE_NAME,
    buildPackageReadme(manifest, missingPageIds, problems)
  );

  const bytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
  });

  return { bytes, manifest, missingPageIds, problems };
}

export async function buildComicPrintPackageBlob(
  options: BuildComicPrintPackageOptions
): Promise<Blob> {
  const result = await buildComicPrintPackage(options);
  const copy = new Uint8Array(result.bytes.byteLength);
  copy.set(result.bytes);
  return new Blob([copy.buffer], { type: 'application/zip' });
}

export function getComicPackageFileName(title: string, volumeNumber: number): string {
  const clean = (typeof title === 'string' ? title : '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 60);
  const volume = Math.max(1, Math.round(Number(volumeNumber) || 1));
  return (clean || 'fumetto') + '-volume-' + volume + '-stampa.zip';
}
