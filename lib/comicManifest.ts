import {
  COMIC_MIN_PRINT_PAGES,
  estimateComicPrintPages,
  getComicPagePixelDpi,
  getComicPagePrintFileName,
  normalizeComicImageExtension,
  normalizeComicPages,
  normalizeComicSpec,
  type ComicImageExtension,
  type ComicPage,
  type ComicSpec,
} from './comicModel';

export const KDP_MANIFEST_SCHEMA = 'kdp-manifest.v1';
export const KDP_MANIFEST_FILE_NAME = 'kdp-manifest.v1.json';
export const KDP_PAGE_WIDTH_MM = 155.575;
export const KDP_PAGE_HEIGHT_MM = 234.95;

export interface ComicManifestRegistry {
  workType: 'libro' | 'fumetto';
  bookWorkingTitle: string;
  bookSubtitle: string;
  authorName: string;
  seriesName: string;
  volumeNumber: number;
  comicSpec: ComicSpec;
}

export interface ComicManifestChapter {
  id: string;
  order: number;
  title: string;
  summary: string;
}

export interface KdpManifestPage {
  id: string;
  episodeId: string;
  episodeOrder: number;
  pageOrder: number;
  title: string;
  image: string;
  imageExtension: ComicImageExtension;
  imageWidthPx: number;
  imageHeightPx: number;
  imageSha256: string;
  balloons: ComicPage['balloons'];
  captions: ComicPage['captions'];
  sfx: ComicPage['sfx'];
}

export interface KdpManifestEpisode {
  id: string;
  order: number;
  title: string;
  summary: string;
  pageCount: number;
}

export interface KdpManifestChecks {
  pageCount: number;
  printPageCount: number;
  evenPageCount: boolean;
  meetsMinPrintPages: boolean;
  missingImages: string[];
  warnings: string[];
}

export interface KdpComicManifest {
  schema: typeof KDP_MANIFEST_SCHEMA;
  workType: 'fumetto';
  generatedAt: string;
  spec: {
    trimSize: ComicSpec['trimSize'];
    pageWidthMm: number;
    pageHeightMm: number;
    bleedMm: number;
    dpi: number;
    readingDirection: ComicSpec['readingDirection'];
    colorMode: ComicSpec['colorMode'];
    minPrintPages: number;
  };
  metadata: {
    title: string;
    subtitle: string;
    author: string;
    seriesName: string;
    volumeNumber: number;
    language: string;
  };
  episodes: KdpManifestEpisode[];
  pages: KdpManifestPage[];
  cover: {
    title: string;
    author: string;
    seriesName: string;
    volumeNumber: number;
  };
  checks: KdpManifestChecks;
}

export interface BuildKdpComicManifestOptions {
  registry: ComicManifestRegistry;
  chapters: ComicManifestChapter[];
  pages: ComicPage[];
  generatedAt?: string;
  language?: string;
  imageExtensions?: Record<string, ComicImageExtension | string>;
}

const FALLBACK_TITLE = 'Nuovo Fumetto';
const FALLBACK_AUTHOR = 'Autore';

function asTitle(value: string, fallback: string): string {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (clean && clean !== 'Nuovo Libro') return clean;
  return fallback;
}

