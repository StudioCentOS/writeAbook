export const COMIC_ASSET_DB_NAME = 'writeAbook_comic_assets_v1';
export const COMIC_ASSET_STORE_NAME = 'pages';
export const COMIC_ASSET_MAX_DATA_URL_LENGTH = 32_000_000;

export type ComicImageMimeType = 'image/png' | 'image/jpeg' | 'image/webp';

export interface ComicPageAsset {
  bookId: string;
  pageId: string;
  fileName: string;
  mimeType: ComicImageMimeType;
  widthPx: number;
  heightPx: number;
  dataUrl: string;
  updatedAt: string;
}

const COMIC_ASSET_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const COMIC_ASSET_BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const COMIC_IMAGE_MIME_TYPES: readonly ComicImageMimeType[] = [
  'image/png',
  'image/jpeg',
  'image/webp',
];
const COMIC_IMAGE_DATA_URL_PREFIXES: ReadonlyArray<{ prefix: string; mimeType: ComicImageMimeType }> = [
  { prefix: 'data:image/png;base64,', mimeType: 'image/png' },
  { prefix: 'data:image/jpeg;base64,', mimeType: 'image/jpeg' },
  { prefix: 'data:image/webp;base64,', mimeType: 'image/webp' },
];

const memoryComicAssets = new Map<string, ComicPageAsset>();
let comicAssetDatabasePromise: Promise<IDBDatabase | null> | null = null;

function isSafeComicAssetId(value: string): boolean {
  return COMIC_ASSET_ID_PATTERN.test(value.trim());
}

function isValidComicDimension(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 30000;
}

function bookAssetPrefix(bookId: string): string {
  return bookId.trim() + '/';
}

function compareComicPageAssets(a: ComicPageAsset, b: ComicPageAsset): number {
  if (a.pageId < b.pageId) {
    return -1;
  }
  if (a.pageId > b.pageId) {
    return 1;
  }
  return 0;
}

export function buildComicPageAssetKey(bookId: string, pageId: string): string {
  const safeBookId = bookId.trim();
  const safePageId = pageId.trim();
  if (!COMIC_ASSET_ID_PATTERN.test(safeBookId) || !COMIC_ASSET_ID_PATTERN.test(safePageId)) {
    return '';
  }
  return safeBookId + '/' + safePageId;
}

export function parseComicImageDataUrl(
  dataUrl: string,
): { mimeType: ComicImageMimeType; base64: string } | null {
  for (const { prefix, mimeType } of COMIC_IMAGE_DATA_URL_PREFIXES) {
    if (dataUrl.startsWith(prefix)) {
      const base64 = dataUrl.slice(prefix.length);
      if (base64.length > 0 && COMIC_ASSET_BASE64_PATTERN.test(base64)) {
        return { mimeType, base64 };
      }
      return null;
    }
  }
  return null;
}

export function guessComicImageMimeType(fileName: string): ComicImageMimeType | null {
  const dotIndex = fileName.lastIndexOf('.');
  if (dotIndex < 0) {
    return null;
  }
  const extension = fileName.slice(dotIndex + 1).toLowerCase();
  if (extension === 'png') {
    return 'image/png';
  }
  if (extension === 'jpg' || extension === 'jpeg') {
    return 'image/jpeg';
  }
  if (extension === 'webp') {
    return 'image/webp';
  }
  return null;
}

export function validateComicPageAsset(
  asset: ComicPageAsset,
  maxDataUrlLength: number = COMIC_ASSET_MAX_DATA_URL_LENGTH,
): string[] {
  const messages: string[] = [];
  if (!isSafeComicAssetId(asset.bookId)) {
    messages.push('Identificativo libro non valido.');
  }
  if (!isSafeComicAssetId(asset.pageId)) {
    messages.push('Identificativo pagina non valido.');
  }
  if (asset.fileName.length === 0 || asset.fileName.length > 200) {
    messages.push('Nome file mancante.');
  }
  if (!COMIC_IMAGE_MIME_TYPES.includes(asset.mimeType)) {
    messages.push('Formato immagine non supportato.');
  }
  if (!isValidComicDimension(asset.widthPx) || !isValidComicDimension(asset.heightPx)) {
    messages.push('Dimensioni immagine non valide.');
  }
  if (asset.dataUrl.length > maxDataUrlLength) {
    messages.push('Immagine troppo grande.');
  }
  const parsed = parseComicImageDataUrl(asset.dataUrl);
  if (!parsed || parsed.mimeType !== asset.mimeType) {
    messages.push('Contenuto immagine non valido.');
  }
  if (asset.updatedAt.length === 0) {
    messages.push('Data di aggiornamento mancante.');
  }
  return messages;
}

