export type WorkType = 'libro' | 'fumetto';

export type ComicPageStatus = 'bozza' | 'pronta' | 'approvata';
export type ComicBalloonStyle = 'parlato' | 'pensiero' | 'urlo' | 'didascalia';
export type ComicBalloonTail = 'nessuna' | 'sinistra' | 'destra' | 'basso';
export type ComicCaptionPosition = 'alto' | 'basso';

export const COMIC_PAGE_STATUS_LABELS: Record<ComicPageStatus, string> = {
  bozza: 'Bozza',
  pronta: 'Pronta',
  approvata: 'Approvata',
};

export const WORK_TYPE_LABELS: Record<WorkType, string> = {
  libro: 'Libro',
  fumetto: 'Fumetto / Manga',
};

export const COMIC_TRIM_LABELS = {
  '6x9': '6" × 9" con bleed (15,57 × 23,49 cm)',
} as const;

export type ComicTrimSize = keyof typeof COMIC_TRIM_LABELS;

export const COMIC_TARGET_WIDTH_PX = 1838;
export const COMIC_TARGET_HEIGHT_PX = 2775;
export const COMIC_MIN_PRINT_PAGES = 24;
export const COMIC_MAX_BALLOONS_PER_PAGE = 40;
export const COMIC_MAX_CAPTIONS_PER_PAGE = 10;
export const COMIC_MAX_SFX_PER_PAGE = 20;
export const COMIC_MAX_TEXT_LENGTH = 600;
export const COMIC_SAFE_MARGIN_MM = 12.7;

export interface ComicSpec {
  trimSize: ComicTrimSize;
  bleedMm: number;
  dpi: number;
  readingDirection: 'ltr' | 'rtl';
  colorMode: 'colore' | 'bianco_nero';
  volumeNumber: number;
  pagesPerEpisode: number;
}

export const DEFAULT_COMIC_SPEC: ComicSpec = {
  trimSize: '6x9',
  bleedMm: 3.175,
  dpi: 300,
  readingDirection: 'ltr',
  colorMode: 'colore',
  volumeNumber: 1,
  pagesPerEpisode: 16,
};

export interface ComicBalloon {
  id: string;
  speaker: string;
  text: string;
  /** Center of the balloon, 0..1 of page width and height. */
  x: number;
  y: number;
  /** Balloon box as a fraction of page width and height. */
  width: number;
  height: number;
  style: ComicBalloonStyle;
  tail: ComicBalloonTail;
}

export interface ComicCaption {
  id: string;
  text: string;
  position: ComicCaptionPosition;
}

export interface ComicSfx {
  id: string;
  text: string;
  x: number;
  y: number;
  rotation: number;
}

export interface ComicPage {
  id: string;
  bookId: string;
  ownerId: string;
  chapterId: string;
  order: number;
  title: string;
  imageAssetId: string;
  imageWidthPx: number;
  imageHeightPx: number;
  imageSha256: string;
  status: ComicPageStatus;
  balloons: ComicBalloon[];
  captions: ComicCaption[];
  sfx: ComicSfx[];
  createdAt: string;
  updatedAt: string;
}

export interface ComicPageReadiness {
  ready: boolean;
  blocking: string[];
  warnings: string[];
}

export interface ComicPageDraft {
  bookId: string;
  ownerId: string;
  chapterId: string;
  order: number;
  title?: string;
  nowIso?: string;
}

export function getWorkType(value: unknown): WorkType {
  return value === 'fumetto' ? 'fumetto' : 'libro';
}