export function buildKdpComicManifest(
  options: BuildKdpComicManifestOptions
): KdpComicManifest {
  const { registry } = options;
  const spec = normalizeComicSpec(registry.comicSpec);
  const chapters = [...options.chapters].sort((a, b) => a.order - b.order);
  const chapterById = new Map(chapters.map((chapter) => [chapter.id, chapter]));
  const normalizedPages = normalizeComicPages(options.pages);

  const ordered = normalizedPages
    .map((page) => {
      const chapter = chapterById.get(page.chapterId);
      return { page, chapter };
    })
    .sort((a, b) => {
      const orderA = a.chapter?.order ?? Number.MAX_SAFE_INTEGER;
      const orderB = b.chapter?.order ?? Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) return orderA - orderB;
      if (a.page.chapterId !== b.page.chapterId) {
        return a.page.chapterId.localeCompare(b.page.chapterId);
      }
      return a.page.order - b.page.order;
    });

  const warnings: string[] = [];
  const usedImages = new Map<string, string>();
  const manifestPages: KdpManifestPage[] = ordered.map(({ page, chapter }) => {
    const episodeOrder = chapter?.order ?? 9999;
    const imageExtension = normalizeComicImageExtension(
      options.imageExtensions?.[page.id]
    );
    const image = getComicPagePrintFileName(episodeOrder, page.order, imageExtension);
    if (usedImages.has(image)) {
      warnings.push(
        `La tavola «${page.title || page.id}» ha lo stesso nome file di un'altra tavola (${image}).`
      );
    }
    usedImages.set(image, page.id);
    if (!chapter) {
      warnings.push(
        `La tavola «${page.title || page.id}» non appartiene a nessun episodio esistente.`
      );
    }
    return {
      id: page.id,
      episodeId: page.chapterId,
      episodeOrder,
      pageOrder: page.order,
      title: page.title,
      image,
      imageExtension,
      imageWidthPx: page.imageWidthPx,
      imageHeightPx: page.imageHeightPx,
      imageSha256: page.imageSha256,
      balloons: page.balloons,
      captions: page.captions,
      sfx: page.sfx,
    };
  });

  const missingImages = manifestPages
    .filter((page) => !page.imageWidthPx || !page.imageHeightPx)
    .map((page) => page.id);
  if (missingImages.length) {
    warnings.push(
      missingImages.length === 1
        ? 'Una tavola non ha ancora un\'immagine.'
        : `${missingImages.length} tavole non hanno ancora un'immagine.`
    );
  }

  const lowDpi = manifestPages.filter((page) => {
    if (!page.imageWidthPx || !page.imageHeightPx) return false;
    return getComicPagePixelDpi(page) < 300;
  });
  if (lowDpi.length) {
    warnings.push(
      lowDpi.length === 1
        ? 'Una tavola è sotto i 300 DPI per il formato 6×9.'
        : `${lowDpi.length} tavole sono sotto i 300 DPI per il formato 6×9.`
    );
  }

  const episodes: KdpManifestEpisode[] = chapters.map((chapter) => ({
    id: chapter.id,
    order: chapter.order,
    title: chapter.title,
    summary: chapter.summary,
    pageCount: manifestPages.filter((page) => page.episodeId === chapter.id).length,
  }));

  const pageCount = manifestPages.length;
  const printPageCount = estimateComicPrintPages(pageCount);
  const title = asTitle(registry.bookWorkingTitle, FALLBACK_TITLE);
  const author = asTitle(registry.authorName, FALLBACK_AUTHOR);

  return {
    schema: KDP_MANIFEST_SCHEMA,
    workType: 'fumetto',
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    spec: {
      trimSize: spec.trimSize,
      pageWidthMm: KDP_PAGE_WIDTH_MM,
      pageHeightMm: KDP_PAGE_HEIGHT_MM,
      bleedMm: spec.bleedMm,
      dpi: spec.dpi,
      readingDirection: spec.readingDirection,
      colorMode: spec.colorMode,
      minPrintPages: COMIC_MIN_PRINT_PAGES,
    },
    metadata: {
      title,
      subtitle: registry.bookSubtitle.trim(),
      author,
      seriesName: registry.seriesName.trim(),
      volumeNumber: Math.max(1, Math.round(registry.volumeNumber)),
      language: options.language ?? 'it',
    },
    episodes,
    pages: manifestPages,
    cover: {
      title,
      author,
      seriesName: registry.seriesName.trim(),
      volumeNumber: Math.max(1, Math.round(registry.volumeNumber)),
    },
    checks: {
      pageCount,
      printPageCount,
      evenPageCount: printPageCount % 2 === 0,
      meetsMinPrintPages: printPageCount >= COMIC_MIN_PRINT_PAGES,
      missingImages,
      warnings,
    },
  };
}

export function serializeKdpComicManifest(manifest: KdpComicManifest): string {
  return JSON.stringify(manifest, null, 2) + '\n';
}

export function validateKdpComicManifest(value: unknown): string[] {
  const problems: string[] = [];
  if (!value || typeof value !== 'object') return ['Il manifest non è un oggetto JSON.'];
  const manifest = value as Partial<KdpComicManifest>;
  if (manifest.schema !== KDP_MANIFEST_SCHEMA) {
    problems.push(`Schema mancante o diverso da ${KDP_MANIFEST_SCHEMA}.`);
  }
  if (manifest.workType !== 'fumetto') {
    problems.push('Il manifest non è di tipo fumetto.');
  }
  if (!manifest.spec || typeof manifest.spec !== 'object') {
    problems.push('Manca la specifica di stampa.');
  }
  if (!manifest.metadata || typeof manifest.metadata !== 'object') {
    problems.push('Mancano i metadati.');
  }
  const pages = Array.isArray(manifest.pages) ? manifest.pages : [];
  if (!pages.length) problems.push('Il manifest non contiene tavole.');

  const images = new Set<string>();
  for (const page of pages) {
    if (!page || typeof page !== 'object') {
      problems.push('Una tavola non è valida.');
      continue;
    }
    if (!page.id || !page.episodeId) {
      problems.push('Una tavola non ha identificativo o episodio.');
    }
    if (!page.image || !page.image.startsWith('pages/')) {
      problems.push(`La tavola ${page.id || '?'} non ha un percorso immagine valido.`);
    }
    if (images.has(page.image)) {
      problems.push(`Percorso immagine ripetuto: ${page.image}.`);
    }
    images.add(page.image);
    if (!(page.imageWidthPx > 0) || !(page.imageHeightPx > 0)) {
      problems.push(`La tavola ${page.id || '?'} non ha dimensioni immagine valide.`);
    }
    for (const balloon of page.balloons ?? []) {
      if (!balloon.text.trim()) {
        problems.push(`Un balloon della tavola ${page.id || '?'} non ha testo.`);
      }
    }
  }

  if (manifest.checks && manifest.checks.printPageCount < COMIC_MIN_PRINT_PAGES) {
    problems.push(`Il volume ha meno di ${COMIC_MIN_PRINT_PAGES} pagine di stampa.`);
  }

  return problems;
}
