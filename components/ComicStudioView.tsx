'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Images,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import ComicPageEditor from './ComicPageEditor';
import {
  COMIC_MIN_PRINT_PAGES,
  COMIC_PAGE_STATUS_LABELS,
  createEmptyComicPage,
  estimateComicPrintPages,
  getComicPagePixelDpi,
  getComicPageReadiness,
  sortComicPages,
  type ComicPage,
} from '@/lib/comicModel';
import {
  deleteComicPageAsset,
  loadComicPageAsset,
  saveComicPageAsset,
  type ComicPageAsset,
} from '@/lib/comicAssetStorage';
import { buildComicPrintPackageBlob, getComicPackageFileName } from '@/lib/comicExport';
import type { ProjectState } from '@/lib/editorial';

export interface ComicStudioViewProps {
  state: ProjectState;
  ownerId: string;
  onSavePage: (page: ComicPage) => void;
  onDeletePage: (pageId: string) => void;
  onCreateEpisode: (title: string) => void;
}

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

function dataUrlToBytes(dataUrl: string): Uint8Array | null {
  const match = dataUrl.match(/^data:image\/[a-zA-Z0-9.+-]+;base64,([\s\S]+)$/);
  if (!match) return null;
  const binary = atob(match[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return '';
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Il file non è leggibile.'));
    reader.readAsDataURL(file);
  });
}