export function normalizeComicSpec(raw: unknown): ComicSpec {
  const value = raw && typeof raw === 'object' ? (raw as Partial<ComicSpec>) : {};
  const trimSize: ComicTrimSize = value.trimSize === '6x9' ? '6x9' : DEFAULT_COMIC_SPEC.trimSize;
  return {
    trimSize,
    bleedMm: clampNumber(value.bleedMm, 0, 10, DEFAULT_COMIC_SPEC.bleedMm),
    dpi: Math.round(clampNumber(value.dpi, 72, 600, DEFAULT_COMIC_SPEC.dpi)),
    readingDirection: value.readingDirection === 'rtl' ? 'rtl' : 'ltr',
    colorMode: value.colorMode === 'bianco_nero' ? 'bianco_nero' : 'colore',
    volumeNumber: Math.round(clampNumber(value.volumeNumber, 1, 99, DEFAULT_COMIC_SPEC.volumeNumber)),
    pagesPerEpisode: Math.round(
      clampNumber(value.pagesPerEpisode, 1, 200, DEFAULT_COMIC_SPEC.pagesPerEpisode)
    ),
  };
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

export function clampUnit(value: unknown, fallback = 0.5): number {
  return clampNumber(value, 0, 1, fallback);
}

export function clampText(value: unknown, maxLength = COMIC_MAX_TEXT_LENGTH): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

export function createComicId(prefix: string): string {
  const suffix =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${suffix}`.slice(0, 128);
}

export function createEmptyComicPage(draft: ComicPageDraft): ComicPage {
  const now = draft.nowIso ?? new Date().toISOString();
  return {
    id: createComicId('page'),
    bookId: draft.bookId,
    ownerId: draft.ownerId,
    chapterId: draft.chapterId,
    order: Math.max(1, Math.round(draft.order)),
    title: clampText(draft.title, 200),
    imageAssetId: '',
    imageWidthPx: 0,
    imageHeightPx: 0,
    imageSha256: '',
    status: 'bozza',
    balloons: [],
    captions: [],
    sfx: [],
    createdAt: now,
    updatedAt: now,
  };
}

function normalizeBalloon(raw: unknown): ComicBalloon | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Partial<ComicBalloon>;
  const text = clampText(value.text);
  if (!text) return null;
  return {
    id: typeof value.id === 'string' && value.id.trim() ? value.id.slice(0, 128) : createComicId('balloon'),
    speaker: clampText(value.speaker, 80),
    text,
    x: clampUnit(value.x),
    y: clampUnit(value.y),
    width: clampNumber(value.width, 0.05, 0.9, 0.3),
    height: clampNumber(value.height, 0.03, 0.6, 0.12),
    style:
      value.style === 'pensiero' || value.style === 'urlo' || value.style === 'didascalia'
        ? value.style
        : 'parlato',
    tail:
      value.tail === 'sinistra' || value.tail === 'destra' || value.tail === 'basso'
        ? value.tail
        : 'nessuna',
  };
}

function normalizeCaption(raw: unknown): ComicCaption | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Partial<ComicCaption>;
  const text = clampText(value.text, 300);
  if (!text) return null;
  return {
    id: typeof value.id === 'string' && value.id.trim() ? value.id.slice(0, 128) : createComicId('caption'),
    text,
    position: value.position === 'basso' ? 'basso' : 'alto',
  };
}

function normalizeSfx(raw: unknown): ComicSfx | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Partial<ComicSfx>;
  const text = clampText(value.text, 80);
  if (!text) return null;
  return {
    id: typeof value.id === 'string' && value.id.trim() ? value.id.slice(0, 128) : createComicId('sfx'),
    text,
    x: clampUnit(value.x),
    y: clampUnit(value.y),
    rotation: clampNumber(value.rotation, -45, 45, 0),
  };
}

export function normalizeComicPage(raw: unknown): ComicPage | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Partial<ComicPage>;
  if (typeof value.id !== 'string' || !value.id.trim()) return null;
  if (typeof value.chapterId !== 'string' || !value.chapterId.trim()) return null;
  if (typeof value.bookId !== 'string' || !value.bookId.trim()) return null;
  if (typeof value.ownerId !== 'string' || !value.ownerId.trim()) return null;

  const now = new Date().toISOString();
  const balloons = Array.isArray(value.balloons)
    ? value.balloons
        .map(normalizeBalloon)
        .filter((item): item is ComicBalloon => item !== null)
        .slice(0, COMIC_MAX_BALLOONS_PER_PAGE)
    : [];
  const captions = Array.isArray(value.captions)
    ? value.captions
        .map(normalizeCaption)
        .filter((item): item is ComicCaption => item !== null)
        .slice(0, COMIC_MAX_CAPTIONS_PER_PAGE)
    : [];
  const sfx = Array.isArray(value.sfx)
    ? value.sfx
        .map(normalizeSfx)
        .filter((item): item is ComicSfx => item !== null)
        .slice(0, COMIC_MAX_SFX_PER_PAGE)
    : [];

  return {
    id: value.id.slice(0, 128),
    bookId: value.bookId.slice(0, 128),
    ownerId: value.ownerId.slice(0, 128),
    chapterId: value.chapterId.slice(0, 128),
    order: Math.round(clampNumber(value.order, 1, 500, 1)),
    title: clampText(value.title, 200),
    imageAssetId: clampText(value.imageAssetId, 128),
    imageWidthPx: Math.round(clampNumber(value.imageWidthPx, 0, 30000, 0)),
    imageHeightPx: Math.round(clampNumber(value.imageHeightPx, 0, 30000, 0)),
    imageSha256: typeof value.imageSha256 === 'string' ? value.imageSha256.slice(0, 64) : '',
    status:
      value.status === 'pronta' || value.status === 'approvata' ? value.status : 'bozza',
    balloons,
    captions,
    sfx,
    createdAt: typeof value.createdAt === 'string' && value.createdAt.trim() ? value.createdAt : now,
    updatedAt: typeof value.updatedAt === 'string' && value.updatedAt.trim() ? value.updatedAt : now,
  };
}

export function normalizeComicPages(raw: unknown): ComicPage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(normalizeComicPage)
    .filter((page): page is ComicPage => page !== null)
    .sort(compareComicPages);
}

export function compareComicPages(a: ComicPage, b: ComicPage): number {
  if (a.chapterId === b.chapterId) return a.order - b.order;
  return a.chapterId.localeCompare(b.chapterId);
}

export function sortComicPages(pages: ComicPage[]): ComicPage[] {
  return [...pages].sort(compareComicPages);
}

export function resequenceComicPages(pages: ComicPage[], chapterId: string): ComicPage[] {
  const ordered = pages
    .filter((page) => page.chapterId === chapterId)
    .sort((a, b) => a.order - b.order);
  const nextOrder = new Map(ordered.map((page, index) => [page.id, index + 1]));
  return pages.map((page) =>
    page.chapterId === chapterId
      ? { ...page, order: nextOrder.get(page.id) ?? page.order }
      : page
  );
}

export type ComicImageExtension = 'png' | 'jpg' | 'webp';

const COMIC_IMAGE_EXTENSIONS: readonly ComicImageExtension[] = ['png', 'jpg', 'webp'];

export function normalizeComicImageExtension(value: unknown): ComicImageExtension {
  if (typeof value !== 'string') return 'png';
  const clean = value.trim().toLowerCase();
  if (clean === 'jpeg') return 'jpg';
  return (COMIC_IMAGE_EXTENSIONS as readonly string[]).includes(clean)
    ? (clean as ComicImageExtension)
    : 'png';
}

export function getComicPagePrintFileName(
  chapterOrder: number,
  pageOrder: number,
  extension: ComicImageExtension = 'png'
): string {
  const episode = String(Math.max(1, chapterOrder)).padStart(2, '0');
  const page = String(Math.max(1, pageOrder)).padStart(3, '0');
  return `pages/ep${episode}-p${page}.${normalizeComicImageExtension(extension)}`;
}

export function getComicPagePixelDpi(page: Pick<ComicPage, 'imageWidthPx' | 'imageHeightPx'>): number {
  if (page.imageWidthPx <= 0 || page.imageHeightPx <= 0) return 0;
  const widthDpi = page.imageWidthPx / (155.575 / 25.4);
  const heightDpi = page.imageHeightPx / (234.95 / 25.4);
  return Math.min(widthDpi, heightDpi);
}

export function getComicPageReadiness(page: ComicPage): ComicPageReadiness {
  const blocking: string[] = [];
  const warnings: string[] = [];

  if (!page.imageAssetId) blocking.push('Manca la tavola.');
  if (page.imageWidthPx <= 0 || page.imageHeightPx <= 0) blocking.push('Dimensioni immagine mancanti.');
  if (page.imageAssetId && getComicPagePixelDpi(page) < 300) {
    warnings.push('La tavola è sotto i 300 DPI per il formato 6×9: la stampa può risultare morbida.');
  }
  if (page.balloons.length === 0 && page.captions.length === 0 && page.sfx.length === 0) {
    warnings.push('La pagina non ha dialoghi, didascalie o effetti.');
  }
  for (const balloon of page.balloons) {
    if (!balloon.text.trim()) blocking.push('Un balloon non ha testo.');
    if (balloon.x - balloon.width / 2 < 0 || balloon.x + balloon.width / 2 > 1) {
      warnings.push('Un balloon esce dai bordi orizzontali della pagina.');
    }
    if (balloon.y - balloon.height / 2 < 0 || balloon.y + balloon.height / 2 > 1) {
      warnings.push('Un balloon esce dai bordi verticali della pagina.');
    }
  }
  if (page.status === 'approvata' && blocking.length > 0) {
    warnings.push('La pagina è approvata ma ha dati mancanti.');
  }

  return { ready: blocking.length === 0, blocking, warnings };
}

export function estimateComicPrintPages(pageCount: number, frontMatterPages = 4): number {
  const raw = Math.max(0, pageCount) + Math.max(0, frontMatterPages);
  return Math.max(COMIC_MIN_PRINT_PAGES, Math.ceil(raw / 2) * 2);
}

export function getComicEpisodeLabel(order: number): string {
  return `Episodio ${Math.max(1, Math.round(order))}`;
}