export async function readComicImageDimensions(
  dataUrl: string,
): Promise<{ widthPx: number; heightPx: number }> {
  if (typeof window === 'undefined') {
    return { widthPx: 0, heightPx: 0 };
  }
  return new Promise((resolve) => {
    const image = new window.Image();
    image.onload = () => resolve({ widthPx: image.naturalWidth, heightPx: image.naturalHeight });
    image.onerror = () => resolve({ widthPx: 0, heightPx: 0 });
    image.src = dataUrl;
  });
}

function openComicAssetDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  if (!comicAssetDatabasePromise) {
    comicAssetDatabasePromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const request = window.indexedDB.open(COMIC_ASSET_DB_NAME, 1);
        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains(COMIC_ASSET_STORE_NAME)) {
            database.createObjectStore(COMIC_ASSET_STORE_NAME);
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return comicAssetDatabasePromise;
}

export async function loadComicPageAsset(
  bookId: string,
  pageId: string,
): Promise<ComicPageAsset | null> {
  const key = buildComicPageAssetKey(bookId, pageId);
  if (!key) {
    return null;
  }
  const memoryAsset = memoryComicAssets.get(key);
  if (memoryAsset) {
    return memoryAsset;
  }
  const database = await openComicAssetDatabase();
  if (!database) {
    return null;
  }
  return new Promise<ComicPageAsset | null>((resolve) => {
    try {
      const transaction = database.transaction(COMIC_ASSET_STORE_NAME, 'readonly');
      const request = transaction.objectStore(COMIC_ASSET_STORE_NAME).get(key);
      request.onsuccess = () => {
        const value = request.result as ComicPageAsset | undefined;
        resolve(value ?? null);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveComicPageAsset(asset: ComicPageAsset): Promise<void> {
  const errors = validateComicPageAsset(asset);
  if (errors.length > 0) {
    throw new Error(errors.join(' '));
  }
  const key = buildComicPageAssetKey(asset.bookId, asset.pageId);
  memoryComicAssets.set(key, asset);
  const database = await openComicAssetDatabase();
  if (!database) {
    return;
  }
  await new Promise<void>((resolve, reject) => {
    try {
      const transaction = database.transaction(COMIC_ASSET_STORE_NAME, 'readwrite');
      transaction.objectStore(COMIC_ASSET_STORE_NAME).put(asset, key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error('Salvataggio immagine non riuscito.'));
      transaction.onabort = () => reject(new Error('Salvataggio immagine non riuscito.'));
    } catch (error) {
      reject(error instanceof Error ? error : new Error('Salvataggio immagine non riuscito.'));
    }
  });
}

export async function deleteComicPageAsset(bookId: string, pageId: string): Promise<void> {
  const key = buildComicPageAssetKey(bookId, pageId);
  if (!key) {
    return;
  }
  memoryComicAssets.delete(key);
  const database = await openComicAssetDatabase();
  if (!database) {
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const transaction = database.transaction(COMIC_ASSET_STORE_NAME, 'readwrite');
      transaction.objectStore(COMIC_ASSET_STORE_NAME).delete(key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => resolve();
      transaction.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function listComicPageAssets(bookId: string): Promise<ComicPageAsset[]> {
  const prefix = bookAssetPrefix(bookId);
  const database = await openComicAssetDatabase();
  if (!database) {
    return [...memoryComicAssets.entries()]
      .filter(([key]) => key.startsWith(prefix))
      .map(([, asset]) => asset)
      .sort(compareComicPageAssets);
  }
  const assets = await new Promise<ComicPageAsset[]>((resolve) => {
    const collected: ComicPageAsset[] = [];
    try {
      const transaction = database.transaction(COMIC_ASSET_STORE_NAME, 'readonly');
      const store = transaction.objectStore(COMIC_ASSET_STORE_NAME);
      const range = IDBKeyRange.bound(prefix, prefix + '\uffff');
      const request = store.openCursor(range);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve(collected);
          return;
        }
        collected.push(cursor.value as ComicPageAsset);
        cursor.continue();
      };
      request.onerror = () => resolve(collected);
    } catch {
      resolve(collected);
    }
  });
  return assets.sort(compareComicPageAssets);
}

export async function clearComicAssetsForBook(bookId: string): Promise<void> {
  const prefix = bookAssetPrefix(bookId);
  for (const key of [...memoryComicAssets.keys()]) {
    if (key.startsWith(prefix)) {
      memoryComicAssets.delete(key);
    }
  }
  const database = await openComicAssetDatabase();
  if (!database) {
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const transaction = database.transaction(COMIC_ASSET_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(COMIC_ASSET_STORE_NAME);
      const range = IDBKeyRange.bound(prefix, prefix + '\uffff');
      const request = store.openCursor(range);
      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => resolve();
      transaction.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}
