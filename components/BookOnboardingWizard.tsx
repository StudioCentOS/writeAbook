'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Compass,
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
  DAILY_FREQUENCY_OPTIONS,
  INFORMATION_TYPE_OPTIONS,
  PROJECT_FORMAT_DESCRIPTIONS,
  PROJECT_FORMAT_LABELS,
  WRITING_GOAL_OPTIONS,
  WRITING_STYLE_OPTIONS,
  getDisplayAuthorName,
  getDisplayBookTitle,
  type CoverMotif,
  type CoverTheme,
  type OnboardingBlueprintResult,
  type OnboardingWizardInput,
  type ProjectFormat,
  type ProjectState,
} from '@/lib/editorial';
import MobileVoiceComposer from './MobileVoiceComposer';

interface BookOnboardingWizardProps {
  initialState: ProjectState;
  isSubmitting: boolean;
  onComplete: (
    input: OnboardingWizardInput,
    blueprint?: OnboardingBlueprintResult
  ) => Promise<void>;
  onSkip: () => void;
}

const CHAPTER_TYPE_PRESETS = [
  'Cronologici (dall’inizio fino a oggi)',
  'Tematici (un argomento chiaro per capitolo)',
  'Episodi e storie brevi indipendenti',
  'Guida pratica passo dopo passo',
] as const;