function readImageDimensions(dataUrl: string): Promise<{ widthPx: number; heightPx: number }> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () =>
      resolve({ widthPx: image.naturalWidth, heightPx: image.naturalHeight });
    image.onerror = () => resolve({ widthPx: 0, heightPx: 0 });
    image.src = dataUrl;
  });
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function ComicStudioView({
  state,
  ownerId,
  onSavePage,
  onDeletePage,
  onCreateEpisode,
}: ComicStudioViewProps) {
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [assets, setAssets] = useState<Record<string, string>>({});
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [newEpisodeTitle, setNewEpisodeTitle] = useState('');
  const [episodeError, setEpisodeError] = useState<string | null>(null);
  const loadedAssetIds = useRef(new Set<string>());

  const episodes = useMemo(
    () => [...state.chapters].sort((a, b) => a.order - b.order),
    [state.chapters]
  );
  const pages = useMemo(() => sortComicPages(state.pages), [state.pages]);
  const activePageId =
    selectedPageId && pages.some((page) => page.id === selectedPageId)
      ? selectedPageId
      : (pages[0]?.id ?? null);
  const selectedPage = useMemo(
    () => pages.find((page) => page.id === activePageId) ?? null,
    [pages, activePageId]
  );

  const pagesByEpisode = useMemo(() => {
    const grouped = new Map<string, ComicPage[]>();
    for (const page of pages) {
      const list = grouped.get(page.chapterId) ?? [];
      list.push(page);
      grouped.set(page.chapterId, list);
    }
    return grouped;
  }, [pages]);

  const printPageCount = estimateComicPrintPages(pages.length);
  const pagesWithImage = pages.filter((page) => page.imageAssetId).length;
  const lowDpiPages = pages.filter(
    (page) => page.imageAssetId && getComicPagePixelDpi(page) < 300
  );
  const unassignedPages = pages.filter(
    (page) => !episodes.some((episode) => episode.id === page.chapterId)
  );

  useEffect(() => {
    let cancelled = false;
    const missing = pages.filter(
      (page) => page.imageAssetId && !loadedAssetIds.current.has(page.id)
    );
    if (missing.length === 0) return;

    void Promise.all(
      missing.map(async (page) => {
        loadedAssetIds.current.add(page.id);
        const asset = await loadComicPageAsset(state.id, page.id);
        return { pageId: page.id, dataUrl: asset?.dataUrl ?? null };
      })
    ).then((results) => {
      if (cancelled) return;
      setAssets((prev) => {
        const next = { ...prev };
        for (const result of results) {
          if (result.dataUrl) next[result.pageId] = result.dataUrl;
        }
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [pages, state.id]);

  const handleCreatePage = (chapterId: string) => {
    const chapter = episodes.find((episode) => episode.id === chapterId);
    if (!chapter) return;
    const order =
      pages.filter((page) => page.chapterId === chapterId).length + 1;
    const page = createEmptyComicPage({
      bookId: state.id,
      ownerId,
      chapterId,
      order,
      title: 'Tavola ' + order,
    });
    onSavePage(page);
    setSelectedPageId(page.id);
  };

  const handleChangePage = (next: ComicPage) => {
    onSavePage(next);
  };

  const handleDeletePage = async (page: ComicPage) => {
    if (typeof window !== 'undefined') {
      const confirmed = window.confirm(
        'Eliminare la tavola ' + page.order + ' di questo episodio? L’immagine resta nel browser solo se la ricarichi.'
      );
      if (!confirmed) return;
    }
    await deleteComicPageAsset(state.id, page.id);
    loadedAssetIds.current.delete(page.id);
    setAssets((prev) => {
      const next = { ...prev };
      delete next[page.id];
      return next;
    });
    onDeletePage(page.id);
    if (selectedPageId === page.id || activePageId === page.id) {
      setSelectedPageId(null);
    }
  };

  const handleUploadImage = async (page: ComicPage, file: File) => {
    if (!file.type.startsWith('image/')) {
      throw new Error('Scegli un file PNG, JPG o WebP.');
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error('L’immagine supera i 25 MB. Riducila prima di caricarla.');
    }
    const dataUrl = await readFileAsDataUrl(file);
    const bytes = dataUrlToBytes(dataUrl);
    const dimensions = await readImageDimensions(dataUrl);
    const hash = bytes ? await sha256Hex(bytes) : '';
    const asset: ComicPageAsset = {
      bookId: state.id,
      pageId: page.id,
      fileName: file.name.slice(0, 200),
      mimeType:
        file.type === 'image/jpeg' || file.type === 'image/webp' ? file.type : 'image/png',
      widthPx: dimensions.widthPx,
      heightPx: dimensions.heightPx,
      dataUrl,
      updatedAt: new Date().toISOString(),
    };
    await saveComicPageAsset(asset);
    loadedAssetIds.current.add(page.id);
    setAssets((prev) => ({ ...prev, [page.id]: dataUrl }));
    onSavePage({
      ...page,
      imageAssetId: page.id,
      imageWidthPx: dimensions.widthPx,
      imageHeightPx: dimensions.heightPx,
      imageSha256: hash,
      status: page.status === 'approvata' ? 'pronta' : page.status,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRemoveImage = async (page: ComicPage) => {
    if (typeof window !== 'undefined' && !window.confirm('Togliere l’immagine da questa tavola?')) {
      return;
    }
    await deleteComicPageAsset(state.id, page.id);
    loadedAssetIds.current.delete(page.id);
    setAssets((prev) => {
      const next = { ...prev };
      delete next[page.id];
      return next;
    });
    onSavePage({
      ...page,
      imageAssetId: '',
      imageWidthPx: 0,
      imageHeightPx: 0,
      imageSha256: '',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleCreateEpisode = (event: React.FormEvent) => {
    event.preventDefault();
    const title = newEpisodeTitle.trim();
    if (!title) {
      setEpisodeError('Scrivi il titolo dell’episodio.');
      return;
    }
    setEpisodeError(null);
    onCreateEpisode(title);
    setNewEpisodeTitle('');
  };

  const handleExport = async () => {
    setIsExporting(true);
    setExportError(null);
    setExportMessage(null);
    try {
      const blob = await buildComicPrintPackageBlob({ state });
      downloadBlob(
        blob,
        getComicPackageFileName(
          state.registry.bookWorkingTitle,
          state.registry.comicSpec.volumeNumber
        )
      );
      setExportMessage(
        'Pacchetto pronto: manifest, immagini e LEGGIMI.txt. Aprilo con il costruttore Rust per il PDF.'
      );
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : 'Non sono riuscito a preparare il pacchetto.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 pb-8 pt-6 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-normal tracking-[-0.02em] text-[#141413]">
            Studio fumetto
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#5B5852]">
            Una tavola per pagina, dialoghi sopra l’immagine. Il pacchetto di stampa segue il formato
            6×9 con bleed e arriva al costruttore Rust.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleExport()}
          disabled={isExporting || pages.length === 0}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#CC785C] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#B9664C] disabled:opacity-50"
        >
          {isExporting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-4 w-4" aria-hidden="true" />
          )}
          Esporta pacchetto KDP
        </button>
      </div>

      {(exportMessage || exportError) && (
        <p
          role={exportError ? 'alert' : 'status'}
          className={`mt-3 rounded-xl border px-4 py-3 text-sm ${
            exportError
              ? 'border-[#B3452A]/30 bg-[#B3452A]/5 text-[#7A2E1C]'
              : 'border-[#2B4C7E]/20 bg-[#2B4C7E]/5 text-[#22385E]'
          }`}
        >
          {exportError || exportMessage}
        </p>
      )}

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <aside className="space-y-4 lg:col-span-4">
          <section className="rounded-2xl border border-[#E6DFD8] bg-white p-4">
            <h2 className="text-sm font-semibold text-[#141413]">Riepilogo di stampa</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-[#6C6A64]">Tavole</dt>
                <dd className="font-serif text-xl text-[#141413]">{pages.length}</dd>
              </div>
              <div>
                <dt className="text-[#6C6A64]">Pagine PDF</dt>
                <dd className="font-serif text-xl text-[#141413]">{printPageCount}</dd>
              </div>
              <div>
                <dt className="text-[#6C6A64]">Con immagine</dt>
                <dd className="font-serif text-xl text-[#141413]">{pagesWithImage}</dd>
              </div>
              <div>
                <dt className="text-[#6C6A64]">Minimo KDP</dt>
                <dd className="font-serif text-xl text-[#141413]">{COMIC_MIN_PRINT_PAGES}</dd>
              </div>
            </dl>
            <ul className="mt-3 space-y-1.5 text-xs text-[#5B5852]">
              <li className="flex items-start gap-2">
                {printPageCount >= COMIC_MIN_PRINT_PAGES ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2F6F4E]" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B3452A]" aria-hidden="true" />
                )}
                <span>
                  {printPageCount >= COMIC_MIN_PRINT_PAGES
                    ? 'Il volume raggiunge il minimo di ' + COMIC_MIN_PRINT_PAGES + ' pagine.'
                    : 'Servono altre tavole: le pagine vuote vengono aggiunte in fondo.'}
                </span>
              </li>
              {lowDpiPages.length > 0 && (
                <li className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B3452A]" aria-hidden="true" />
                  <span>{lowDpiPages.length} tavole sotto i 300 DPI: la stampa può risultare morbida.</span>
                </li>
              )}
              {unassignedPages.length > 0 && (
                <li className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B3452A]" aria-hidden="true" />
                  <span>{unassignedPages.length} tavole senza episodio restano fuori dal pacchetto.</span>
                </li>
              )}
            </ul>
          </section>

          <section className="rounded-2xl border border-[#E6DFD8] bg-white p-4">
            <h2 className="text-sm font-semibold text-[#141413]">Episodi</h2>
            {episodes.length === 0 ? (
              <p className="mt-2 text-sm text-[#6C6A64]">
                Crea il primo episodio: sarà il capitolo che raccoglie le tavole.
              </p>
            ) : (
              <ul className="mt-3 space-y-4">
                {episodes.map((episode) => {
                  const episodePages = pagesByEpisode.get(episode.id) ?? [];
                  return (
                    <li key={episode.id}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#141413]">
                          {episode.order}. {episode.title}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleCreatePage(episode.id)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#E6DFD8] px-2 py-1 text-xs font-semibold text-[#141413] hover:bg-[#F0EBE3]"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Tavola
                        </button>
                      </div>
                      {episodePages.length === 0 ? (
                        <p className="mt-1 text-xs text-[#8A857D]">Nessuna tavola.</p>
                      ) : (
                        <ul className="mt-2 space-y-1">
                          {episodePages.map((page) => {
                            const active = page.id === activePageId;
                            return (
                              <li key={page.id}>
                                <button
                                  type="button"
                                  onClick={() => setSelectedPageId(page.id)}
                                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                                    active
                                      ? 'bg-[#EFE9DE] text-[#141413]'
                                      : 'text-[#3D3D3A] hover:bg-[#F7F3EC]'
                                  }`}
                                >
                                  <span className="min-w-0 truncate">
                                    Tavola {page.order}
                                    {page.title ? ' · ' + page.title : ''}
                                  </span>
                                  <span className="shrink-0 text-[11px] text-[#6C6A64]">
                                    {COMIC_PAGE_STATUS_LABELS[page.status]}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            <form onSubmit={handleCreateEpisode} className="mt-4 space-y-2">
              <label htmlFor="comic-new-episode" className="block text-xs font-semibold text-[#141413]">
                Nuovo episodio
              </label>
              <div className="flex gap-2">
                <input
                  id="comic-new-episode"
                  value={newEpisodeTitle}
                  onChange={(event) => setNewEpisodeTitle(event.target.value)}
                  placeholder="Titolo dell’episodio"
                  className="min-h-[40px] w-full rounded-xl border border-[#E6DFD8] px-3 py-2 text-sm focus:border-[#CC785C] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#E6DFD8] px-3 py-2 text-sm font-semibold hover:bg-[#F0EBE3]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Crea
                </button>
              </div>
              {episodeError && (
                <p role="alert" className="text-xs text-[#7A2E1C]">
                  {episodeError}
                </p>
              )}
            </form>
          </section>
        </aside>

        <div className="lg:col-span-8">
          {selectedPage ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-[#6C6A64]">
                  Episodio{' '}
                  {episodes.find((episode) => episode.id === selectedPage.chapterId)?.order ?? '?'}
                  {' · '}
                  {getComicPageReadiness(selectedPage).ready ? 'Tavola completa' : 'Tavola da completare'}
                </p>
                <button
                  type="button"
                  onClick={() => void handleDeletePage(selectedPage)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E6DFD8] px-2.5 py-1.5 text-xs font-semibold text-[#7A2E1C] hover:bg-[#B3452A]/5"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Elimina tavola
                </button>
              </div>

              <ComicPageEditor
                page={selectedPage}
                imageUrl={assets[selectedPage.id] ?? null}
                onChange={handleChangePage}
                onUploadImage={(file) => handleUploadImage(selectedPage, file)}
                onRemoveImage={() => void handleRemoveImage(selectedPage)}
              />

              <div className="rounded-2xl border border-[#E6DFD8] bg-white p-4">
                <h2 className="text-sm font-semibold text-[#141413]">Controlli della tavola</h2>
                <ul className="mt-2 space-y-1 text-xs text-[#5B5852]">
                  {getComicPageReadiness(selectedPage).blocking.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B3452A]" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                  {getComicPageReadiness(selectedPage).warnings.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B27B2E]" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                  {getComicPageReadiness(selectedPage).blocking.length === 0 &&
                    getComicPageReadiness(selectedPage).warnings.length === 0 && (
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2F6F4E]" aria-hidden="true" />
                        <span>Nessun problema rilevato.</span>
                      </li>
                    )}
                </ul>
              </div>
            </div>
          ) : (
            <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#D8D0C4] bg-white p-8 text-center">
              <Images className="h-10 w-10 text-[#8A857D]" aria-hidden="true" />
              <h2 className="mt-3 font-serif text-xl text-[#141413]">La prima tavola parte da qui</h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-[#6C6A64]">
                {episodes.length === 0
                  ? 'Crea un episodio nella colonna a sinistra, poi aggiungi la prima tavola.'
                  : 'Scegli un episodio e premi «Tavola» per creare la prima pagina del fumetto.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
