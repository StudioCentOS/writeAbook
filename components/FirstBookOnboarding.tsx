'use client';

import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, Loader2, Sparkles } from 'lucide-react';
import { fetchWithFirebaseIdToken } from '@/lib/firebase';
import {
  PROJECT_FORMAT_LABELS,
  type OnboardingBlueprintResult,
  type OnboardingWizardInput,
  type ProjectFormat,
  type ProjectState,
} from '@/lib/editorial';
import {
  DEFAULT_COMIC_SPEC,
  WORK_TYPE_LABELS,
  type WorkType,
} from '@/lib/comicModel';
import MobileVoiceComposer from './MobileVoiceComposer';

interface FirstBookOnboardingProps {
  initialState: ProjectState;
  accountDisplayName?: string | null;
  googleWorkspaceAuthorized?: boolean;
  isSubmitting: boolean;
  onComplete: (
    input: OnboardingWizardInput,
    blueprint?: OnboardingBlueprintResult
  ) => Promise<void>;
  onSkip: () => Promise<void>;
}

const STYLE_OPTIONS = [
  'Semplice e diretto',
  'Caldo e colloquiale',
  'Narrativo e immersivo',
] as const;

const FORMAT_OPTIONS: ProjectFormat[] = [
  'libro_singolo',
  'multi_capitolo',
  'saga',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOnboardingBlueprintResult(
  value: unknown
): value is OnboardingBlueprintResult {
  if (!isRecord(value)) return false;

  const optionalStrings = [
    'suggestedTitle',
    'suggestedSubtitle',
    'suggestedTagline',
  ];
  if (
    optionalStrings.some(
      (key) => value[key] !== undefined && typeof value[key] !== 'string'
    )
  ) {
    return false;
  }

  const allowedThemes = ['lapis', 'avorio', 'bordeaux', 'bosco'];
  const allowedMotifs = ['penna', 'onde', 'bussola', 'ulivo', 'casa', 'nessuno'];
  if (
    (value.suggestedCoverTheme !== undefined &&
      !allowedThemes.includes(String(value.suggestedCoverTheme))) ||
    (value.suggestedCoverMotif !== undefined &&
      !allowedMotifs.includes(String(value.suggestedCoverMotif)))
  ) {
    return false;
  }

  return (
    typeof value.refinedStyleGuidelines === 'string' &&
    typeof value.plannedStructureSummary === 'string' &&
    Array.isArray(value.plannedChapters) &&
    value.plannedChapters.every(
      (chapter) =>
        isRecord(chapter) &&
        Number.isInteger(chapter.order) &&
        typeof chapter.title === 'string' &&
        typeof chapter.summary === 'string'
    ) &&
    typeof value.welcomeReply === 'string' &&
    Array.isArray(value.starterPrompts) &&
    value.starterPrompts.every((prompt) => typeof prompt === 'string')
  );
}

export default function FirstBookOnboarding({
  initialState,
  accountDisplayName,
  googleWorkspaceAuthorized = false,
  isSubmitting,
  onComplete,
  onSkip,
}: FirstBookOnboardingProps) {
  const [step, setStep] = useState(1);
  const [bookConcept, setBookConcept] = useState(initialState.registry.bookConcept || '');
  const [bookMeaning, setBookMeaning] = useState(initialState.registry.bookMeaning || '');
  const [authorName, setAuthorName] = useState(
    initialState.registry.authorName || accountDisplayName || ''
  );
  const [bookWorkingTitle, setBookWorkingTitle] = useState(
    initialState.registry.bookWorkingTitle === 'Nuovo Libro'
      ? ''
      : initialState.registry.bookWorkingTitle
  );
  const [writingStyle, setWritingStyle] = useState<string>('Caldo e colloquiale');
  const [projectFormat, setProjectFormat] = useState<ProjectFormat>(
    initialState.registry.projectFormat || 'libro_singolo'
  );
  const [workType, setWorkType] = useState<WorkType>(
    initialState.registry.workType === 'fumetto' ? 'fumetto' : 'libro'
  );
  const [comicPagesPerEpisode, setComicPagesPerEpisode] = useState<number>(
    initialState.registry.comicSpec.pagesPerEpisode || DEFAULT_COMIC_SPEC.pagesPerEpisode
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBusy = busy || isSubmitting;
  const progress = Math.round((step / 3) * 100);

  const finish = async () => {
    setError(null);
    setBusy(true);

    const input: OnboardingWizardInput = {
      authorName: authorName.trim(),
      bookWorkingTitle: bookWorkingTitle.trim(),
      bookSubtitle: initialState.registry.bookSubtitle || '',
      projectFormat,
      workType,
      comicSpec: {
        ...initialState.registry.comicSpec,
        pagesPerEpisode: Math.max(
          1,
          Math.min(200, Math.round(comicPagesPerEpisode || DEFAULT_COMIC_SPEC.pagesPerEpisode))
        ),
      },
      writingStyle,
      writingStyleCustom: '',
      bookConcept: bookConcept.trim(),
      bookMeaning: bookMeaning.trim(),
      writingGoals: initialState.registry.writingGoals || 'Completare il libro passo dopo passo.',
      dailyWritingFrequency:
        initialState.registry.dailyWritingFrequency || '1 volta al giorno (10-15 min)',
      informationTypes: initialState.registry.informationTypes || 'Contenuti da definire con l’autore',
      chapterTypesSummary: 'Organizza i contenuti in modo semplice in base all’argomento del libro, senza inventare episodi.',
      plannedChapterCount: 8,
      coverTheme: initialState.registry.coverTheme || 'lapis',
      coverMotif: initialState.registry.coverMotif || 'penna',
      coverTagline: initialState.registry.coverTagline || '',
    };

    let blueprint: OnboardingBlueprintResult | undefined;
    try {
      const response = await fetchWithFirebaseIdToken('/api/onboarding-blueprint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (response.ok) {
        const candidate: unknown = await response.json();
        if (isOnboardingBlueprintResult(candidate)) {
          blueprint = candidate;
        }
      }
    } catch {
      // Il setup locale resta valido: il libro viene salvato anche senza la proposta AI.
    }

    try {
      await onComplete(input, blueprint);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Non sono riuscito a salvare la configurazione. Riprova.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSkip = async () => {
    setError(null);
    setBusy(true);
    try {
      await onSkip();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Non sono riuscito a salvare. Riprova.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] overflow-y-auto bg-[#F6F2EA] text-[#292524]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-book-onboarding-title"
    >
      <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col px-4 py-5 sm:px-7 sm:py-8">
        <header className="flex items-center justify-between gap-3 border-b border-[#E2DACB] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white">
              <BookOpen className="h-6 w-6 text-[#2B4C7E]" aria-hidden="true" />
            </div>
            <div>
              <p className="font-serif text-xl font-bold">Il tuo primo libro</p>
              <p className="text-sm text-[#6B6258]">Tre passaggi semplici. Puoi cambiare tutto dopo.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSkip()}
            disabled={isBusy}
            className="min-h-[44px] rounded-lg px-3 text-sm font-semibold text-[#6B6258] underline underline-offset-4 disabled:opacity-50"
          >
            Inizio più tardi
          </button>
        </header>

        <div className="mt-5">
          <div className="flex items-center justify-between text-sm font-semibold">
            <span>Passaggio {step} di 3</span>
            <span className="tabular-nums">{progress}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E2DACB]">
            <div
              className="h-full rounded-full bg-[#2B4C7E] transition-[width] duration-300"
              style={{ width: progress + '%' }}
            />
          </div>
        </div>

        <main className="mt-5 flex-1 rounded-2xl border border-[#E2DACB] bg-white p-5 shadow-sm sm:p-7">
          {step === 1 && (
            <section className="space-y-5">
              <div>
                <h1 id="first-book-onboarding-title" className="font-serif text-2xl font-bold sm:text-3xl">
                  {workType === 'fumetto' ? 'Di che storia parla il tuo fumetto?' : 'Di cosa vuoi parlare nel tuo libro?'}
                </h1>
                <p className="mt-2 text-base leading-relaxed text-[#625B53]">
                  {workType === 'fumetto'
                    ? 'Racconta la storia, i personaggi e come finisce. Anche poche frasi vanno bene.'
                    : 'Puoi raccontare a voce, senza preparare un testo. Anche poche frasi vanno bene.'}
                </p>
              </div>

              <MobileVoiceComposer
                id="first-book-idea"
                value={bookConcept}
                onChange={setBookConcept}
                onSubmit={() => {
                  setError(null);
                  setStep(2);
                }}
                isSubmitting={isBusy}
                placeholder="Per esempio: vorrei raccontare la mia vita, la mia famiglia, il mio lavoro o una storia che conosco..."
                submitLabel="Continua"
                largeTextMode
              />

              <button
                type="button"
                onClick={() => {
                  setBookConcept((current) =>
                    current.trim() || 'Da definire insieme durante la prima conversazione.'
                  );
                  setStep(2);
                }}
                disabled={isBusy}
                className="min-h-[48px] w-full rounded-xl border border-[#E2DACB] bg-[#F6F2EA] px-4 py-3 text-base font-semibold text-[#3F3A34] disabled:opacity-50"
              >
                Non ho ancora un’idea precisa
              </button>
            </section>
          )}

          {step === 2 && (
            <section className="space-y-5">
              <div>
                <h1 id="first-book-onboarding-title" className="font-serif text-2xl font-bold sm:text-3xl">
                  Cosa vuoi lasciare a chi lo leggerà?
                </h1>
                <p className="mt-2 text-base leading-relaxed text-[#625B53]">
                  Puoi scrivere una frase oppure scegliere uno spunto. È facoltativo.
                </p>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  'Conservare i ricordi per la famiglia',
                  'Raccontare ciò che ho imparato',
                  'Lasciare un messaggio importante',
                  'Condividere una storia con i lettori',
                ].map((option) => {
                  const selected = bookMeaning === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setBookMeaning(selected ? '' : option)}
                      disabled={isBusy}
                      className={
                        'min-h-[58px] rounded-xl border px-4 py-3 text-left text-base font-semibold transition-colors ' +
                        (selected
                          ? 'border-[#2B4C7E] bg-[#EDF2F8] text-[#203B61]'
                          : 'border-[#E2DACB] bg-[#FAF8F3] text-[#3F3A34]')
                      }
                    >
                      <span className="flex items-center gap-2">
                        {selected && <Check className="h-5 w-5 shrink-0" aria-hidden="true" />}
                        {option}
                      </span>
                    </button>
                  );
                })}
              </div>

              <label htmlFor="first-book-meaning" className="block text-base font-semibold text-[#292524]">
                Oppure raccontalo con parole tue
              </label>
              <textarea
                id="first-book-meaning"
                value={bookMeaning}
                onChange={(event) => setBookMeaning(event.target.value)}
                rows={4}
                placeholder="Che cosa vorresti che una persona capisse o ricordasse dopo aver letto il libro?"
                disabled={isBusy}
                className="w-full rounded-xl border border-[#D8CFC0] bg-[#FAF8F3] p-4 text-base leading-relaxed text-[#292524] placeholder:text-[#8A8177] focus:border-[#2B4C7E] focus:outline-none"
              />
            </section>
          )}

          {step === 3 && (
            <section className="space-y-5">
              <div>
                <p className="mb-2 text-base font-semibold">Che cosa stai creando?</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['libro', 'fumetto'] as WorkType[]).map((option) => {
                    const selected = workType === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setWorkType(option)}
                        disabled={isBusy}
                        className={`min-h-[52px] rounded-xl border px-4 py-3 text-left text-base font-semibold transition-colors ${
                          selected
                            ? 'border-[#2B4C7E] bg-[#2B4C7E] text-[#FCFBF7]'
                            : 'border-[#E2DACB] bg-[#FAF8F3] text-[#3F3A34]'
                        }`}
                      >
                        {WORK_TYPE_LABELS[option]}
                      </button>
                    );
                  })}
                </div>
                {workType === 'fumetto' && (
                  <div className="mt-3">
                    <label
                      htmlFor="first-book-pages-per-episode"
                      className="block text-base font-semibold"
                    >
                      Quante tavole per episodio?
                    </label>
                    <input
                      id="first-book-pages-per-episode"
                      type="number"
                      min={1}
                      max={200}
                      value={comicPagesPerEpisode}
                      onChange={(event) =>
                        setComicPagesPerEpisode(
                          Math.max(1, Math.min(200, Number(event.target.value) || 1))
                        )
                      }
                      disabled={isBusy}
                      className="mt-1 min-h-[48px] w-32 rounded-xl border border-[#D8CFC0] bg-[#FAF8F3] px-4 py-2 text-base focus:border-[#2B4C7E] focus:outline-none"
                    />
                  </div>
                )}
              </div>
              <div>
                <h1 id="first-book-onboarding-title" className="font-serif text-2xl font-bold sm:text-3xl">
                  Prepariamo il tuo spazio
                </h1>
                <p className="mt-2 text-base leading-relaxed text-[#625B53]">
                  Abbiamo recuperato il tuo nome dall’account. Controllalo e, se vuoi, scegli un titolo.
                </p>
              </div>

              <div className="space-y-2">
                <label htmlFor="first-book-author" className="block text-base font-semibold">
                  Nome dell’autore
                </label>
                <input
                  id="first-book-author"
                  value={authorName}
                  onChange={(event) => setAuthorName(event.target.value)}
                  autoComplete="name"
                  disabled={isBusy}
                  placeholder="Nome e cognome"
                  className="min-h-[52px] w-full rounded-xl border border-[#D8CFC0] bg-[#FAF8F3] px-4 py-3 text-base focus:border-[#2B4C7E] focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="first-book-title" className="block text-base font-semibold">
                  {workType === 'fumetto' ? 'Titolo del fumetto' : 'Titolo del libro'}{' '}
                  <span className="font-normal text-[#756D63]">(facoltativo)</span>
                </label>
                <input
                  id="first-book-title"
                  value={bookWorkingTitle}
                  onChange={(event) => setBookWorkingTitle(event.target.value)}
                  disabled={isBusy}
                  placeholder="Puoi deciderlo anche più avanti"
                  className="min-h-[52px] w-full rounded-xl border border-[#D8CFC0] bg-[#FAF8F3] px-4 py-3 text-base focus:border-[#2B4C7E] focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <p className="text-base font-semibold">Che tipo di libro immagini?</p>
                <div className="grid gap-2">
                  {FORMAT_OPTIONS.map((format) => (
                    <button
                      key={format}
                      type="button"
                      onClick={() => setProjectFormat(format)}
                      disabled={isBusy}
                      className={
                        'flex min-h-[50px] items-center justify-between rounded-xl border px-4 py-3 text-left text-base font-semibold ' +
                        (projectFormat === format
                          ? 'border-[#2B4C7E] bg-[#EDF2F8] text-[#203B61]'
                          : 'border-[#E2DACB] bg-[#FAF8F3] text-[#3F3A34]')
                      }
                    >
                      <span>{PROJECT_FORMAT_LABELS[format]}</span>
                      {projectFormat === format && (
                        <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-base font-semibold">Come preferisci che sia scritto?</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {STYLE_OPTIONS.map((style) => (
                    <button
                      key={style}
                      type="button"
                      onClick={() => setWritingStyle(style)}
                      disabled={isBusy}
                      className={
                        'min-h-[52px] rounded-xl border px-3 py-3 text-left text-sm font-semibold ' +
                        (writingStyle === style
                          ? 'border-[#2F6649] bg-[#EDF4EE] text-[#244C36]'
                          : 'border-[#E2DACB] bg-[#FAF8F3] text-[#3F3A34]')
                      }
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-4 text-sm leading-relaxed text-[#625B53]">
                <span className="flex items-center gap-2 font-semibold text-[#292524]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Ci occupiamo noi della preparazione
                </span>
                Prepareremo la prima scaletta e la scheda del libro. Potrai correggere o cambiare ogni scelta.
              </div>

              <div className="rounded-xl border border-[#E2DACB] bg-white p-4 text-sm leading-relaxed text-[#625B53]">
                <span className="font-semibold text-[#292524]">Il tuo archivio Google</span>
                {googleWorkspaceAuthorized ? (
                  <p className="mt-1">
                    Dopo aver creato il libro, prepareremo una cartella privata su Google Drive e un taccuino vuoto su NotebookLM. I tuoi ricordi e i capitoli non verranno inviati: deciderai tu quando sincronizzarli.
                  </p>
                ) : (
                  <p className="mt-1">
                    Potrai collegare Google Drive e NotebookLM più avanti dalla sezione «Stampa e Salva». Il libro verrà comunque conservato nel tuo account.
                  </p>
                )}
              </div>
            </section>
          )}

          {error && (
            <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800">
              {error}
            </div>
          )}
        </main>

        <footer className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setStep((current) => Math.max(1, current - 1));
            }}
            disabled={isBusy || step === 1}
            className="inline-flex min-h-[50px] items-center gap-2 rounded-xl border border-[#D8CFC0] bg-white px-5 py-3 text-base font-semibold text-[#3F3A34] disabled:opacity-40"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            Indietro
          </button>

          {step === 2 ? (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep(3);
              }}
              disabled={isBusy}
              className="inline-flex min-h-[50px] items-center gap-2 rounded-xl bg-[#2B4C7E] px-6 py-3 text-base font-semibold text-white disabled:opacity-50"
            >
              Continua
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : step === 1 ? null : (
            <button
              type="button"
              onClick={() => void finish()}
              disabled={isBusy || !authorName.trim()}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-xl bg-[#2F6649] px-6 py-3 text-base font-semibold text-white disabled:opacity-50"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  Preparazione in corso...
                </>
              ) : (
                <>
                  Crea il mio libro
                  <Check className="h-5 w-5" aria-hidden="true" />
                </>
              )}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
