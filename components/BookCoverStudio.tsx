'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Compass,
  Download,
  Feather,
  Home,
  ImagePlus,
  Leaf,
  Loader2,
  Paintbrush,
  RotateCcw,
  Sparkles,
  Wand2,
  Waves,
} from 'lucide-react';
import {
  COVER_ART_STYLE_DESCRIPTIONS,
  COVER_ART_STYLE_LABELS,
  COVER_MOTIF_LABELS,
  COVER_THEME_META,
  getDisplayAuthorName,
  type CoverArtStyle,
  type CoverMotif,
  type CoverProposal,
  type CoverTheme,
} from '@/lib/editorial';
import { renderHighResBookCoverPngDataUrl } from '@/lib/coverCanvas';
import {
  resolveCoverArtworkDataUrl,
  type BespokeCoverAsset,
} from '@/lib/coverStorage';
import { sanitizeDriveFilenamePart } from '@/lib/googleDrive';

type CoverPreviewAngle = 'front' | '3d' | 'back';

interface BookCoverStudioProps {
  authorName: string;
  title: string;
  subtitle: string;
  tagline: string;
  coverTheme: CoverTheme;
  coverMotif: CoverMotif;
  chapterCount: number;
  defaultBackBlurb: string;
  coverProposals: CoverProposal[];
  coverAsset: BespokeCoverAsset | null;
  isGeneratingCovers: boolean;
  isGeneratingArtwork: boolean;
  artworkError?: string | null;
  onChangeCoverFields: (patch: {
    bookWorkingTitle?: string;
    bookSubtitle?: string;
    coverTagline?: string;
    coverTheme?: CoverTheme;
    coverMotif?: CoverMotif;
  }) => void;
  onRequestCoverProposals: () => void;
  onApplyCoverProposal: (proposal: CoverProposal) => void;
  onGenerateArtwork: (
    artStyle: CoverArtStyle,
    refinementInstruction?: string
  ) => Promise<void>;
  onUploadCustomCoverImage: (dataUrl: string, fileName: string) => Promise<void>;
  onUpdateBackCoverBlurb: (blurb: string) => Promise<void>;
  onClearArtwork: () => Promise<void>;
}

function MotifIcon({ motif, color }: { motif: CoverMotif; color: string }) {
  const props = { className: 'h-7 w-7', style: { color }, 'aria-hidden': true as const };
  switch (motif) {
    case 'onde':
      return <Waves {...props} />;
    case 'bussola':
      return <Compass {...props} />;
    case 'ulivo':
      return <Leaf {...props} />;
    case 'casa':
      return <Home {...props} />;
    case 'penna':
      return <Feather {...props} />;
    default:
      return null;
  }
}