function CoverMotifIcon({ motif, color }: { motif: CoverMotif; color: string }) {
  const props = { className: 'h-6 w-6', style: { color }, 'aria-hidden': true as const };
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

function splitListString(raw: string): string[] {
  return raw
    .split(/[,;•\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function BookOnboardingWizard({
  initialState,
  isSubmitting,
  onComplete,
  onSkip,
}: BookOnboardingWizardProps) {
  const reg = initialState.registry;

  const [step, setStep] = useState<number>(1);
  const totalSteps = 6;
  const REVIEW_STEP = 7;

  // Riepilogo finale: Format, Title, Author
  const [projectFormat, setProjectFormat] = useState<ProjectFormat>(
    reg.projectFormat || 'libro_singolo'
  );
  const [seriesName, setSeriesName] = useState(reg.seriesName || '');
  const [volumeNumber, setVolumeNumber] = useState<number>(reg.volumeNumber || 1);
  const [bookWorkingTitle, setBookWorkingTitle] = useState(
    reg.bookWorkingTitle === 'Nuovo Libro' ? '' : reg.bookWorkingTitle
  );
  const [authorName, setAuthorName] = useState(reg.authorName || '');

  // Passo 2: Testo di partenza — Passo 6: Tipi di informazioni
  const [bookConcept, setBookConcept] = useState(reg.bookConcept || '');
  const [selectedInfoTypes, setSelectedInfoTypes] = useState<string[]>(() => {
    const parsed = splitListString(reg.informationTypes || '');
    return parsed.length > 0 ? parsed : ['Ricordi personali ed emozioni'];
  });
  const [customInfoNote, setCustomInfoNote] = useState('');

  // Passo 3: Significato profondo — Passo 4: Obiettivi
  const [bookMeaning, setBookMeaning] = useState(reg.bookMeaning || '');
  const [selectedGoals, setSelectedGoals] = useState<string[]>(() =>
    splitListString(reg.writingGoals || '')
  );
  const [customGoalNote, setCustomGoalNote] = useState('');

  // Passo 1: Stile di scrittura — Passo 5: Frequenza quotidiana
  const [writingStyle, setWritingStyle] = useState<string>(() => {
    const matched = WRITING_STYLE_OPTIONS.find((opt) =>
      (reg.styleGuidelines || '').toLowerCase().includes(opt.toLowerCase())
    );
    return matched || WRITING_STYLE_OPTIONS[1];
  });
  const [writingStyleCustom, setWritingStyleCustom] = useState('');
  const [dailyWritingFrequency, setDailyWritingFrequency] = useState<string>(
    reg.dailyWritingFrequency || DAILY_FREQUENCY_OPTIONS[0]
  );

  // Riepilogo finale: Chapter Types, Count & Live Cover Preview
  const [plannedChapterCount, setPlannedChapterCount] = useState<number>(
    reg.plannedChapterCount || 8
  );
  const [chapterTypesSummary, setChapterTypesSummary] = useState(
    reg.plannedStructure || CHAPTER_TYPE_PRESETS[0]
  );
  const [coverTheme, setCoverTheme] = useState<CoverTheme>(reg.coverTheme || 'lapis');
  const [coverMotif, setCoverMotif] = useState<CoverMotif>(reg.coverMotif || 'penna');
  const [coverTagline, setCoverTagline] = useState(reg.coverTagline || '');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isGeneratingBlueprint, setIsGeneratingBlueprint] = useState(false);

  const toggleMultiChoice = (
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    value: string
  ) => {
    setList((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  const handleFinish = async () => {
    setStatusError(null);
    setIsGeneratingBlueprint(true);

    const combinedInfo = [...selectedInfoTypes, customInfoNote.trim()]
      .filter(Boolean)
      .join(', ');
    const combinedGoals = [...selectedGoals, customGoalNote.trim()]
      .filter(Boolean)
      .join(', ');

    const payload: OnboardingWizardInput = {
      authorName: authorName.trim(),
      bookWorkingTitle: bookWorkingTitle.trim() || 'Nuovo Libro',
      bookSubtitle: reg.bookSubtitle || '',
      seriesName: seriesName.trim(),
      volumeNumber: Math.max(1, Math.round(volumeNumber || 1)),
      projectFormat,
      writingStyle,
      writingStyleCustom: writingStyleCustom.trim(),
      bookConcept: bookConcept.trim(),
      bookMeaning: bookMeaning.trim(),
      writingGoals: combinedGoals,
      dailyWritingFrequency,
      informationTypes: combinedInfo || 'Ricordi personali ed esperienze',
      chapterTypesSummary: chapterTypesSummary.trim(),
      plannedChapterCount: Math.max(1, Math.min(20, plannedChapterCount)),
      coverTheme,
      coverMotif,
      coverTagline: coverTagline.trim(),
    };

    let blueprint: OnboardingBlueprintResult | undefined;
    try {
      const res = await fetch('/api/onboarding-blueprint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        blueprint = (await res.json()) as OnboardingBlueprintResult;
      }
    } catch {
      // Fallback locale automatico garantito da applyOnboardingBlueprint
    }

    try {
      await onComplete(payload, blueprint);
    } catch (err) {
      setStatusError(
        err instanceof Error
          ? err.message
          : 'Errore nel salvataggio della configurazione. Riprova.'
      );
    } finally {
      setIsGeneratingBlueprint(false);
    }
  };

  const themeMeta = COVER_THEME_META[coverTheme];
  const previewTitle = getDisplayBookTitle(bookWorkingTitle);
  const previewAuthor = getDisplayAuthorName(authorName);
  const busy = isSubmitting || isGeneratingBlueprint;
  const isReviewStep = step === REVIEW_STEP;
  const progressPercent = isReviewStep ? 100 : Math.round((step / (totalSteps + 1)) * 100);

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#FAF8F4] text-[#111827]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-wizard-title"
    >
      <div className="mx-auto flex min-h-full max-w-4xl flex-col px-4 py-6 sm:px-8 sm:py-10">
        {/* Top editorial bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D6CEBE] pb-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-6 w-6 text-[#1E3A8A]" aria-hidden="true" />
            <span className="font-serif text-lg font-bold text-[#111827] sm:text-xl">
              Configura il tuo nuovo libro
            </span>
          </div>

          <button
            type="button"
            onClick={onSkip}
            disabled={busy}
            className="min-h-[44px] rounded-xl px-3 py-1.5 text-[15px] font-bold text-[#374151] underline underline-offset-4 hover:text-[#111827] disabled:opacity-50"
          >
            Salta configurazione e inizia subito
          </button>
        </div>

        {/* Hairline Step Progress */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-[15px] font-bold text-[#374151]">
            <span className="text-[#172554] tabular-nums">
              {isReviewStep ? 'Riepilogo finale' : `Passo ${step} di ${totalSteps}`}
            </span>
            <span className="tabular-nums">
              {progressPercent}% completato
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#D6CEBE]">
            <div
              className="h-full bg-[#1E3A8A] transition-[width] duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Main Card */}
        <div className="mt-6 flex-1 rounded-2xl border-2 border-[#D6CEBE] bg-white p-5 sm:p-8">
          {step === REVIEW_STEP && (
            <div className="space-y-6">
              <div>
                <h1
                  id="onboarding-wizard-title"
                  className="font-serif text-2xl font-bold text-[#111827] sm:text-3xl"
                >
                  Riepilogo: formato, capitoli e copertina
                </h1>
                <p className="mt-1.5 text-[16px] leading-relaxed text-[#374151]">
                  Scegli se stai scrivendo un libro singolo, una saga in più volumi o una raccolta di capitoli. Potrai sempre cambiare idea.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {(Object.keys(PROJECT_FORMAT_LABELS) as ProjectFormat[]).map((fmt) => {
                  const selected = projectFormat === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setProjectFormat(fmt)}
                      className={`flex min-h-[112px] flex-col justify-between rounded-2xl border-2 p-4 text-left transition-colors ${
                        selected
                          ? 'border-[#1E3A8A] bg-[#EEF2FF]'
                          : 'border-[#D6CEBE] bg-[#FAF8F4] hover:border-[#1E3A8A]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-serif text-[18px] font-bold text-[#111827]">
                          {PROJECT_FORMAT_LABELS[fmt]}
                        </span>
                        {selected && (
                          <Check className="h-5 w-5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
                        )}
                      </div>
                      <p className="mt-2 text-[14px] leading-relaxed text-[#374151]">
                        {PROJECT_FORMAT_DESCRIPTIONS[fmt]}
                      </p>
                    </button>
                  );
                })}
              </div>

              {projectFormat === 'saga' && (
                <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#D6CEBE] bg-[#FAF8F4] p-4 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="onboard-series-name"
                      className="mb-1 block text-[15px] font-bold text-[#111827]"
                    >
                      Nome della saga o collana
                    </label>
                    <input
                      id="onboard-series-name"
                      type="text"
                      value={seriesName}
                      onChange={(e) => setSeriesName(e.target.value)}
                      placeholder="Es. Le Cronache del Vento"
                      className="min-h-[48px] w-full rounded-xl border-2 border-[#D6CEBE] bg-white px-3.5 py-2 text-[16px] text-[#111827]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="onboard-volume-num"
                      className="mb-1 block text-[15px] font-bold text-[#111827]"
                    >
                      Numero volume
                    </label>
                    <input
                      id="onboard-volume-num"
                      type="number"
                      min={1}
                      max={99}
                      value={volumeNumber}
                      onChange={(e) => setVolumeNumber(Math.max(1, Number(e.target.value) || 1))}
                      className="min-h-[48px] w-full rounded-xl border-2 border-[#D6CEBE] bg-white px-3.5 py-2 text-[16px] font-bold text-[#111827] tabular-nums"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="onboard-book-title"
                    className="mb-1 block text-[15px] font-bold text-[#111827]"
                  >
                    Titolo provvisorio (facoltativo)
                  </label>
                  <input
                    id="onboard-book-title"
                    type="text"
                    value={bookWorkingTitle}
                    onChange={(e) => setBookWorkingTitle(e.target.value)}
                    placeholder="Es. Il mio viaggio fin qui"
                    className="min-h-[48px] w-full rounded-xl border-2 border-[#D6CEBE] bg-[#FAF8F4] px-3.5 py-2 text-[16px] text-[#111827] focus:border-[#1E3A8A] focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="onboard-author-name"
                    className="mb-1 block text-[15px] font-bold text-[#111827]"
                  >
                    Nome dell’autore in copertina (facoltativo)
                  </label>
                  <input
                    id="onboard-author-name"
                    type="text"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Es. Mario Rossi (o pseudonimo)"
                    className="min-h-[48px] w-full rounded-xl border-2 border-[#D6CEBE] bg-[#FAF8F4] px-3.5 py-2 text-[16px] text-[#111827] focus:border-[#1E3A8A] focus:bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h1
                  id="onboarding-wizard-title"
                  className="font-serif text-2xl font-bold text-[#111827] sm:text-3xl"
                >
                  Il testo di partenza
                </h1>
                <p className="mt-1.5 text-[16px] leading-relaxed text-[#374151]">
                  Raccontami in poche righe l’idea centrale del libro: parlare al microfono qui è il modo più comodo.
                </p>
              </div>

              <div>
                <label
                  htmlFor="onboard-concept-input"
                  className="mb-2 block text-[15px] font-bold text-[#111827]"
                >
                  Di cosa parlerà il testo? (puoi parlare al microfono o scrivere)
                </label>
                <MobileVoiceComposer
                  id="onboard-concept-input"
                  value={bookConcept}
                  onChange={setBookConcept}
                  onSubmit={() => setStep(3)}
                  isSubmitting={false}
                  placeholder="Es. Un libro che racconta esperienze di vita, incontri e lezioni pratiche..."
                  submitLabel="Avanti"
                />
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-6">
              <div>
                <h1
                  id="onboarding-wizard-title"
                  className="font-serif text-2xl font-bold text-[#111827] sm:text-3xl"
                >
                  Quali informazioni conterrà il libro?
                </h1>
                <p className="mt-1.5 text-[16px] leading-relaxed text-[#374151]">
                  Scegli i tipi di contenuto che userai nei capitoli: posso mescolarne più di uno.
                </p>
              </div>

              <div>
                <p className="mb-2 text-[15px] font-bold text-[#111827]">
                  Quali saranno le informazioni contenute nel libro? (puoi sceglierne più di una)
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {INFORMATION_TYPE_OPTIONS.map((infoOpt) => {
                    const selected = selectedInfoTypes.includes(infoOpt);
                    return (
                      <button
                        key={infoOpt}
                        type="button"
                        onClick={() =>
                          toggleMultiChoice(selectedInfoTypes, setSelectedInfoTypes, infoOpt)
                        }
                        className={`flex min-h-[48px] items-center gap-2.5 rounded-xl border-2 px-3.5 py-2 text-left text-[15px] font-bold transition-colors ${
                          selected
                            ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                            : 'border-[#D6CEBE] bg-[#FAF8F4] text-[#111827] hover:border-[#1E3A8A]'
                        }`}
                      >
                        <Check
                          className={`h-4 w-4 shrink-0 ${selected ? 'opacity-100' : 'opacity-25'}`}
                          aria-hidden="true"
                        />
                        <span>{infoOpt}</span>
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={customInfoNote}
                  onChange={(e) => setCustomInfoNote(e.target.value)}
                  aria-label="Altre informazioni da includere"
                  placeholder="Altro tipo di informazione (es. lettere d’epoca, ricette, schede tecniche)..."
                  className="mt-3 min-h-[48px] w-full rounded-xl border-2 border-[#D6CEBE] bg-[#FAF8F4] px-3.5 py-2 text-[15px] text-[#111827] focus:border-[#1E3A8A] focus:bg-white"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h1
                  id="onboarding-wizard-title"
                  className="font-serif text-2xl font-bold text-[#111827] sm:text-3xl"
                >
                  Il significato profondo
                </h1>
                <p className="mt-1.5 text-[16px] leading-relaxed text-[#374151]">
                  Capire il senso di questo libro aiuta l’assistente a scrivere ogni capitolo con la giusta direzione e sensibilità.
                </p>
              </div>

              <div>
                <label
                  htmlFor="onboard-meaning-input"
                  className="mb-1.5 block text-[15px] font-bold text-[#111827]"
                >
                  Qual è il significato profondo che vuoi trasmettere al lettore?
                </label>
                <textarea
                  id="onboard-meaning-input"
                  rows={3}
                  value={bookMeaning}
                  onChange={(e) => setBookMeaning(e.target.value)}
                  placeholder="Es. Mostrare che anche nei momenti difficili si può ricominciare con coraggio e ironia..."
                  className="w-full rounded-xl border-2 border-[#D6CEBE] bg-[#FAF8F4] p-3.5 text-[16px] leading-relaxed text-[#111827] focus:border-[#1E3A8A] focus:bg-white"
                />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6">
              <div>
                <h1
                  id="onboarding-wizard-title"
                  className="font-serif text-2xl font-bold text-[#111827] sm:text-3xl"
                >
                  I tuoi obiettivi
                </h1>
                <p className="mt-1.5 text-[16px] leading-relaxed text-[#374151]">
                  Cosa vuoi ottenere da questo libro? Scegli gli obiettivi che senti tuoi.
                </p>
              </div>

              <div>
                <p className="mb-2 text-[15px] font-bold text-[#111827]">
                  Quali sono i tuoi obiettivi principali? (scegli quelli che senti tuoi)
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {WRITING_GOAL_OPTIONS.map((goal) => {
                    const selected = selectedGoals.includes(goal);
                    return (
                      <button
                        key={goal}
                        type="button"
                        onClick={() => toggleMultiChoice(selectedGoals, setSelectedGoals, goal)}
                        className={`flex min-h-[48px] items-center gap-2.5 rounded-xl border-2 px-3.5 py-2 text-left text-[15px] font-bold transition-colors ${
                          selected
                            ? 'border-[#14532D] bg-[#14532D] text-white'
                            : 'border-[#D6CEBE] bg-[#FAF8F4] text-[#111827] hover:border-[#14532D]'
                        }`}
                      >
                        <Check
                          className={`h-4 w-4 shrink-0 ${selected ? 'opacity-100' : 'opacity-25'}`}
                          aria-hidden="true"
                        />
                        <span>{goal}</span>
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={customGoalNote}
                  onChange={(e) => setCustomGoalNote(e.target.value)}
                  aria-label="Altri obiettivi personali"
                  placeholder="Altro obiettivo personale (es. completare la prima bozza in 3 mesi)..."
                  className="mt-3 min-h-[48px] w-full rounded-xl border-2 border-[#D6CEBE] bg-[#FAF8F4] px-3.5 py-2 text-[15px] text-[#111827] focus:border-[#1E3A8A] focus:bg-white"
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h1
                  id="onboarding-wizard-title"
                  className="font-serif text-2xl font-bold text-[#111827] sm:text-3xl"
                >
                  Il tuo stile di scrittura
                </h1>
                <p className="mt-1.5 text-[16px] leading-relaxed text-[#374151]">
                  Così imposto subito il tono della voce con cui riscriveremo i capitoli.
                </p>
              </div>

              <div>
                <p className="mb-2 text-[15px] font-bold text-[#111827]">
                  Come vuoi che suoni la tua voce nei testi?
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {WRITING_STYLE_OPTIONS.map((styleOpt) => {
                    const selected = writingStyle === styleOpt;
                    return (
                      <button
                        key={styleOpt}
                        type="button"
                        onClick={() => setWritingStyle(styleOpt)}
                        className={`flex min-h-[50px] items-center justify-between gap-2 rounded-xl border-2 px-3.5 py-2 text-left text-[15px] font-bold transition-colors ${
                          selected
                            ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                            : 'border-[#D6CEBE] bg-[#FAF8F4] text-[#111827] hover:border-[#1E3A8A]'
                        }`}
                      >
                        <span>{styleOpt}</span>
                        {selected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={writingStyleCustom}
                  onChange={(e) => setWritingStyleCustom(e.target.value)}
                  aria-label="Dettagli extra sullo stile di scrittura"
                  placeholder="Sfumatura extra facoltativa (es. frasi corte, un pizzico di ironia, niente paroloni)..."
                  className="mt-3 min-h-[48px] w-full rounded-xl border-2 border-[#D6CEBE] bg-[#FAF8F4] px-3.5 py-2 text-[15px] text-[#111827] focus:border-[#1E3A8A] focus:bg-white"
                />
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-6">
              <div>
                <h1
                  id="onboarding-wizard-title"
                  className="font-serif text-2xl font-bold text-[#111827] sm:text-3xl"
                >
                  Il tuo ritmo di scrittura
                </h1>
                <p className="mt-1.5 text-[16px] leading-relaxed text-[#374151]">
                  Quante volte pensi di scrivere o dettare? Servirà per proporre un piano realistico e sostenibile.
                </p>
              </div>

              <div>
                <p className="mb-2 text-[15px] font-bold text-[#111827]">
                  Quante volte al giorno o alla settimana pensi di scrivere o dettare?
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {DAILY_FREQUENCY_OPTIONS.map((freq) => {
                    const selected = dailyWritingFrequency === freq;
                    return (
                      <button
                        key={freq}
                        type="button"
                        onClick={() => setDailyWritingFrequency(freq)}
                        className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border-2 px-3.5 py-2 text-left text-[15px] font-bold transition-colors ${
                          selected
                            ? 'border-[#14532D] bg-[#14532D] text-white'
                            : 'border-[#D6CEBE] bg-[#FAF8F4] text-[#111827] hover:border-[#14532D]'
                        }`}
                      >
                        <span>{freq}</span>
                        {selected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === REVIEW_STEP && (
            <div className="space-y-6">
              <div>
                <h2 className="font-serif text-2xl font-bold text-[#111827] sm:text-3xl">
                  Capitoli previsti e copertina
                </h2>
                <p className="mt-1.5 text-[16px] leading-relaxed text-[#374151]">
                  Scegli quanti capitoli impostare subito, che struttura preferisci e come immagini la copertina iniziale.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="space-y-5 lg:col-span-7">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="onboard-chapter-count"
                        className="text-[15px] font-bold text-[#111827]"
                      >
                        Quanti capitoli iniziali prepariamo?
                      </label>
                      <span className="font-serif text-xl font-bold text-[#1E3A8A] tabular-nums">
                        {plannedChapterCount} capitoli
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setPlannedChapterCount((c) => Math.max(2, c - 1))}
                        aria-label="Riduci numero capitoli"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#D6CEBE] bg-[#FAF8F4] text-xl font-bold text-[#111827]"
                      >
                        -
                      </button>
                      <input
                        id="onboard-chapter-count"
                        type="range"
                        min={2}
                        max={20}
                        value={plannedChapterCount}
                        onChange={(e) => setPlannedChapterCount(Number(e.target.value))}
                        className="h-2 flex-1 accent-[#1E3A8A]"
                      />
                      <button
                        type="button"
                        onClick={() => setPlannedChapterCount((c) => Math.min(20, c + 1))}
                        aria-label="Aumenta numero capitoli"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#D6CEBE] bg-[#FAF8F4] text-xl font-bold text-[#111827]"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-[15px] font-bold text-[#111827]">
                      Che tipi di capitoli ci vorranno?
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {CHAPTER_TYPE_PRESETS.map((preset) => {
                        const active = chapterTypesSummary === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setChapterTypesSummary(preset)}
                            className={`min-h-[46px] rounded-xl border-2 px-3 py-2 text-left text-[14px] font-bold transition-colors ${
                              active
                                ? 'border-[#1E3A8A] bg-[#EEF2FF] text-[#172554]'
                                : 'border-[#D6CEBE] bg-[#FAF8F4] text-[#111827] hover:border-[#1E3A8A]'
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      value={chapterTypesSummary}
                      onChange={(e) => setChapterTypesSummary(e.target.value)}
                      aria-label="Descrizione personalizzata dei tipi di capitoli"
                      placeholder="Oppure descrivi liberamente i capitoli che immagini..."
                      className="mt-2.5 min-h-[46px] w-full rounded-xl border-2 border-[#D6CEBE] bg-[#FAF8F4] px-3.5 py-2 text-[15px] text-[#111827] focus:border-[#1E3A8A] focus:bg-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <p className="mb-1.5 text-[14px] font-bold text-[#111827]">
                        Colore copertina
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {(Object.keys(COVER_THEME_META) as CoverTheme[]).map((key) => {
                          const meta = COVER_THEME_META[key];
                          const active = coverTheme === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setCoverTheme(key)}
                              className={`flex min-h-[44px] items-center gap-2 rounded-xl border-2 px-2.5 py-1.5 text-[14px] font-bold ${
                                active
                                  ? 'border-[#1E3A8A] bg-[#EEF2FF] text-[#172554]'
                                  : 'border-[#D6CEBE] bg-[#FAF8F4] text-[#111827]'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0 rounded-sm border border-black/20"
                                style={{ backgroundColor: meta.bgHex }}
                              />
                              <span className="truncate">{meta.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <p className="mb-1.5 text-[14px] font-bold text-[#111827]">
                        Simbolo copertina
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {(Object.keys(COVER_MOTIF_LABELS) as CoverMotif[]).map((key) => {
                          const active = coverMotif === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setCoverMotif(key)}
                              className={`min-h-[44px] rounded-xl border-2 px-2 py-1.5 text-[13px] font-bold ${
                                active
                                  ? 'border-[#1E3A8A] bg-[#EEF2FF] text-[#172554]'
                                  : 'border-[#D6CEBE] bg-[#FAF8F4] text-[#111827]'
                              }`}
                            >
                              {COVER_MOTIF_LABELS[key]}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="onboard-cover-tagline"
                      className="mb-1 block text-[14px] font-bold text-[#111827]"
                    >
                      Frase breve in copertina (facoltativa — posso proporla io)
                    </label>
                    <input
                      id="onboard-cover-tagline"
                      type="text"
                      value={coverTagline}
                      onChange={(e) => setCoverTagline(e.target.value)}
                      placeholder="Es. Parole vere, per chi resta e per chi legge"
                      className="min-h-[46px] w-full rounded-xl border-2 border-[#D6CEBE] bg-[#FAF8F4] px-3.5 py-2 text-[15px] text-[#111827]"
                    />
                  </div>
                </div>

                {/* Live Cover Preview */}
                <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E5DEC9] bg-[#FAF8F4] p-5 lg:col-span-5">
                  <p className="mb-3 text-[13px] font-bold uppercase tracking-wider text-[#57534E]">
                    Anteprima Copertina
                  </p>
                  <div
                    className="relative flex aspect-[2/3] w-full max-w-[220px] flex-col justify-between overflow-hidden rounded-r-xl rounded-l-sm border border-black/15 p-5 shadow-[6px_10px_24px_rgba(28,25,23,0.18)]"
                    style={{ backgroundColor: themeMeta.bgHex, color: themeMeta.textHex }}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/25 to-transparent"
                    />
                    <div className="text-center">
                      <p
                        className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                        style={{ color: themeMeta.accentHex }}
                      >
                        {previewAuthor}
                      </p>
                    </div>
                    <div className="my-auto text-center">
                      {coverMotif !== 'nessuno' && (
                        <div className="mx-auto mb-2.5 flex justify-center">
                          <CoverMotifIcon motif={coverMotif} color={themeMeta.accentHex} />
                        </div>
                      )}
                      <p className="font-serif text-lg font-bold leading-snug">
                        {previewTitle}
                      </p>
                      {projectFormat === 'saga' && seriesName.trim() && (
                        <p
                          className="mt-1.5 text-[11px] uppercase tracking-wider"
                          style={{ color: themeMeta.subtitleHex }}
                        >
                          {seriesName} · Vol. {volumeNumber}
                        </p>
                      )}
                    </div>
                    <p
                      className="text-center font-serif text-[11px] italic"
                      style={{ color: themeMeta.accentHex }}
                    >
                      {coverTagline.trim()
                        ? `“${coverTagline.trim()}”`
                        : `${plannedChapterCount} capitoli previsti`}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {statusError && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-[#7C2D12]/40 bg-[#FEF2F2] p-3.5 text-[15px] font-bold text-[#7C2D12]"
            >
              {statusError}
            </div>
          )}

          {/* Footer Navigation */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5DEC9] pt-5">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                disabled={busy}
                className="inline-flex min-h-[50px] items-center gap-2 rounded-xl border-2 border-[#D6CEBE] bg-white px-5 py-2.5 text-[16px] font-bold text-[#111827] hover:bg-[#FAF8F4] disabled:opacity-50"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                <span>Indietro</span>
              </button>
            ) : (
              <div />
            )}

            {step < REVIEW_STEP ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(REVIEW_STEP, s + 1))}
                className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-[#1E3A8A] px-6 py-3 text-[16px] font-bold text-white hover:bg-[#172554]"
              >
                <span>{step === totalSteps ? 'Vai al riepilogo' : 'Avanti'}</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleFinish()}
                disabled={busy}
                className="inline-flex min-h-[54px] items-center gap-2 rounded-2xl bg-[#14532D] px-6 py-3 text-[16px] font-bold text-white hover:bg-[#0F3F22] disabled:opacity-60"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                    <span>Imposto voce, copertina e capitoli...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                    <span>Prepara il mio libro con l’assistente</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
