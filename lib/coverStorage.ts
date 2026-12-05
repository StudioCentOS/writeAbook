import {
  sanitizeCoverSvg,
  type CoverArtStyle,
  type NotebookStudioReport,
} from './editorial';

export interface BespokeCoverAsset {
  bookId: string;
  artStyle: CoverArtStyle;
  artTitle?: string;
  artDirectionNote?: string;
  suggestedSpineTitle?: string;
  backCoverBlurb?: string;
  svgMarkup?: string;
  customImageDataUrl?: string;
  updatedAt: string;
}

const DB_NAME = 'laboratorio_editoriale_assets_v1';
const DB_VERSION = 1;
const STORE_NAME = 'assets';

const memoryFallback = new Map<string, unknown>();

function openAssetDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  if (memoryFallback.has(key)) {
    return (memoryFallback.get(key) as T) ?? null;
  }
  const db = await openAssetDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  memoryFallback.set(key, value);
  const db = await openAssetDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDelete(key: string): Promise<void> {
  memoryFallback.delete(key);
  const db = await openAssetDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function svgMarkupToDataUrl(svgMarkup?: string | null): string | null {
  const clean = sanitizeCoverSvg(svgMarkup || '');
  if (!clean) return null;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(clean)}`;
}

export function resolveCoverArtworkDataUrl(
  asset: BespokeCoverAsset | null | undefined
): string | null {
  if (!asset) return null;
  if (asset.customImageDataUrl && asset.customImageDataUrl.startsWith('data:image/')) {
    return asset.customImageDataUrl;
  }
  return svgMarkupToDataUrl(asset.svgMarkup);
}

export async function loadCoverAssetForBook(
  bookId: string
): Promise<BespokeCoverAsset | null> {
  if (!bookId) return null;
  const saved = await idbGet<BespokeCoverAsset>(`cover_${bookId}`);
  if (!saved) return null;
  return {
    ...saved,
    svgMarkup: saved.svgMarkup ? sanitizeCoverSvg(saved.svgMarkup) : undefined,
  };
}

export async function saveCoverAssetForBook(
  bookId: string,
  asset: BespokeCoverAsset
): Promise<void> {
  if (!bookId) return;
  await idbSet(`cover_${bookId}`, {
    ...asset,
    bookId,
    svgMarkup: asset.svgMarkup ? sanitizeCoverSvg(asset.svgMarkup) : undefined,
    updatedAt: asset.updatedAt || new Date().toISOString(),
  });
}

export async function clearCoverAssetForBook(bookId: string): Promise<void> {
  if (!bookId) return;
  await idbDelete(`cover_${bookId}`);
}

export interface ChapterPhotoAttachment {
  id: string;
  bookId: string;
  chapterId: string;
  title: string;
  caption: string;
  eraOrPlaceHint?: string;
  dataUrl: string;
  createdAt: string;
}

export async function loadStudioReportForBook(
  bookId: string
): Promise<NotebookStudioReport | null> {
  if (!bookId) return null;
  return idbGet<NotebookStudioReport>(`studio_${bookId}`);
}

export async function saveStudioReportForBook(
  bookId: string,
  report: NotebookStudioReport
): Promise<void> {
  if (!bookId) return;
  await idbSet(`studio_${bookId}`, report);
}

export async function loadChapterPhotosForBook(
  bookId: string
): Promise<ChapterPhotoAttachment[]> {
  if (!bookId) return [];
  const list = await idbGet<ChapterPhotoAttachment[]>(`photos_${bookId}`);
  return Array.isArray(list) ? list : [];
}

export async function saveChapterPhotoForBook(
  bookId: string,
  photo: ChapterPhotoAttachment
): Promise<ChapterPhotoAttachment[]> {
  if (!bookId) return [];
  const current = await loadChapterPhotosForBook(bookId);
  const filtered = current.filter((item) => item.id !== photo.id);
  const next = [...filtered, { ...photo, bookId }].slice(-40);
  await idbSet(`photos_${bookId}`, next);
  return next;
}

export async function deleteChapterPhotoForBook(
  bookId: string,
  photoId: string
): Promise<ChapterPhotoAttachment[]> {
  if (!bookId) return [];
  const current = await loadChapterPhotosForBook(bookId);
  const next = current.filter((item) => item.id !== photoId);
  await idbSet(`photos_${bookId}`, next);
  return next;
}

