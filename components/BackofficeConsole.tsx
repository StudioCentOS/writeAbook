'use client';

import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  BookImage,
  BookOpen,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Circle,
  Cloud,
  Copy,
  Download,
  FileText,
  Headphones,
  Mic,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { getBookReadinessSummary, type ProjectState } from '@/lib/editorial';
import { getWorkType } from '@/lib/comicModel';
import type { BookSubTab } from './BookPreviewView';

export interface BackofficeConsoleProps {
  projectState: ProjectState;
  coverReady: boolean;
  driveLinked: boolean;
  notebookLinked: boolean;
  onGoTalk: () => void;
  onGoIdeas: () => void;
  onGoBook: (subTab: BookSubTab) => void;
  onGoComic: () => void;
  onGoSave: () => void;
  onOpenAgent: () => void;
  onOpenPhoto: () => void;
  onOpenExport: () => void;
}

const MCP_TOOLS = [
  'get_book_overview',
  'list_chapters',
  'read_chapter',
  'search_memories',
  'add_voice_note',
  'list_editorial_skills',
  'export_manuscript_markdown',
];

export default function BackofficeConsole({
  projectState,
  coverReady,
  driveLinked,
  notebookLinked,
  onGoTalk,
  onGoIdeas,
  onGoBook,
  onGoComic,
  onGoSave,
  onOpenAgent,
  onOpenPhoto,
  onOpenExport,
}: BackofficeConsoleProps) {
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [liveMessage, setLiveMessage] = useState('');
  const copyTimerRef = useRef<number | null>(null);
  const lastAnnounceRef = useRef('');
  const readiness = getBookReadinessSummary(projectState);
  const isComic = getWorkType(projectState.registry.workType) === 'fumetto';
  const ideasCount = projectState.ideas.length;
  const pagesCount = projectState.pages?.length ?? 0;

  const announceCopy = (message: string) => {
    // VoiceOver salta i messaggi identici al precedente: uno spazio indivisibile
    // rende il testo diverso senza cambiare ciò che viene letto.
    const next = message === lastAnnounceRef.current ? message + '\u00A0' : message;
    lastAnnounceRef.current = next;
    setLiveMessage(next);
  };

  const handleCopyEndpoint = async () => {
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    let ok = true;
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/api/mcp?bookId=${projectState.id}`
      );
    } catch {
      ok = false;
    }
    setCopyFeedback(ok ? 'copied' : 'failed');
    announceCopy(
      ok ? 'Indirizzo copiato' : 'Copia non riuscita: seleziona l’indirizzo a mano'
    );
    copyTimerRef.current = window.setTimeout(() => {
      setCopyFeedback('idle');
      setLiveMessage('');
    }, 2500);
  };

  const checks: Array<{
    label: string;
    value: string;
    ok: boolean;
    hint?: string;
    actionLabel: string;
    onAction: () => void;
  }> = [
    {
      label: 'Appunti e ricordi raccolti',
      value: ideasCount > 0 ? `${ideasCount} appunti` : 'nessuno ancora',
      ok: ideasCount > 0,
      actionLabel: 'Aggiungi un ricordo',
      onAction: onGoIdeas,
    },
    {
      label: 'Capitoli approvati da te',
      value: `${readiness.approvedChapters} su ${readiness.totalChapters} capitoli`,
      ok: readiness.approvedChapters > 0,
      hint:
        readiness.chaptersWithMissingDetails > 0
          ? `${readiness.chaptersWithMissingDetails} capitoli hanno ancora dettagli da chiarire con te.`
          : undefined,
      actionLabel: 'Vai ai capitoli',
      onAction: () => onGoBook('chapters'),
    },
    {
      label: 'Copertina',
      value: coverReady ? 'pronta' : 'da creare',
      ok: coverReady,
      actionLabel: 'Vai alla copertina',
      onAction: () => onGoBook('cover'),
    },
    ...(isComic
      ? [
          {
            label: 'Tavole del fumetto',
            value: pagesCount > 0 ? `${pagesCount} tavole` : 'nessuna tavola',
            ok: pagesCount > 0,
            actionLabel: 'Apri lo studio tavole',
            onAction: onGoComic,
          },
        ]
      : []),
    {
      label: 'Pagine stimate per la stampa',
      value:
        readiness.estimatedPrintPages > 0
          ? `circa ${readiness.estimatedPrintPages} pagine`
          : 'ancora niente da stampare',
      ok: readiness.estimatedPrintPages > 0,
      actionLabel: 'Vedi stampa e salvataggi',
      onAction: onGoSave,
    },
  ];

  const tools: Array<{
    icon: React.ReactNode;
    title: string;
    text: string;
    tech: string;
    status?: string;
    actionLabel: string;
    onAction: () => void;
  }> = [
    {
      icon: <Mic className="h-5 w-5" aria-hidden="true" />,
      title: 'Racconta a voce',
      text: 'Parli tu, il testo lo scriviamo noi. Puoi dettare un ricordo intero senza tastiera.',
      tech: 'trascrizione automatica + intervista guidata',
      actionLabel: 'Inizia a raccontare',
      onAction: onGoTalk,
    },
    {
      icon: <Camera className="h-5 w-5" aria-hidden="true" />,
      title: 'Foto e documenti',
      text: 'Fotografa una lettera o carica un documento: leggiamo il testo e lo teniamo come ricordo.',
      tech: 'lettura immagini e documenti',
      actionLabel: 'Aggiungi una foto',
      onAction: onOpenPhoto,
    },
    {
      icon: <FileText className="h-5 w-5" aria-hidden="true" />,
      title: 'Testi già scritti',
      text: 'Hai appunti in un file? Caricali qui e li trasformiamo in materiale del libro, capitolo per capitolo.',
      tech: 'importazione testi e Word',
      actionLabel: 'Importa un documento',
      onAction: onGoTalk,
    },
    {
      icon: <Wand2 className="h-5 w-5" aria-hidden="true" />,
      title: "Chiedi all'assistente di scrivere bozze",
      text: 'Prepara proposte di capitoli dalle tue parole. Le leggi, le correggi e approvi tu: niente entra nel libro senza il tuo sì.',
      tech: 'proposte con revisione umana',
      actionLabel: 'Apri le proposte',
      onAction: onOpenAgent,
    },
    {
      icon: <BookImage className="h-5 w-5" aria-hidden="true" />,
      title: 'Crea la copertina',
      text: 'Scegli stile e disegno: la copertina si compone da sola, pronta per la stampa e per i salvataggi.',
      tech: 'generazione copertina 300 DPI',
      actionLabel: 'Crea la copertina',
      onAction: () => onGoBook('cover'),
    },
    {
      icon: <Sparkles className="h-5 w-5" aria-hidden="true" />,
      title: 'Ordina persone, luoghi e date',
      text: 'Un riassunto automatico di chi e cosa hai raccontato, utile per non perdere i fili della storia.',
      tech: 'analisi appunti e capitoli',
      actionLabel: 'Vedi il riassunto',
      onAction: () => onGoBook('studio'),
    },
    {
      icon: <Headphones className="h-5 w-5" aria-hidden="true" />,
      title: 'Ascolta il libro letto ad alta voce',
      text: 'I capitoli diventano audio: ascolta il testo con le orecchie e correggi quello che suona sbagliato.',
      tech: 'lettura vocale dei capitoli',
      actionLabel: 'Ascolta',
      onAction: () => onGoBook('audio'),
    },
    {
      icon: <Download className="h-5 w-5" aria-hidden="true" />,
      title: isComic ? 'Prepara il pacchetto per Amazon KDP' : 'Esporta e stampa il libro',
      text: isComic
        ? 'Scarica lo ZIP con tavole e misure giuste per il costruttore di stampa: un solo file, pronto per Amazon.'
        : 'Scarica il testo, stampalo in PDF dal browser o salvalo pronto per l’editore.',
      tech: isComic ? 'pacchetto stampa 6x9 a 300 DPI' : 'EPUB, Word, testo e stampa PDF',
      actionLabel: isComic ? 'Scarica il pacchetto' : 'Apri export e stampa',
      onAction: isComic ? onGoSave : onOpenExport,
    },
    {
      icon: <Cloud className="h-5 w-5" aria-hidden="true" />,
      title: 'Salva su Google Drive',
      text: 'Una cartella privata con documento modificabile, PDF di stampa e copertina. La creiamo solo al tuo comando.',
      tech: 'Google Drive e Google Docs',
      status: driveLinked ? 'già collegato a questo libro' : 'non ancora collegato',
      actionLabel: 'Vai al salvataggio',
      onAction: onGoSave,
    },
    {
      icon: <BookOpen className="h-5 w-5" aria-hidden="true" />,
      title: 'Archivia sul tuo taccuino Google',
      text: 'Le copie di appunti e capitoli finiscono nel tuo taccuino di studio, dove puoi fare ricerche con domande tue.',
      tech: 'Gemini Notebook',
      status: notebookLinked ? 'già collegato a questo libro' : 'non ancora collegato',
      actionLabel: 'Vai all’archivio',
      onAction: onGoSave,
    },
    {
      icon: <Calendar className="h-5 w-5" aria-hidden="true" />,
      title: 'Promemoria per raccontare',
      text: 'Un piccolo appuntamento gentile sul calendario: dieci minuti di ricordi, senza fretta.',
      tech: 'Google Calendar e file promemoria',
      actionLabel: 'Imposta il promemoria',
      onAction: onGoSave,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-10 sm:px-6">
      <header className="pt-6 sm:pt-10">
        <h1 className="font-serif text-3xl font-normal tracking-[-0.025em] text-[#141413] sm:text-4xl">
          Aiuto automatico
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#57534E]">
          Qui trovi tutti gli strumenti del laboratorio in un posto solo. Premi un
          pulsante e ti portiamo dove serve: nessuno strumento cambia i capitoli
          approvati senza la tua conferma, e niente viene pubblicato da solo.
        </p>
      </header>

      <section aria-label="Punto del libro" className="mt-8 rounded-2xl border border-[#E6DFD8] bg-white p-5 sm:p-6">
        <h2 className="font-serif text-xl font-normal text-[#141413] sm:text-2xl">
          Il punto del tuo libro
        </h2>
        <p className="mt-1 text-sm text-[#6C6A64]">
          Controlliamo noi a che punto sei. Quello che manca è segnato, senza rimproveri.
        </p>
        <ul className="mt-5 divide-y divide-[#EFE9DE]">
          {checks.map((check) => (
            <li key={check.label} className="flex flex-wrap items-center gap-3 py-3.5">
              {check.ok ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#4D7C0F]" aria-hidden="true" />
              ) : (
                <Circle className="h-5 w-5 shrink-0 text-[#B8AE9C]" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-base font-medium text-[#1C1917]">
                  {check.label}
                  <span className="ml-2 font-normal text-[#6C6A64]">{check.value}</span>
                </p>
                {check.hint && <p className="mt-0.5 text-sm text-[#9A3412]">{check.hint}</p>}
              </div>
              <button
                type="button"
                onClick={check.onAction}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-[#D6CEBE] bg-[#FAF9F5] px-3.5 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE6]"
              >
                {check.actionLabel}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Strumenti automatici" className="mt-8">
        <h2 className="font-serif text-xl font-normal text-[#141413] sm:text-2xl">
          Strumenti che fanno il lavoro per te
        </h2>
        <p className="mt-1 text-sm text-[#6C6A64]">
          Un pulsante per ogni lavoro. Dietro ogni pulsante c’è il programma giusto,
          già collegato al tuo libro.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {tools.map((tool) => (
            <article
              key={tool.title}
              className="flex flex-col rounded-2xl border border-[#E6DFD8] bg-white p-5"
            >
              <div className="flex items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F3EFE6] text-[#CC785C]">
                  {tool.icon}
                </span>
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-[#1C1917]">{tool.title}</h3>
                  <p className="font-mono text-[11px] tracking-wide text-[#A8A29E]">{tool.tech}</p>
                </div>
              </div>
              <p className="mt-3 flex-1 text-sm leading-relaxed text-[#57534E]">{tool.text}</p>
              {tool.status && (
                <p className="mt-2 text-xs font-medium text-[#6C6A64]">Stato: {tool.status}</p>
              )}
              <button
                type="button"
                onClick={tool.onAction}
                className="mt-4 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#172E6E]"
              >
                {tool.actionLabel}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </article>
          ))}
        </div>
      </section>

      <section aria-label="Assistenti esterni" className="mt-8 rounded-2xl border border-[#E6DFD8] bg-white p-5 sm:p-6">
        <h2 className="font-serif text-xl font-normal text-[#141413] sm:text-2xl">
          I tuoi assistenti esterni
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
          Se usi programmi come Claude Desktop o Gemini CLI, possono leggere e
          aggiungere appunti a questo libro da questo indirizzo. Serve il tuo
          accesso: nessuno entra senza di te. Puoi copiare l’indirizzo e incollarlo
          nel programma che preferisci.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-lg bg-[#F5F0E8] px-3 py-2.5 font-mono text-xs text-[#141413]">
            /api/mcp?bookId={projectState.id}
          </code>
          <button
            type="button"
            onClick={handleCopyEndpoint}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg border border-[#D6CEBE] bg-[#FAF9F5] px-4 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE6]"
          >
            {copyFeedback === 'copied' ? (
              <>
                <Check className="h-4 w-4 text-[#4D7C0F]" aria-hidden="true" /> Copiato
              </>
            ) : copyFeedback === 'failed' ? (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" /> Riprova a copiare
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" /> Copia indirizzo
              </>
            )}
          </button>
          <span role="status" aria-live="polite" className="sr-only">
            {liveMessage}
          </span>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#6C6A64]">
          Strumenti disponibili per gli assistenti collegati:{' '}
          <span className="font-mono">
            {MCP_TOOLS.join(', ')}
          </span>
          . Le proposte restano proposte finché non le approvi qui nel laboratorio.
        </p>
      </section>

      <p className="mt-8 rounded-2xl bg-[#F3EFE6] p-5 text-sm leading-relaxed text-[#57534E]">
        Ricorda: nessuno strumento pubblica da solo. La pubblicazione su Amazon
        resta una tua scelta nel loro sito, con i file che hai scaricato e
        controllato qui.
      </p>
    </div>
  );
}