export default function BookCoverStudio({
  authorName,
  title,
  subtitle,
  tagline,
  coverTheme,
  coverMotif,
  chapterCount,
  defaultBackBlurb,
  coverProposals,
  coverAsset,
  isGeneratingCovers,
  isGeneratingArtwork,
  artworkError,
  onChangeCoverFields,
  onRequestCoverProposals,
  onApplyCoverProposal,
  onGenerateArtwork,
  onUploadCustomCoverImage,
  onUpdateBackCoverBlurb,
  onClearArtwork,
}: BookCoverStudioProps) {
  const [previewAngle, setPreviewAngle] = useState<CoverPreviewAngle>('front');
  const [selectedArtStyle, setSelectedArtStyle] = useState<CoverArtStyle>(
    coverAsset?.artStyle || 'incisione'
  );
  const [refinementNote, setRefinementNote] = useState('');
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const theme = COVER_THEME_META[coverTheme];
  const displayAuthor = getDisplayAuthorName(authorName);
  const artworkDataUrl = resolveCoverArtworkDataUrl(coverAsset);
  const backBlurbText = (coverAsset?.backCoverBlurb ?? defaultBackBlurb).trim();
  const spineTitle = (coverAsset?.suggestedSpineTitle || title || 'Nuovo Libro').trim();

  const handleDownloadPng = async () => {
    setIsExportingPng(true);
    setDownloadFeedback(null);
    try {
      const url = await renderHighResBookCoverPngDataUrl({
        authorName: displayAuthor,
        title,
        subtitle,
        tagline,
        coverTheme,
        coverMotif,
        artworkDataUrl,
      });
      if (!url) return;
      const slug = sanitizeDriveFilenamePart(title || 'il-mio-libro')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 40);
      const a = document.createElement('a');
      a.href = url;
      a.download = `copertina-alta-risoluzione-${slug || 'libro'}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setDownloadFeedback(
        artworkDataUrl
          ? 'Copertina illustrata (1600×2400 PNG) scaricata! Pronta per Amazon KDP, stampa e Google Drive.'
          : 'Copertina editoriale (1600×2400 PNG) scaricata! Pronta per Amazon KDP e stampa.'
      );
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Scegli un file immagine (JPG, PNG o WebP).');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setUploadError('L’immagine supera i 6 MB: scegline una leggermente più leggera.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void onUploadCustomCoverImage(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const renderFrontFace = (compactFor3d = false) => (
    <div
      className={`relative flex aspect-[2/3] w-full flex-col justify-between overflow-hidden rounded-r-xl rounded-l-sm border border-black/20 ${
        compactFor3d ? 'p-5' : 'p-6'
      }`}
      style={{ backgroundColor: theme.bgHex, color: theme.textHex }}
    >
      {artworkDataUrl && (
        <>
          <img
            src={artworkDataUrl}
            alt={`Illustrazione di copertina per ${title || 'il libro'}`}
            width={1200}
            height={1800}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[56%]"
            style={{
              background:
                coverTheme === 'avorio'
                  ? 'linear-gradient(to bottom, rgba(246,241,230,0.9) 0%, rgba(246,241,230,0.68) 65%, rgba(246,241,230,0) 100%)'
                  : 'linear-gradient(to bottom, rgba(12,18,32,0.82) 0%, rgba(12,18,32,0.52) 65%, rgba(12,18,32,0) 100%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[28%]"
            style={{
              background:
                coverTheme === 'avorio'
                  ? 'linear-gradient(to top, rgba(246,241,230,0.88) 0%, rgba(246,241,230,0) 100%)'
                  : 'linear-gradient(to top, rgba(10,14,24,0.84) 0%, rgba(10,14,24,0) 100%)',
            }}
          />
        </>
      )}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-3.5 bg-gradient-to-r from-black/30 via-black/10 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 rounded-sm border opacity-40"
        style={{ borderColor: theme.accentHex }}
      />

      <div className="relative z-10 pt-1 text-center">
        <p
          className="text-[11px] font-semibold uppercase tracking-[0.2em]"
          style={{ color: theme.accentHex }}
        >
          {displayAuthor}
        </p>
        <div
          className="mx-auto mt-2 h-px w-11 opacity-75"
          style={{ backgroundColor: theme.accentHex }}
        />
      </div>

      <div
        className={`relative z-10 px-1 text-center ${
          artworkDataUrl ? 'mt-3 mb-auto' : 'my-auto'
        }`}
      >
        {!artworkDataUrl && coverMotif !== 'nessuno' && (
          <div
            className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border"
            style={{ borderColor: `${theme.accentHex}66` }}
          >
            <MotifIcon motif={coverMotif} color={theme.accentHex} />
          </div>
        )}
        <h3
          className="break-words font-serif text-2xl font-bold leading-tight tracking-tight"
          style={
            artworkDataUrl && coverTheme !== 'avorio'
              ? { textShadow: '0 2px 12px rgba(0,0,0,0.45)' }
              : undefined
          }
        >
          {title || 'Nuovo Libro'}
        </h3>
        {subtitle && (
          <p
            className="mt-2 text-xs leading-snug sm:text-sm"
            style={{ color: theme.subtitleHex }}
          >
            {subtitle}
          </p>
        )}
      </div>

      <div className="relative z-10 pb-1 text-center">
        {tagline ? (
          <p
            className="font-serif text-xs italic leading-snug"
            style={{ color: theme.accentHex }}
          >
            “{tagline}”
          </p>
        ) : (
          <p
            className="text-[10px] uppercase tracking-[0.18em] opacity-80"
            style={{ color: theme.subtitleHex }}
          >
            Edizione d’autore
          </p>
        )}
      </div>
    </div>
  );

  const renderBackFace = () => (
    <div
      className="relative flex aspect-[2/3] w-full flex-col justify-between overflow-hidden rounded-l-xl rounded-r-sm border border-black/20 p-6"
      style={{ backgroundColor: theme.bgHex, color: theme.textHex }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 rounded-sm border opacity-30"
        style={{ borderColor: theme.accentHex }}
      />
      <div className="relative z-10 space-y-2.5 pt-2">
        <p
          className="text-[10px] font-semibold uppercase tracking-[0.2em]"
          style={{ color: theme.accentHex }}
        >
          Quarta di copertina
        </p>
        <div
          className="h-px w-11 opacity-60"
          style={{ backgroundColor: theme.accentHex }}
        />
        <p
          className="line-clamp-[9] whitespace-pre-wrap font-serif text-xs leading-relaxed sm:text-[13px]"
          style={{ color: theme.textHex }}
        >
          {backBlurbText ||
            'Scrivi o genera con Gemini la presentazione di quarta di copertina per il retro del volume stampato.'}
        </p>
      </div>

      <div className="relative z-10 flex items-end justify-between gap-3 border-t pt-3" style={{ borderColor: `${theme.accentHex}33` }}>
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold" style={{ color: theme.accentHex }}>
            {displayAuthor}
          </p>
          <p className="text-[10px] opacity-80" style={{ color: theme.subtitleHex }}>
            Edizione Stampata
          </p>
        </div>

        {/* Riquadro editoriale sul retro */}
        <div className="shrink-0 rounded bg-[#FAF9F5] px-2 py-1 text-[#141413]">
          <div className="flex h-5 items-stretch gap-[1.5px]" aria-hidden="true">
            {[2, 1, 3, 1, 2, 1, 1, 2, 3, 1, 2, 1, 2].map((w, i) => (
              <span
                key={i}
                className="bg-[#141413]"
                style={{ width: `${w}px` }}
              />
            ))}
          </div>
          <p className="mt-0.5 text-center font-mono text-[8px] tracking-wider">
            EDIZIONE LIBRO
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <section className="rounded-xl border border-[#767066] bg-[#FAF9F5] p-5 sm:p-6">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* COLONNA SINISTRA: VETRINA 3D SU SUPERFICIE DARK OBSIDIAN (#181715) */}
        <div className="mx-auto w-full max-w-[300px] shrink-0 rounded-xl border border-[#252320] bg-[#181715] p-5 text-[#FAF9F5] lg:mx-0">
          <div
            role="group"
            aria-label="Vista copertina"
            className="mb-4 grid grid-cols-3 gap-1 rounded-lg bg-[#252320] p-1"
          >
            {(
              [
                ['front', 'Fronte'],
                ['3d', 'Volume 3D'],
                ['back', 'Quarta'],
              ] as const
            ).map(([angle, label]) => (
              <button
                key={angle}
                type="button"
                aria-pressed={previewAngle === angle}
                onClick={() => setPreviewAngle(angle)}
                className={`min-h-[44px] rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  previewAngle === angle
                    ? 'bg-[#7E3A1B] text-white'
                    : 'text-[#C9C5BC] hover:text-[#FAF9F5]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {previewAngle === 'front' && (
            <div className="shadow-[0_18px_38px_rgba(0,0,0,0.45)]">
              {renderFrontFace(false)}
            </div>
          )}

          {previewAngle === 'back' && (
            <div className="shadow-[0_18px_38px_rgba(0,0,0,0.45)]">
              {renderBackFace()}
            </div>
          )}

          {previewAngle === '3d' && (
            <div className="book-3d-stage py-3 pl-5">
              <div className="book-3d-volume relative mx-auto w-[216px] shadow-[20px_24px_42px_rgba(0,0,0,0.55)]">
                {/* Dorso verticale del libro */}
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 -left-[26px] flex w-[26px] flex-col items-center justify-between border border-r-0 border-black/25 py-4"
                  style={{
                    backgroundColor: theme.bgHex,
                    filter: 'brightness(0.86)',
                    transform: 'rotateY(-68deg)',
                    transformOrigin: 'right center',
                  }}
                >
                  <span
                    className="h-2 w-3 border-y opacity-60"
                    style={{ borderColor: theme.accentHex }}
                  />
                  <span
                    className="max-h-[180px] overflow-hidden text-center font-serif text-[9px] font-bold tracking-wider uppercase"
                    style={{
                      color: theme.textHex,
                      writingMode: 'vertical-rl',
                      transform: 'rotate(180deg)',
                    }}
                  >
                    {spineTitle}
                  </span>
                  <span
                    className="text-[7px] font-semibold uppercase"
                    style={{ color: theme.accentHex }}
                  >
                    {Math.max(1, chapterCount)}c
                  </span>
                </div>
                {renderFrontFace(true)}
              </div>
            </div>
          )}

          {coverAsset?.artTitle && (
            <p className="mt-4 text-center text-xs text-[#C9C5BC]">
              Tavola: <strong className="font-medium text-[#FAF9F5]">{coverAsset.artTitle}</strong> ·{' '}
              {COVER_ART_STYLE_LABELS[coverAsset.artStyle]}
            </p>
          )}

          <button
            type="button"
            disabled={isExportingPng}
            onClick={() => void handleDownloadPng()}
            className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#35322E] bg-[#252320] px-4 py-2 text-xs font-medium text-[#FAF9F5] transition-colors hover:bg-[#312E2A] disabled:opacity-60 sm:text-sm"
          >
            {isExportingPng ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#E8A37C]" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4 text-[#E8A37C]" aria-hidden="true" />
            )}
            <span>Scarica immagine copertina</span>
          </button>

          {downloadFeedback && (
            <p className="mt-2.5 text-xs leading-relaxed text-[#5DB872]">
              {downloadFeedback}
            </p>
          )}
        </div>

        {/* COLONNA DESTRA: ATELIER ILLUSTRATIVO + DATI EDITORIALI */}
        <div className="flex-1 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#767066] pb-4">
            <div>
              <h2 className="font-serif text-[28px] font-normal tracking-[-0.02em] text-[#141413]">
                Copertina del Libro
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[#4E4B45]">
                Crea un’illustrazione su misura tratta dalle tue storie oppure scegli una foto dal tuo dispositivo.
              </p>
            </div>
            <button
              type="button"
              onClick={onRequestCoverProposals}
              disabled={isGeneratingCovers}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#767066] bg-[#EFE9DE] px-4 py-2 text-sm font-medium text-[#141413] whitespace-nowrap shrink-0 transition-colors hover:bg-[#E8E0D2] disabled:opacity-60"
            >
              {isGeneratingCovers ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#7E3A1B]" aria-hidden="true" />
                  <span>Cerco 3 idee...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                  <span>Proponi 3 idee complete</span>
                </>
              )}
            </button>
          </div>

          {/* SEZIONE 1: ILLUSTRAZIONE SU MISURA CON GEMINI */}
          <div className="space-y-3.5 rounded-xl border border-[#767066] bg-[#EFE9DE]/75 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Paintbrush className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                <h3 className="text-sm font-medium text-[#141413]">
                  Stile dell’illustrazione editoriale
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFilePicked}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#767066] bg-[#FAF9F5] px-3 py-1 text-xs font-medium text-[#141413] hover:border-[#7E3A1B]"
                >
                  <ImagePlus className="h-3.5 w-3.5 text-[#7E3A1B]" aria-hidden="true" />
                  <span>Carica immagine tua</span>
                </button>
                {coverAsset && (
                  <button
                    type="button"
                    onClick={() => void onClearArtwork()}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[#4E4B45] hover:text-[#8F2D2D]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Torna a copertina semplice</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {(Object.keys(COVER_ART_STYLE_LABELS) as CoverArtStyle[]).map((styleKey) => {
                const active = selectedArtStyle === styleKey;
                return (
                  <button
                    key={styleKey}
                    type="button"
                    onClick={() => setSelectedArtStyle(styleKey)}
                    className={`flex min-h-[44px] items-center justify-center rounded-lg border px-2.5 py-1.5 text-center text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#181715] bg-[#181715] text-[#FAF9F5]'
                        : 'border-[#767066] bg-[#FAF9F5] text-[#141413] hover:border-[#7E3A1B]'
                    }`}
                  >
                    {COVER_ART_STYLE_LABELS[styleKey]}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#4E4B45]">
              {COVER_ART_STYLE_DESCRIPTIONS[selectedArtStyle]}
            </p>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={refinementNote}
                onChange={(e) => setRefinementNote(e.target.value)}
                placeholder="Dettaglio visivo desiderato (es. un porto all’alba con una barca di legno...)"
                className="min-h-[44px] flex-1 rounded-lg border border-[#767066] bg-[#FAF9F5] px-3.5 py-2 text-sm text-[#141413] placeholder:text-[#4E4B45] focus:border-[#7E3A1B] focus:bg-white"
              />
              <button
                type="button"
                disabled={isGeneratingArtwork}
                onClick={() =>
                  void onGenerateArtwork(selectedArtStyle, refinementNote.trim() || undefined)
                }
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#7E3A1B] px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#6E3418] disabled:opacity-60"
              >
                {isGeneratingArtwork ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Illustro tavola...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {artworkDataUrl ? 'Crea nuova illustrazione' : 'Illustra copertina'}
                    </span>
                  </>
                )}
              </button>
            </div>

            {coverAsset?.artDirectionNote && (
              <p className="text-xs leading-relaxed text-[#3D3D3A]">
                <strong className="font-medium text-[#141413]">Nota artistica:</strong>{' '}
                {coverAsset.artDirectionNote}
              </p>
            )}

            {(artworkError || uploadError) && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#8F2D2D]/30 bg-[#FDF2F2] p-3 text-xs font-medium text-[#8F2D2D]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{artworkError || uploadError}</span>
              </div>
            )}
          </div>

          {/* SEZIONE 2: TESTI FRONTE E QUARTA */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cover-title-input"
                className="mb-1 block text-sm font-medium text-[#141413]"
              >
                Titolo del libro
              </label>
              <input
                id="cover-title-input"
                type="text"
                value={title}
                onChange={(e) =>
                  onChangeCoverFields({ bookWorkingTitle: e.target.value })
                }
                placeholder="Es. Le mie storie di mare"
                className="min-h-[44px] w-full rounded-lg border border-[#767066] bg-white px-3.5 py-2 text-sm text-[#141413] focus:border-[#7E3A1B] sm:text-[15px]"
              />
            </div>

            <div>
              <label
                htmlFor="cover-subtitle-input"
                className="mb-1 block text-sm font-medium text-[#141413]"
              >
                Sottotitolo (facoltativo)
              </label>
              <input
                id="cover-subtitle-input"
                type="text"
                value={subtitle}
                onChange={(e) =>
                  onChangeCoverFields({ bookSubtitle: e.target.value })
                }
                placeholder="Es. Ricordi, incontri e vita vissuta"
                className="min-h-[44px] w-full rounded-lg border border-[#767066] bg-white px-3.5 py-2 text-sm text-[#141413] focus:border-[#7E3A1B] sm:text-[15px]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cover-tagline-input"
              className="mb-1 block text-sm font-medium text-[#141413]"
            >
              Frase breve sul fronte (facoltativa)
            </label>
            <input
              id="cover-tagline-input"
              type="text"
              value={tagline}
              onChange={(e) =>
                onChangeCoverFields({ coverTagline: e.target.value })
              }
              placeholder="Es. Una storia raccontata con il cuore, per chi verrà dopo"
              className="min-h-[44px] w-full rounded-lg border border-[#767066] bg-white px-3.5 py-2 text-sm text-[#141413] focus:border-[#7E3A1B] sm:text-[15px]"
            />
          </div>

          <div>
            <label
              htmlFor="cover-back-blurb"
              className="mb-1 block text-sm font-medium text-[#141413]"
            >
              Presentazione in quarta di copertina
            </label>
            <textarea
              id="cover-back-blurb"
              rows={3}
              value={coverAsset?.backCoverBlurb ?? defaultBackBlurb}
              onChange={(e) => void onUpdateBackCoverBlurb(e.target.value)}
              placeholder="Il testo che il lettore legge sul retro del libro in libreria..."
              className="w-full rounded-lg border border-[#767066] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#141413] focus:border-[#7E3A1B]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-2 block text-sm font-medium text-[#141413]">
                Colore della rilegatura
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(COVER_THEME_META) as CoverTheme[]).map((key) => {
                  const meta = COVER_THEME_META[key];
                  const selected = coverTheme === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onChangeCoverFields({ coverTheme: key })}
                      className={`flex min-h-[44px] items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
                        selected
                          ? 'border-[#181715] bg-[#EFE9DE] text-[#141413]'
                          : 'border-[#767066] bg-[#FAF9F5] text-[#3D3D3A] hover:bg-[#EFE9DE]/60'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 rounded-full border border-black/20"
                        style={{ backgroundColor: meta.bgHex }}
                      />
                      <span className="truncate">{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-sm font-medium text-[#141413]">
                Emblema (se senza tavola)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(COVER_MOTIF_LABELS) as CoverMotif[]).map((key) => {
                  const selected = coverMotif === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onChangeCoverFields({ coverMotif: key })}
                      className={`flex min-h-[44px] items-center justify-center rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-[#181715] bg-[#EFE9DE] text-[#141413]'
                          : 'border-[#767066] bg-[#FAF9F5] text-[#3D3D3A] hover:bg-[#EFE9DE]/60'
                      }`}
                    >
                      <span className="truncate">{COVER_MOTIF_LABELS[key]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {coverProposals.length > 0 && (
            <div className="mt-4 space-y-2.5 rounded-xl border border-[#767066] bg-[#EFE9DE]/75 p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-[#141413]">
                <BookOpen className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                <span>3 direzioni editoriali pensate per il tuo libro:</span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                {coverProposals.map((prop) => (
                  <div
                    key={prop.id}
                    className="flex flex-col justify-between rounded-lg border border-[#767066] bg-[#FAF9F5] p-3.5"
                  >
                    <div>
                      <p className="font-serif text-lg font-normal text-[#141413]">
                        {prop.title}
                      </p>
                      {prop.subtitle && (
                        <p className="mt-1 text-xs text-[#4E4B45]">{prop.subtitle}</p>
                      )}
                      {prop.artStyle && (
                        <p className="mt-1.5 text-[11px] font-medium uppercase tracking-wide text-[#7E3A1B]">
                          {COVER_ART_STYLE_LABELS[prop.artStyle]}
                        </p>
                      )}
                      <p className="mt-1.5 text-xs leading-relaxed text-[#3D3D3A]">
                        {prop.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (prop.artStyle) setSelectedArtStyle(prop.artStyle);
                        if (prop.artDirection) setRefinementNote(prop.artDirection);
                        onApplyCoverProposal(prop);
                      }}
                      className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#767066] bg-white px-3 py-1.5 text-xs font-medium text-[#141413] hover:border-[#7E3A1B] hover:bg-[#FAF2EE]"
                    >
                      <Check className="h-3.5 w-3.5 text-[#7E3A1B]" aria-hidden="true" />
                      <span>Applica questa idea</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
