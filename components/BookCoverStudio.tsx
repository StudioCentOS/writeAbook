'use client';

import React, { useState } from 'react';
import {
  Check,
  Compass,
  Download,
  Feather,
  Home,
  Leaf,
  Loader2,
  Sparkles,
  Waves,
} from 'lucide-react';
import {
  COVER_MOTIF_LABELS,
  COVER_THEME_META,
  getDisplayAuthorName,
  type CoverMotif,
  type CoverProposal,
  type CoverTheme,
} from '@/lib/editorial';
import { generateBookCoverPngDataUrl } from '@/lib/coverCanvas';
import { sanitizeDriveFilenamePart } from '@/lib/googleDrive';

interface BookCoverStudioProps {
  authorName: string;
  title: string;
  subtitle: string;
  tagline: string;
  coverTheme: CoverTheme;
  coverMotif: CoverMotif;
  coverProposals: CoverProposal[];
  isGeneratingCovers: boolean;
  onChangeCoverFields: (patch: {
    bookWorkingTitle?: string;
    bookSubtitle?: string;
    coverTagline?: string;
    coverTheme?: CoverTheme;
    coverMotif?: CoverMotif;
  }) => void;
  onRequestCoverProposals: () => void;
  onApplyCoverProposal: (proposal: CoverProposal) => void;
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
  coverProposals,
  isGeneratingCovers,
  onChangeCoverFields,
  onRequestCoverProposals,
  onApplyCoverProposal,
}: BookCoverStudioProps) {
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);
  const theme = COVER_THEME_META[coverTheme];

  const displayAuthor = getDisplayAuthorName(authorName);

  const handleDownloadPng = () => {
    const url = generateBookCoverPngDataUrl({
      authorName: displayAuthor,
      title,
      subtitle,
      tagline,
      coverTheme,
      coverMotif,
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
      'Copertina pronta (1600x2400 PNG) scaricata! Puoi usarla direttamente per Amazon KDP, stampa o Google Drive.'
    );
  };

  return (
    <section className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-4 sm:p-5">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <div className="mx-auto w-full max-w-[240px] shrink-0 lg:mx-0">
          <div
            className="relative flex aspect-[2/3] flex-col justify-between overflow-hidden rounded-r-xl rounded-l-sm border border-black/15 p-6 shadow-[8px_12px_28px_rgba(28,25,23,0.16)] transition-colors duration-300"
            style={{ backgroundColor: theme.bgHex, color: theme.textHex }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-3.5 bg-gradient-to-r from-black/25 via-black/10 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-3 rounded-sm border opacity-35"
              style={{ borderColor: theme.accentHex }}
            />

            <div className="relative z-10 pt-2 text-center">
              <p
                className="text-xs font-semibold uppercase tracking-[0.18em]"
                style={{ color: theme.accentHex }}
              >
                {displayAuthor}
              </p>
              <div
                className="mx-auto mt-2.5 h-0.5 w-10 opacity-75"
                style={{ backgroundColor: theme.accentHex }}
              />
            </div>

            <div className="relative z-10 my-auto px-1 text-center">
              {coverMotif !== 'nessuno' && (
                <div
                  className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border"
                  style={{ borderColor: `${theme.accentHex}66` }}
                >
                  <MotifIcon motif={coverMotif} color={theme.accentHex} />
                </div>
              )}
              <h3 className="break-words font-serif text-2xl font-bold leading-tight tracking-tight">
                {title || 'Il Mio Libro'}
              </h3>
              {subtitle && (
                <p
                  className="mt-2.5 text-sm leading-snug"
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
                  className="text-[11px] uppercase tracking-widest opacity-75"
                  style={{ color: theme.subtitleHex }}
                >
                  Bozza di copertina
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#D8CFC0] bg-[#F6F2EA] px-4 py-2 text-sm font-semibold text-[#292524] transition-colors hover:bg-[#EFEAE0]"
          >
            <Download className="h-4 w-4 text-[#2B4C7E]" aria-hidden="true" />
            <span>Scarica copertina (PNG)</span>
          </button>

          {downloadFeedback && (
            <p className="mt-2 text-xs leading-relaxed text-[#2F6649]">
              {downloadFeedback}
            </p>
          )}
        </div>

        <div className="flex-1 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-bold text-[#292524]">
                La tua Copertina
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[#57534E]">
                Questa copertina si aggiorna da sola con le tue storie, ma puoi cambiarla quando vuoi.
              </p>
            </div>
            <button
              type="button"
              onClick={onRequestCoverProposals}
              disabled={isGeneratingCovers}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#2B4C7E] px-4 py-2 text-sm font-semibold text-[#FCFBF7] transition-colors hover:bg-[#1E3A63] disabled:opacity-60"
            >
              {isGeneratingCovers ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Cerco 3 idee...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Proponi 3 titoli e copertina</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cover-title-input"
                className="mb-1 block text-sm font-semibold text-[#292524]"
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
                className="min-h-[42px] w-full rounded-xl border border-[#D8CFC0] bg-[#F6F2EA] px-3.5 py-2 text-sm text-[#292524] focus:border-[#2B4C7E] focus:bg-[#FCFBF7] sm:text-[15px]"
              />
            </div>

            <div>
              <label
                htmlFor="cover-subtitle-input"
                className="mb-1 block text-sm font-semibold text-[#292524]"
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
                className="min-h-[42px] w-full rounded-xl border border-[#D8CFC0] bg-[#F6F2EA] px-3.5 py-2 text-sm text-[#292524] focus:border-[#2B4C7E] focus:bg-[#FCFBF7] sm:text-[15px]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cover-tagline-input"
              className="mb-1 block text-sm font-semibold text-[#292524]"
            >
              Frase breve in basso (facoltativa)
            </label>
            <input
              id="cover-tagline-input"
              type="text"
              value={tagline}
              onChange={(e) =>
                onChangeCoverFields({ coverTagline: e.target.value })
              }
              placeholder="Es. Una storia raccontata con il cuore, per chi verrà dopo"
              className="min-h-[42px] w-full rounded-xl border border-[#D8CFC0] bg-[#F6F2EA] px-3.5 py-2 text-sm text-[#292524] focus:border-[#2B4C7E] focus:bg-[#FCFBF7] sm:text-[15px]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-2 block text-sm font-semibold text-[#292524]">
                Colore della copertina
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
                      className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors ${
                        selected
                          ? 'border-[#2B4C7E] bg-[#EDF2F8] text-[#2B4C7E]'
                          : 'border-[#E2DACB] bg-[#F6F2EA] text-[#292524] hover:bg-[#FCFBF7]'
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
              <span className="mb-2 block text-sm font-semibold text-[#292524]">
                Simbolo in copertina
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(COVER_MOTIF_LABELS) as CoverMotif[]).map((key) => {
                  const selected = coverMotif === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onChangeCoverFields({ coverMotif: key })}
                      className={`flex min-h-[42px] items-center justify-center rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-[#2B4C7E] bg-[#EDF2F8] text-[#2B4C7E]'
                          : 'border-[#E2DACB] bg-[#F6F2EA] text-[#292524] hover:bg-[#FCFBF7]'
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
            <div className="mt-4 space-y-2.5 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-4">
              <p className="text-sm font-semibold text-[#2B4C7E]">
                Proposte di copertina pensate per te (scegli se provarne una):
              </p>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                {coverProposals.map((prop) => (
                  <div
                    key={prop.id}
                    className="flex flex-col justify-between rounded-xl border border-[#E2DACB] bg-[#FCFBF7] p-3.5"
                  >
                    <div>
                      <p className="font-serif text-base font-bold text-[#292524]">
                        {prop.title}
                      </p>
                      {prop.subtitle && (
                        <p className="mt-1 text-xs text-[#57534E]">
                          {prop.subtitle}
                        </p>
                      )}
                      <p className="mt-2 text-xs leading-relaxed text-[#57534E]">
                        {prop.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onApplyCoverProposal(prop)}
                      className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#2B4C7E]/40 bg-[#FCFBF7] px-3 py-1.5 text-xs font-semibold text-[#2B4C7E] hover:bg-[#EDF2F8]"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Prova questa copertina</span>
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
