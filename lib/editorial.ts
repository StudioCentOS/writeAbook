import {
  DEFAULT_COMIC_SPEC,
  estimateComicPrintPages,
  getWorkType,
  normalizeComicPages,
  normalizeComicSpec,
  type ComicPage,
  type ComicSpec,
  type WorkType,
} from './comicModel';

export type InterviewPhaseId = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type DraftStatus = 'bozza' | 'proposta' | 'revisione' | 'approvata';

export type BookChapterStatus =
  | 'proposta'
  | 'revisione'
  | 'approvata'
  | 'da_completare';

export type CoverTheme = 'lapis' | 'avorio' | 'bordeaux' | 'bosco';

export type IdeaCategory =
  | 'ricordo'
  | 'idea'
  | 'episodio'
  | 'persona'
  | 'materiale'
  | 'da_verificare';

export interface InterviewPhaseDefinition {
  id: InterviewPhaseId;
  title: string;
  shortTitle: string;
  description: string;
  guidingQuestions: string[];
  starterOptions: string[];
  multiSelectStarter: boolean;
}

export interface QuickOptionGroup {
  prompt?: string;
  options: string[];
  multiSelect: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  content: string;
  createdAt: string;
  phaseId?: InterviewPhaseId;
  isPhaseSummary?: boolean;
  quickOptions?: QuickOptionGroup;
}

export interface IdeaNote {
  id: string;
  title: string;
  content: string;
  category: IdeaCategory;
  factType: 'fatto_reale' | 'ricordo_personale' | 'opinione' | 'ricostruzione' | 'da_verificare';
  createdAt: string;
}

export interface DraftEntry {
  id: string;
  title: string;
  content: string;
  status: DraftStatus;
  authorNote?: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BookChapter {
  id: string;
  order: number;
  title: string;
  summary: string;
  content: string;
  status: BookChapterStatus;
  missingDetails: string[];
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type CoverMotif = 'penna' | 'onde' | 'bussola' | 'ulivo' | 'casa' | 'nessuno';

export type CoverArtStyle =
  | 'incisione'
  | 'acquarello'
  | 'olio'
  | 'architettura'
  | 'minimale';

export interface CoverProposal {
  id: string;
  title: string;
  subtitle: string;
  tagline: string;
  coverTheme: CoverTheme;
  coverMotif?: CoverMotif;
  artStyle?: CoverArtStyle;
  artDirection?: string;
  backCoverBlurb?: string;
  reason: string;
}

export interface StudioTimelineItem {
  period: string;
  event: string;
  sourceTitle: string;
}

export interface StudioEntityItem {
  name: string;
  roleOrPlace: string;
  detail: string;
}

export interface StudioFactualCheckItem {
  claim: string;
  verificationNote: string;
  confidence: 'confermato' | 'contesto_storico' | 'da_chiarire';
}

export interface StudioWebSource {
  title: string;
  uri: string;
}

export interface NotebookStudioReport {
  generatedAt: string;
  executiveSummary: string;
  narrativeThemes: string[];
  timeline: StudioTimelineItem[];
  peopleAndPlaces: StudioEntityItem[];
  factualChecks: StudioFactualCheckItem[];
  authorQuestions: string[];
  chapterRoadmap: string[];
  webSources: StudioWebSource[];
}

export type ProjectFormat = 'libro_singolo' | 'saga' | 'multi_capitolo';

export const PROJECT_FORMAT_LABELS: Record<ProjectFormat, string> = {
  libro_singolo: 'Libro singolo',
  saga: 'Saga / Serie in più volumi',
  multi_capitolo: 'Raccolta multi-capitolo',
};

export const PROJECT_FORMAT_DESCRIPTIONS: Record<ProjectFormat, string> = {
  libro_singolo: 'Un’opera unica dall’inizio alla fine, con un filo narrativo chiaro.',
  saga: 'Una storia ampia divisa in più volumi collegati tra loro (Volume 1, Volume 2...).',
  multi_capitolo: 'Più capitoli tematici, episodi indipendenti, saggi o racconti ordinati.',
};

export const WRITING_STYLE_OPTIONS = [
  'Semplice e diretto',
  'Caldo e colloquiale',
  'Narrativo e immersivo',
  'Elegante e letterario',
  'Riflessivo e intimo',
  'Ritmato con molti dialoghi',
] as const;

export const DAILY_FREQUENCY_OPTIONS = [
  '1 volta al giorno (10-15 min)',
  '2 volte al giorno (mattina e sera)',
  '3 volte al giorno (brevi appunti)',
  'Qualche volta a settimana',
  'A ritmo libero, quando ho ispirazione',
] as const;

export const INFORMATION_TYPE_OPTIONS = [
  'Solo fatti reali accaduti',
  'Ricordi personali ed emozioni',
  'Ricerche, date e documenti',
  'Racconto creativo e immaginazione',
  'Mix di realtà e narrazione',
] as const;

export const WRITING_GOAL_OPTIONS = [
  'Lasciare una testimonianza autentica',
  'Pubblicare su Amazon KDP (carta ed eBook)',
  'Condividere esperienze e lezioni utili',
  'Emozionare e intrattenere i lettori',
  'Raccogliere e ordinare ricordi di famiglia',
] as const;

export interface ProjectRegistry {
  workType: WorkType;
  comicSpec: ComicSpec;
  authorName: string;
  bookWorkingTitle: string;
  bookSubtitle: string;
  seriesName: string;
  volumeNumber: number;
  projectFormat: ProjectFormat;
  coverTheme: CoverTheme;
  coverMotif: CoverMotif;
  coverTagline: string;
  collaboratorEmails: string[];
  bookConcept: string;
  bookMeaning: string;
  writingGoals: string;
  dailyWritingFrequency: string;
  informationTypes: string;
  genreAndTone: string;
  targetReaders: string;
  bookPromise: string;
  styleGuidelines: string;
  plannedChapterCount: number;
  plannedStructure: string;
  onboardingCompleted: boolean;
  boundariesAndExclusions: string;
  materialsAndRights: string;
  publishingPreferences: string;
  collaborationRules: string;
  confirmedFacts: string[];
  itemsToVerify: string[];
  openQuestions: string[];
  nextAction: string;
}

export interface ProjectState {
  id: string;
  currentPhase: InterviewPhaseId;
  completedPhases: InterviewPhaseId[];
  messages: ChatMessage[];
  ideas: IdeaNote[];
  drafts: DraftEntry[];
  chapters: BookChapter[];
  pages: ComicPage[];
  registry: ProjectRegistry;
  lastUpdatedAt: string;
}

export interface AssistantStructuredUpdate {
  bookWorkingTitle?: string;
  bookSubtitle?: string;
  coverTheme?: CoverTheme;
  coverMotif?: CoverMotif;
  coverTagline?: string;
  bookConcept?: string;
  bookMeaning?: string;
  writingGoals?: string;
  dailyWritingFrequency?: string;
  informationTypes?: string;
  genreAndTone?: string;
  targetReaders?: string;
  bookPromise?: string;
  styleGuidelines?: string;
  plannedStructure?: string;
  boundariesAndExclusions?: string;
  materialsAndRights?: string;
  publishingPreferences?: string;
  collaborationRules?: string;
  newConfirmedFacts?: string[];
  newItemsToVerify?: string[];
  newOpenQuestions?: string[];
  nextAction?: string;
}

export interface EditorialEngineSourceExtraction {
  title: string;
  content: string;
  category: IdeaCategory;
  factType: IdeaNote['factType'];
}

export interface EditorialEngineChapterUpdate {
  id?: string;
  order: number;
  title: string;
  summary: string;
  content?: string;
  status?: Exclude<BookChapterStatus, 'approvata'>;
  missingDetails?: string[];
}

export interface EditorialEngineOutput {
  reply: string;
  quickOptions?: string[];
  multiSelectOptions?: boolean;
  readyForPhaseSummary?: boolean;
  updates?: AssistantStructuredUpdate;
  extractedSources?: EditorialEngineSourceExtraction[];
  chapterUpdates?: EditorialEngineChapterUpdate[];
  coverProposals?: CoverProposal[];
  studyQuestions?: string[];
}

export const INTERVIEW_PHASES: InterviewPhaseDefinition[] = [
  {
    id: 1,
    title: 'Idea e motivazione',
    shortTitle: 'Idea',
    description:
      'Scopriamo che tipo di libro immagini, da dove nasce questa voglia di scrivere e che cosa è importante per te.',
    guidingQuestions: [
      'Qual è la prima idea o immagine che ti viene in mente quando pensi al libro?',
      'Che tipo di libro ti sembra più vicino alla tua idea?',
      'Perché questo libro è importante per te in questo momento?',
    ],
    starterOptions: [
      'Autobiografia',
      'Storia vera',
      'Storia familiare',
      'Romanzo',
      'Saggio o riflessioni',
      'Manuale pratico',
      'Viaggio',
      'Non lo so ancora',
      'Altro',
    ],
    multiSelectStarter: true,
  },
  {
    id: 2,
    title: 'Contenuti e confini',
    shortTitle: 'Contenuti',
    description:
      'Mettiamo ordine tra episodi reali, ricordi personali, opinioni e parti da verificare o da tenere riservate.',
    guidingQuestions: [
      'Quali episodi o argomenti non devono assolutamente mancare?',
      'Che cosa è accaduto davvero e che cosa invece è una tua opinione o ricostruzione?',
      'Ci sono argomenti o persone di cui preferisci non parlare?',
    ],
    starterOptions: [
      'Solo fatti accaduti davvero',
      'Ricordi personali con qualche ricostruzione',
      'Storia vera con nomi cambiati',
      'Racconto di fantasia ispirato alla realtà',
      'Ho già qualcosa da escludere',
      'Non lo so ancora',
    ],
    multiSelectStarter: true,
  },
  {
    id: 3,
    title: 'Lettori e promessa del libro',
    shortTitle: 'Lettori',
    description:
      'Capiamo a chi stai parlando e che cosa vorresti che chi legge provi o capisca alla fine del libro.',
    guidingQuestions: [
      'Quando pensi a chi leggerà questo libro, chi vedi davanti a te?',
      'Che cosa dovrebbe provare, capire o portarsi a casa il lettore?',
    ],
    starterOptions: [
      'Familiari e persone vicine',
      'Lettori curiosi di storie vere',
      'Chi condivide la mia stessa esperienza',
      'Un pubblico ampio',
      'Non lo so ancora',
      'Altro',
    ],
    multiSelectStarter: true,
  },
  {
    id: 4,
    title: 'Voce e stile',
    shortTitle: 'Voce e stile',
    description:
      'Troviamo il tuo modo naturale di raccontare: parole semplici, ritmo, dialoghi e frasi da evitare.',
    guidingQuestions: [
      'Come vorresti che suonasse la tua voce sulla pagina?',
      'Ci sono libri o autori che ti piacciono e che cosa ti colpisce di loro?',
      'Ci sono parole, toni o modi di dire che non vorresti mai usare?',
    ],
    starterOptions: [
      'Semplice e diretto',
      'Colloquiale, come una chiacchierata',
      'Caldo e intimo',
      'Ironico e leggero',
      'Elegante e curato',
      'Con molti dialoghi',
      'Non lo so ancora',
    ],
    multiSelectStarter: true,
  },
  {
    id: 5,
    title: 'Materiali, persone e diritti',
    shortTitle: 'Materiali',
    description:
      'Facciamo l’inventario di appunti, foto, lettere o documenti e controlliamo se servono permessi delle persone coinvolte.',
    guidingQuestions: [
      'Hai già appunti, quaderni, fotografie, lettere o registrazioni vocali?',
      'Ci sono persone reali citate o ritratte a cui dovremo chiedere il permesso?',
    ],
    starterOptions: [
      'Ho appunti su carta o quaderni',
      'Ho file o testi sul computer',
      'Ho fotografie o lettere di famiglia',
      'Ho registrazioni vocali',
      'Non ho ancora nessun materiale',
      'Altro',
    ],
    multiSelectStarter: true,
  },
  {
    id: 6,
    title: 'Forma editoriale e pubblicazione',
    shortTitle: 'Pubblicazione',
    description:
      'Scegliamo con calma se immagini il libro su carta, in digitale (eBook), o entrambi, e con quali caratteristiche.',
    guidingQuestions: [
      'Come ti piacerebbe vedere finito il tuo libro: stampato su carta, in versione digitale per tablet e lettori (eBook), o tutti e due?',
      'Immagini fotografie, mappe, tabelle o solo testo?',
    ],
    starterOptions: [
      'Libro cartaceo (da tenere in mano)',
      'Libro digitale (eBook)',
      'Sia cartaceo che digitale',
      'Con fotografie o immagini',
      'Solo testo',
      'Decidiamo più avanti',
    ],
    multiSelectStarter: true,
  },
  {
    id: 7,
    title: 'Collaborazione e approvazioni',
    shortTitle: 'Metodo',
    description:
      'Stabiliamo le nostre regole di lavoro: ritmo, correzioni, approvazione di ogni testo e ciò che non devo mai fare.',
    guidingQuestions: [
      'Preferisci scrivere o raccontare a voce con il microfono?',
      'Vuoi approvare ogni singolo capitolo prima di andare avanti?',
      'C’è qualcosa che non devo mai fare con i tuoi testi?',
    ],
    starterOptions: [
      'Preferisco parlare al microfono',
      'Preferisco scrivere con calma',
      'Una domanda alla volta',
      'Approvare ogni testo prima di proseguire',
      'Correzioni leggere, lasciando le mie parole',
      'Mostrami sempre le proposte prima di cambiare qualcosa',
    ],
    multiSelectStarter: true,
  },
];

export const WELCOME_MESSAGE_TEXT =
  'Ciao! Parla al microfono o scrivi un pensiero veloce: io metto in ordine gli appunti per scopo e preparo i capitoli del tuo libro con le tue parole.';

export function generateBookId(prefix = 'book'): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function getDisplayAuthorName(authorName?: string | null): string {
  const clean = (authorName ?? '').trim();
  return clean || 'Autore';
}

export function getDisplayBookTitle(title?: string | null): string {
  const clean = (title ?? '').trim();
  return clean || 'Nuovo Libro';
}

export function getBookFileSlug(title?: string | null): string {
  const base = (title ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || 'libro';
}

export function createInitialProjectState(options?: {
  id?: string;
  authorName?: string;
  bookWorkingTitle?: string;
  onboardingCompleted?: boolean;
}): ProjectState {
  const now = new Date().toISOString();
  return {
    id: options?.id || generateBookId(),
    currentPhase: 1,
    completedPhases: [],
    messages: [
      {
        id: 'msg-welcome',
        role: 'assistant',
        content: WELCOME_MESSAGE_TEXT,
        createdAt: now,
        phaseId: 1,
        quickOptions: {
          prompt: 'Oppure scegli uno spunto qui sotto:',
          options: INTERVIEW_PHASES[0].starterOptions,
          multiSelect: true,
        },
      },
    ],
    ideas: [],
    drafts: [],
    chapters: [],
    pages: [],
    registry: {
      workType: 'libro',
      comicSpec: DEFAULT_COMIC_SPEC,
      authorName: (options?.authorName ?? '').trim(),
      bookWorkingTitle: (options?.bookWorkingTitle ?? 'Nuovo Libro').trim() || 'Nuovo Libro',
      bookSubtitle: '',
      seriesName: '',
      volumeNumber: 1,
      projectFormat: 'libro_singolo',
      coverTheme: 'lapis',
      coverMotif: 'penna',
      coverTagline: '',
      collaboratorEmails: [],
      bookConcept: '',
      bookMeaning: '',
      writingGoals: '',
      dailyWritingFrequency: '1 volta al giorno (10-15 min)',
      informationTypes: '',
      genreAndTone: '',
      targetReaders: '',
      bookPromise: '',
      styleGuidelines: '',
      plannedChapterCount: 6,
      plannedStructure: '',
      onboardingCompleted: Boolean(options?.onboardingCompleted),
      boundariesAndExclusions: '',
      materialsAndRights: '',
      publishingPreferences: '',
      collaborationRules: 'Decisione finale sempre all’autore. Massima fedeltà alle fonti.',
      confirmedFacts: [],
      itemsToVerify: [],
      openQuestions: [],
      nextAction: 'Completa la configurazione guidata del libro o racconta la prima idea in Parla.',
    },
    lastUpdatedAt: now,
  };
}

export function migrateProjectState(raw: Partial<ProjectState> | null | undefined): ProjectState {
  const base = createInitialProjectState({
    id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : undefined,
  });
  if (!raw || typeof raw !== 'object') return base;
  const rawRegistry = (raw.registry ?? {}) as Partial<ProjectRegistry>;
  const coverTheme: CoverTheme =
    rawRegistry.coverTheme === 'avorio' ||
    rawRegistry.coverTheme === 'bordeaux' ||
    rawRegistry.coverTheme === 'bosco' ||
    rawRegistry.coverTheme === 'lapis'
      ? rawRegistry.coverTheme
      : 'lapis';
  const coverMotif: CoverMotif =
    rawRegistry.coverMotif === 'onde' ||
    rawRegistry.coverMotif === 'bussola' ||
    rawRegistry.coverMotif === 'ulivo' ||
    rawRegistry.coverMotif === 'casa' ||
    rawRegistry.coverMotif === 'nessuno' ||
    rawRegistry.coverMotif === 'penna'
      ? rawRegistry.coverMotif
      : 'penna';
  const projectFormat: ProjectFormat =
    rawRegistry.projectFormat === 'saga' ||
    rawRegistry.projectFormat === 'multi_capitolo' ||
    rawRegistry.projectFormat === 'libro_singolo'
      ? rawRegistry.projectFormat
      : 'libro_singolo';

  const hasLegacyContent =
    (Array.isArray(raw.chapters) && raw.chapters.length > 0) ||
    (Array.isArray(raw.ideas) && raw.ideas.length > 0) ||
    (Array.isArray(raw.messages) && raw.messages.length > 1) ||
    Boolean(rawRegistry.bookConcept && rawRegistry.bookConcept.trim());

  const onboardingCompleted =
    typeof rawRegistry.onboardingCompleted === 'boolean'
      ? rawRegistry.onboardingCompleted
      : hasLegacyContent;

  const rawAuthor = typeof rawRegistry.authorName === 'string' ? rawRegistry.authorName.trim() : '';

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : base.id,
    currentPhase:
      raw.currentPhase && raw.currentPhase >= 1 && raw.currentPhase <= 7
        ? raw.currentPhase
        : base.currentPhase,
    completedPhases: Array.isArray(raw.completedPhases) ? raw.completedPhases : [],
    messages:
      Array.isArray(raw.messages) && raw.messages.length > 0
        ? raw.messages
        : base.messages,
    ideas: Array.isArray(raw.ideas) ? raw.ideas : [],
    drafts: Array.isArray(raw.drafts) ? raw.drafts : [],
    chapters: Array.isArray(raw.chapters) ? raw.chapters : [],
    pages: Array.isArray(raw.pages) ? normalizeComicPages(raw.pages) : [],
    registry: {
      ...base.registry,
      ...rawRegistry,
      workType: getWorkType(rawRegistry.workType),
      comicSpec: normalizeComicSpec(rawRegistry.comicSpec),
      authorName: rawAuthor,
      bookWorkingTitle:
        typeof rawRegistry.bookWorkingTitle === 'string' && rawRegistry.bookWorkingTitle.trim()
          ? rawRegistry.bookWorkingTitle.trim()
          : base.registry.bookWorkingTitle,
      bookSubtitle: typeof rawRegistry.bookSubtitle === 'string' ? rawRegistry.bookSubtitle : '',
      seriesName: typeof rawRegistry.seriesName === 'string' ? rawRegistry.seriesName : '',
      volumeNumber:
        typeof rawRegistry.volumeNumber === 'number' && rawRegistry.volumeNumber >= 1
          ? Math.round(rawRegistry.volumeNumber)
          : 1,
      projectFormat,
      coverTheme,
      coverMotif,
      coverTagline: typeof rawRegistry.coverTagline === 'string' ? rawRegistry.coverTagline : '',
      collaboratorEmails: Array.isArray(rawRegistry.collaboratorEmails)
        ? rawRegistry.collaboratorEmails.filter((e): e is string => typeof e === 'string')
        : [],
      bookMeaning: typeof rawRegistry.bookMeaning === 'string' ? rawRegistry.bookMeaning : '',
      writingGoals: typeof rawRegistry.writingGoals === 'string' ? rawRegistry.writingGoals : '',
      dailyWritingFrequency:
        typeof rawRegistry.dailyWritingFrequency === 'string' && rawRegistry.dailyWritingFrequency.trim()
          ? rawRegistry.dailyWritingFrequency
          : base.registry.dailyWritingFrequency,
      informationTypes:
        typeof rawRegistry.informationTypes === 'string' ? rawRegistry.informationTypes : '',
      plannedChapterCount:
        typeof rawRegistry.plannedChapterCount === 'number' && rawRegistry.plannedChapterCount >= 1
          ? Math.min(50, Math.round(rawRegistry.plannedChapterCount))
          : 6,
      plannedStructure:
        typeof rawRegistry.plannedStructure === 'string' ? rawRegistry.plannedStructure : '',
      onboardingCompleted,
      confirmedFacts: Array.isArray(rawRegistry.confirmedFacts) ? rawRegistry.confirmedFacts : [],
      itemsToVerify: Array.isArray(rawRegistry.itemsToVerify) ? rawRegistry.itemsToVerify : [],
      openQuestions: Array.isArray(rawRegistry.openQuestions) ? rawRegistry.openQuestions : [],
    },
    lastUpdatedAt: typeof raw.lastUpdatedAt === 'string' ? raw.lastUpdatedAt : base.lastUpdatedAt,
  };
}

export function getPhaseDefinition(phaseId: InterviewPhaseId): InterviewPhaseDefinition {
  return INTERVIEW_PHASES.find((phase) => phase.id === phaseId) ?? INTERVIEW_PHASES[0];
}

export function canEditDraft(entry: DraftEntry): boolean {
  return entry.status !== 'approvata';
}

export function transitionDraftStatus(
  entry: DraftEntry,
  nextStatus: DraftStatus,
  options?: { explicitUnlock?: boolean; updatedContent?: string; updatedTitle?: string; nowIso?: string }
): DraftEntry {
  const now = options?.nowIso ?? new Date().toISOString();

  if (entry.status === 'approvata' && !options?.explicitUnlock) {
    throw new Error(
      'Questo testo è già approvato. Serve una tua autorizzazione esplicita per sbloccarlo e modificarlo.'
    );
  }

  const nextContent =
    options?.updatedContent !== undefined ? options.updatedContent : entry.content;
  const nextTitle = options?.updatedTitle !== undefined ? options.updatedTitle : entry.title;

  return {
    ...entry,
    title: nextTitle,
    content: nextContent,
    status: nextStatus,
    approvedAt: nextStatus === 'approvata' ? now : undefined,
    updatedAt: now,
  };
}

export function updateDraftText(
  entry: DraftEntry,
  title: string,
  content: string,
  options?: { explicitUnlock?: boolean; nowIso?: string }
): DraftEntry {
  if (entry.status === 'approvata' && !options?.explicitUnlock) {
    throw new Error(
      'Non posso modificare un testo approvato senza autorizzazione esplicita dell’autore.'
    );
  }
  const now = options?.nowIso ?? new Date().toISOString();
  return {
    ...entry,
    title,
    content,
    status: entry.status === 'approvata' ? 'revisione' : entry.status,
    approvedAt: entry.status === 'approvata' ? undefined : entry.approvedAt,
    updatedAt: now,
  };
}

function mergeUniqueLines(existing: string[], incoming?: string[]): string[] {
  if (!incoming || incoming.length === 0) return existing;
  const normalizedSet = new Set(existing.map((item) => item.trim().toLowerCase()));
  const result = [...existing];
  for (const raw of incoming) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!normalizedSet.has(key)) {
      normalizedSet.add(key);
      result.push(clean);
    }
  }
  return result;
}

function appendIfNew(existing: string, incoming?: string): string {
  const clean = incoming?.trim();
  if (!clean) return existing;
  if (!existing.trim()) return clean;
  if (existing.toLowerCase().includes(clean.toLowerCase())) return existing;
  return `${existing.trim()}\n• ${clean}`;
}

export function applyAssistantUpdates(
  state: ProjectState,
  updates?: AssistantStructuredUpdate
): ProjectState {
  if (!updates) return state;

  const reg = state.registry;
  const validCoverTheme =
    updates.coverTheme === 'lapis' ||
    updates.coverTheme === 'avorio' ||
    updates.coverTheme === 'bordeaux' ||
    updates.coverTheme === 'bosco'
      ? updates.coverTheme
      : reg.coverTheme;

  const nextRegistry: ProjectRegistry = {
    ...reg,
    bookWorkingTitle:
      updates.bookWorkingTitle?.trim() || reg.bookWorkingTitle,
    bookSubtitle:
      updates.bookSubtitle !== undefined
        ? updates.bookSubtitle.trim() || reg.bookSubtitle
        : reg.bookSubtitle,
    coverTheme: validCoverTheme,
    coverMotif: updates.coverMotif ?? reg.coverMotif,
    coverTagline:
      updates.coverTagline !== undefined
        ? updates.coverTagline.trim() || reg.coverTagline
        : reg.coverTagline,
    bookConcept: appendIfNew(reg.bookConcept, updates.bookConcept),
    bookMeaning: appendIfNew(reg.bookMeaning, updates.bookMeaning),
    writingGoals: appendIfNew(reg.writingGoals, updates.writingGoals),
    dailyWritingFrequency:
      updates.dailyWritingFrequency?.trim() || reg.dailyWritingFrequency,
    informationTypes: appendIfNew(reg.informationTypes, updates.informationTypes),
    genreAndTone: appendIfNew(reg.genreAndTone, updates.genreAndTone),
    targetReaders: appendIfNew(reg.targetReaders, updates.targetReaders),
    bookPromise: appendIfNew(reg.bookPromise, updates.bookPromise),
    styleGuidelines: appendIfNew(reg.styleGuidelines, updates.styleGuidelines),
    plannedStructure: updates.plannedStructure?.trim() || reg.plannedStructure,
    boundariesAndExclusions: appendIfNew(
      reg.boundariesAndExclusions,
      updates.boundariesAndExclusions
    ),
    materialsAndRights: appendIfNew(
      reg.materialsAndRights,
      updates.materialsAndRights
    ),
    publishingPreferences: appendIfNew(
      reg.publishingPreferences,
      updates.publishingPreferences
    ),
    collaborationRules: appendIfNew(
      reg.collaborationRules,
      updates.collaborationRules
    ),
    confirmedFacts: mergeUniqueLines(reg.confirmedFacts, updates.newConfirmedFacts),
    itemsToVerify: mergeUniqueLines(reg.itemsToVerify, updates.newItemsToVerify),
    openQuestions: mergeUniqueLines(reg.openQuestions, updates.newOpenQuestions),
    nextAction: updates.nextAction?.trim() || reg.nextAction,
  };

  return {
    ...state,
    registry: nextRegistry,
    lastUpdatedAt: new Date().toISOString(),
  };
}

export function transitionChapterStatus(
  chapter: BookChapter,
  nextStatus: BookChapterStatus,
  options?: {
    explicitUnlock?: boolean;
    updatedContent?: string;
    updatedTitle?: string;
    updatedSummary?: string;
    nowIso?: string;
  }
): BookChapter {
  const now = options?.nowIso ?? new Date().toISOString();

  if (chapter.status === 'approvata' && !options?.explicitUnlock) {
    throw new Error(
      'Questo capitolo è già approvato. Serve una tua autorizzazione esplicita per sbloccarlo e modificarlo.'
    );
  }

  return {
    ...chapter,
    title: options?.updatedTitle !== undefined ? options.updatedTitle : chapter.title,
    summary: options?.updatedSummary !== undefined ? options.updatedSummary : chapter.summary,
    content: options?.updatedContent !== undefined ? options.updatedContent : chapter.content,
    status: nextStatus,
    approvedAt: nextStatus === 'approvata' ? now : undefined,
    updatedAt: now,
  };
}

export function deleteChatMessage(
  state: ProjectState,
  messageId: string,
  options?: { nowIso?: string }
): ProjectState {
  const now = options?.nowIso ?? new Date().toISOString();
  const remaining = state.messages.filter((m) => m.id !== messageId);
  if (remaining.length === 0) {
    const freshWelcome: ChatMessage = {
      id: 'msg-welcome',
      role: 'assistant',
      content: WELCOME_MESSAGE_TEXT,
      createdAt: now,
      phaseId: state.currentPhase,
      quickOptions: {
        prompt: 'Oppure scegli uno spunto qui sotto:',
        options: getPhaseDefinition(state.currentPhase).starterOptions,
        multiSelect: getPhaseDefinition(state.currentPhase).multiSelectStarter,
      },
    };
    return {
      ...state,
      messages: [freshWelcome],
      lastUpdatedAt: now,
    };
  }
  return {
    ...state,
    messages: remaining,
    lastUpdatedAt: now,
  };
}

export function deleteBookChapter(
  state: ProjectState,
  chapterId: string,
  options?: { explicitUnlock?: boolean; nowIso?: string }
): ProjectState {
  const target = state.chapters.find((c) => c.id === chapterId);
  if (!target) return state;
  if (target.status === 'approvata' && !options?.explicitUnlock) {
    throw new Error(
      'Questo capitolo è già approvato e protetto. Sbloccalo prima di eliminarlo.'
    );
  }
  const now = options?.nowIso ?? new Date().toISOString();
  const remaining = state.chapters
    .filter((c) => c.id !== chapterId)
    .sort((a, b) => a.order - b.order)
    .map((c, idx) => ({
      ...c,
      order: idx + 1,
      updatedAt: c.order !== idx + 1 ? now : c.updatedAt,
    }));

  return {
    ...state,
    chapters: remaining,
    lastUpdatedAt: now,
  };
}

export function moveBookChapter(
  state: ProjectState,
  chapterId: string,
  direction: 'up' | 'down',
  options?: { nowIso?: string }
): ProjectState {
  const sorted = [...state.chapters].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex((c) => c.id === chapterId);
  if (idx < 0) return state;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= sorted.length) return state;

  const swapped = [...sorted];
  const temp = swapped[idx];
  swapped[idx] = swapped[targetIdx];
  swapped[targetIdx] = temp;

  const now = options?.nowIso ?? new Date().toISOString();
  const reindexed = swapped.map((c, i) => ({
    ...c,
    order: i + 1,
    updatedAt: c.order !== i + 1 ? now : c.updatedAt,
  }));

  return {
    ...state,
    chapters: reindexed,
    lastUpdatedAt: now,
  };
}

export function updateBookChapterManually(
  state: ProjectState,
  chapterId: string,
  patch: {
    title?: string;
    summary?: string;
    content?: string;
    missingDetails?: string[];
  },
  options?: { explicitUnlock?: boolean; nowIso?: string }
): ProjectState {
  const target = state.chapters.find((c) => c.id === chapterId);
  if (!target) return state;
  if (target.status === 'approvata' && !options?.explicitUnlock) {
    throw new Error(
      'Questo capitolo è già approvato. Sbloccalo prima di modificarlo.'
    );
  }
  const now = options?.nowIso ?? new Date().toISOString();
  const nextTitle =
    patch.title !== undefined ? patch.title.trim().slice(0, 180) || target.title : target.title;
  const nextSummary =
    patch.summary !== undefined ? patch.summary.trim().slice(0, 950) : target.summary;
  const nextContent =
    patch.content !== undefined ? patch.content.trim().slice(0, 24000) : target.content;
  const nextMissing =
    patch.missingDetails !== undefined ? patch.missingDetails : target.missingDetails;
  const nextStatus: BookChapterStatus =
    target.status === 'approvata'
      ? 'revisione'
      : nextContent.length > 0
        ? target.status === 'da_completare'
          ? 'proposta'
          : target.status
        : 'da_completare';

  return {
    ...state,
    chapters: state.chapters.map((c) =>
      c.id === chapterId
        ? {
            ...c,
            title: nextTitle,
            summary: nextSummary,
            content: nextContent,
            missingDetails: nextMissing,
            status: nextStatus,
            approvedAt: undefined,
            updatedAt: now,
          }
        : c
    ),
    lastUpdatedAt: now,
  };
}

export function createManualBookChapter(
  state: ProjectState,
  input: { title: string; summary?: string; content?: string },
  options?: { nowIso?: string }
): { nextState: ProjectState; createdChapter: BookChapter } {
  const now = options?.nowIso ?? new Date().toISOString();
  const cleanTitle = input.title.trim().slice(0, 180) || `Capitolo ${state.chapters.length + 1}`;
  const cleanSummary = (input.summary ?? '').trim().slice(0, 950);
  const cleanContent = (input.content ?? '').trim().slice(0, 24000);
  const nextOrder = state.chapters.length + 1;
  const id = `cap_${nextOrder}_${slugifyId(cleanTitle, 'capitolo')}_${Date.now().toString(36).slice(-4)}`;
  const createdChapter: BookChapter = {
    id,
    order: nextOrder,
    title: cleanTitle,
    summary: cleanSummary,
    content: cleanContent,
    status: cleanContent.length > 0 ? 'proposta' : 'da_completare',
    missingDetails: [],
    createdAt: now,
    updatedAt: now,
  };
  return {
    createdChapter,
    nextState: {
      ...state,
      chapters: [...state.chapters, createdChapter],
      lastUpdatedAt: now,
    },
  };
}

export function updateIdeaNote(
  state: ProjectState,
  ideaId: string,
  patch: {
    title?: string;
    content?: string;
    factType?: IdeaNote['factType'];
    category?: IdeaCategory;
  },
  options?: { nowIso?: string }
): ProjectState {
  const now = options?.nowIso ?? new Date().toISOString();
  return {
    ...state,
    ideas: state.ideas.map((idea) => {
      if (idea.id !== ideaId) return idea;
      const nextContent =
        patch.content !== undefined ? patch.content.trim().slice(0, 14000) : idea.content;
      const nextTitle =
        patch.title !== undefined ? patch.title.trim().slice(0, 180) || idea.title : idea.title;
      return {
        ...idea,
        title: nextTitle,
        content: nextContent || idea.content,
        factType: patch.factType ?? idea.factType,
        category: patch.category ?? idea.category,
      };
    }),
    lastUpdatedAt: now,
  };
}

function slugifyId(input: string, fallback: string): string {
  const cleaned = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

export function applyEditorialEngineOutput(
  state: ProjectState,
  output: EditorialEngineOutput,
  options?: { nowIso?: string }
): ProjectState {
  const now = options?.nowIso ?? new Date().toISOString();
  let nextState = applyAssistantUpdates(state, output.updates);

  if (output.extractedSources && output.extractedSources.length > 0) {
    const existingContents = new Set(
      nextState.ideas.map((item) => item.content.trim().toLowerCase())
    );
    const addedIdeas: IdeaNote[] = [];
    output.extractedSources.forEach((src, index) => {
      const cleanTitle = src.title.trim().slice(0, 180);
      const cleanContent = src.content.trim().slice(0, 14000);
      if (!cleanTitle || !cleanContent) return;
      const key = cleanContent.toLowerCase();
      if (existingContents.has(key)) return;
      existingContents.add(key);
      addedIdeas.push({
        id: `src_${Date.now()}_${index}`,
        title: cleanTitle,
        content: cleanContent,
        category: src.category,
        factType: src.factType,
        createdAt: now,
      });
    });
    if (addedIdeas.length > 0) {
      nextState = {
        ...nextState,
        ideas: [...nextState.ideas, ...addedIdeas],
      };
    }
  }

  if (output.chapterUpdates && output.chapterUpdates.length > 0) {
    const chapters = [...nextState.chapters];
    output.chapterUpdates.forEach((incoming, index) => {
      const cleanTitle = incoming.title.trim().slice(0, 180);
      if (!cleanTitle) return;

      const matchIndex = chapters.findIndex(
        (existing) =>
          (incoming.id && existing.id === incoming.id) ||
          existing.title.trim().toLowerCase() === cleanTitle.toLowerCase()
      );

      const safeOrder = Math.max(1, Math.min(100, Math.round(incoming.order || chapters.length + 1)));
      const cleanSummary = (incoming.summary ?? '').trim().slice(0, 950);
      const cleanContent = (incoming.content ?? '').trim().slice(0, 24000);
      const cleanMissing = Array.isArray(incoming.missingDetails)
        ? incoming.missingDetails.map((m) => m.trim()).filter(Boolean).slice(0, 20)
        : [];
      const safeStatus: Exclude<BookChapterStatus, 'approvata'> =
        incoming.status === 'revisione'
          ? 'revisione'
          : cleanContent.length > 0
            ? 'proposta'
            : 'da_completare';

      if (matchIndex >= 0) {
        const existing = chapters[matchIndex];
        if (existing.status === 'approvata') {
          return;
        }
        chapters[matchIndex] = {
          ...existing,
          order: safeOrder,
          title: cleanTitle,
          summary: cleanSummary || existing.summary,
          content: cleanContent || existing.content,
          status: cleanContent || existing.content ? safeStatus : 'da_completare',
          missingDetails: cleanMissing.length > 0 ? cleanMissing : existing.missingDetails,
          updatedAt: now,
        };
      } else {
        const generatedId = incoming.id?.trim()
          ? incoming.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)
          : `cap_${safeOrder}_${slugifyId(cleanTitle, `sezione_${index + 1}`)}_${Date.now().toString(36).slice(-4)}`;
        chapters.push({
          id: generatedId,
          order: safeOrder,
          title: cleanTitle,
          summary: cleanSummary,
          content: cleanContent,
          status: safeStatus,
          missingDetails: cleanMissing,
          createdAt: now,
          updatedAt: now,
        });
      }
    });

    chapters.sort((a, b) => a.order - b.order);
    nextState = {
      ...nextState,
      chapters,
    };
  }

  return {
    ...nextState,
    lastUpdatedAt: now,
  };
}

export function completeCurrentPhaseAndAdvance(state: ProjectState): ProjectState {
  const completed = state.completedPhases.includes(state.currentPhase)
    ? state.completedPhases
    : [...state.completedPhases, state.currentPhase];

  const nextPhase = (
    state.currentPhase < 7 ? state.currentPhase + 1 : 7
  ) as InterviewPhaseId;

  const phaseDef = getPhaseDefinition(nextPhase);
  const now = new Date().toISOString();

  const transitionMessage: ChatMessage = {
    id: `msg-phase-${nextPhase}-${Date.now()}`,
    role: 'assistant',
    phaseId: nextPhase,
    createdAt: now,
    content:
      state.currentPhase === 7
        ? 'Ottimo lavoro! Abbiamo completato tutti i 7 passi dell’intervista. Puoi rileggere la Scheda del progetto, salvare il libro su Google Drive o Google NotebookLM, oppure scrivere nuovi capitoli.'
        : `Perfetto, passiamo con calma al Passo ${nextPhase} di 7: "${phaseDef.title}". ${phaseDef.description}\n\n${phaseDef.guidingQuestions[0]}`,
    quickOptions:
      state.currentPhase === 7
        ? undefined
        : {
            prompt: 'Puoi scegliere una o più risposte qui sotto, oppure scrivere o dettare liberamente:',
            options: phaseDef.starterOptions,
            multiSelect: phaseDef.multiSelectStarter,
          },
  };

  return {
    ...state,
    currentPhase: nextPhase,
    completedPhases: completed,
    messages: [...state.messages, transitionMessage],
    registry: {
      ...state.registry,
      nextAction:
        state.currentPhase === 7
          ? 'Rivedere la scheda editoriale e preparare l’esportazione o il salvataggio su Google Drive.'
          : `Rispondere al Passo ${nextPhase}: ${phaseDef.title}.`,
    },
    lastUpdatedAt: now,
  };
}

export const DRAFT_STATUS_LABELS: Record<DraftStatus, string> = {
  bozza: 'Bozza',
  proposta: 'Proposta dell’assistente',
  revisione: 'In revisione',
  approvata: 'Versione approvata',
};

export const IDEA_CATEGORY_LABELS: Record<IdeaCategory, string> = {
  ricordo: 'Ricordo personale',
  idea: 'Idea per il libro',
  episodio: 'Episodio o scena',
  persona: 'Persona o luogo',
  materiale: 'Materiale o documento',
  da_verificare: 'Dato da verificare',
};

export const FACT_TYPE_LABELS: Record<IdeaNote['factType'], string> = {
  fatto_reale: 'Accaduto davvero',
  ricordo_personale: 'Ricordo personale',
  opinione: 'Opinione dell’autore',
  ricostruzione: 'Ricostruzione',
  da_verificare: 'Da verificare',
};

export const BOOK_CHAPTER_STATUS_LABELS: Record<BookChapterStatus, string> = {
  proposta: 'Pronto da leggere (proposta)',
  revisione: 'In revisione',
  approvata: 'Approvato dall’autore',
  da_completare: 'Da raccontare insieme',
};

export const COVER_THEME_META: Record<
  CoverTheme,
  {
    label: string;
    bgHex: string;
    accentHex: string;
    textHex: string;
    subtitleHex: string;
  }
> = {
  lapis: {
    label: 'Blu Editoriale',
    bgHex: '#1E3A8A',
    accentHex: '#F3E8C8',
    textHex: '#FFFFFF',
    subtitleHex: '#DBEAFE',
  },
  avorio: {
    label: 'Avorio Classico',
    bgHex: '#F6F1E6',
    accentHex: '#1E3A8A',
    textHex: '#1C1917',
    subtitleHex: '#57534E',
  },
  bordeaux: {
    label: 'Rosso Rilegatura',
    bgHex: '#6E2323',
    accentHex: '#F7E7CE',
    textHex: '#FFFDF9',
    subtitleHex: '#FDE8E8',
  },
  bosco: {
    label: 'Verde Bosco',
    bgHex: '#1B4332',
    accentHex: '#E9DCC3',
    textHex: '#FAF8F4',
    subtitleHex: '#D8F3DC',
  },
};

export function buildProjectExportText(
  state: ProjectState,
  format: 'txt' | 'md'
): string {
  const phase = getPhaseDefinition(state.currentPhase);
  const reg = state.registry;
  const displayTitle = getDisplayBookTitle(reg.bookWorkingTitle);
  const displayAuthor = getDisplayAuthorName(reg.authorName);
  const h1 = format === 'md' ? '# ' : '';
  const h2 = format === 'md' ? '## ' : '';
  const h3 = format === 'md' ? '### ' : '';
  const sep = format === 'md' ? '\n---\n' : '\n----------------------------------------\n';

  const lines: string[] = [];
  lines.push(`${h1}${displayTitle.toUpperCase()} — ${displayAuthor.toUpperCase()}`);
  lines.push(`Ultimo aggiornamento: ${new Date(state.lastUpdatedAt).toLocaleString('it-IT')}`);
  lines.push(`Formato opera: ${PROJECT_FORMAT_LABELS[reg.projectFormat]}`);
  if (reg.projectFormat === 'saga' && reg.seriesName) {
    lines.push(`Collana / Saga: ${reg.seriesName} (Volume ${reg.volumeNumber})`);
  }
  lines.push(`Passo attuale dell'intervista: Passo ${phase.id} di 7 — ${phase.title}`);
  lines.push(`Passi completati: ${state.completedPhases.length} su 7`);
  lines.push(sep);

  lines.push(`${h2}1. SCHEDA DEL PROGETTO E COPERTINA`);
  lines.push(`- Autore: ${displayAuthor}`);
  lines.push(`- Titolo del libro: ${displayTitle}`);
  if (reg.bookSubtitle) {
    lines.push(`- Sottotitolo: ${reg.bookSubtitle}`);
  }
  if (reg.coverTagline) {
    lines.push(`- Frase di copertina: ${reg.coverTagline}`);
  }
  lines.push(`- Idea centrale: ${reg.bookConcept || 'Non ancora definita'}`);
  if (reg.bookMeaning) {
    lines.push(`- Significato dell’opera: ${reg.bookMeaning}`);
  }
  if (reg.writingGoals) {
    lines.push(`- Obiettivi: ${reg.writingGoals}`);
  }
  if (reg.dailyWritingFrequency) {
    lines.push(`- Ritmo di scrittura previsto: ${reg.dailyWritingFrequency}`);
  }
  if (reg.informationTypes) {
    lines.push(`- Tipologia di informazioni: ${reg.informationTypes}`);
  }
  lines.push(`- Genere e tono: ${reg.genreAndTone || 'Non ancora definiti'}`);
  lines.push(`- Lettori: ${reg.targetReaders || 'Non ancora definiti'}`);
  lines.push(`- Promessa del libro: ${reg.bookPromise || 'Non ancora definita'}`);
  lines.push(`- Voce e stile: ${reg.styleGuidelines || 'Non ancora definiti'}`);
  if (reg.plannedStructure) {
    lines.push(`- Struttura e tipi di capitoli previsti: ${reg.plannedStructure}`);
  }
  lines.push(`- Confini e cose da escludere: ${reg.boundariesAndExclusions || 'Nessuno indicato finora'}`);
  lines.push(`- Materiali, foto, lettere e diritti: ${reg.materialsAndRights || 'Nessun materiale registrato finora'}`);
  lines.push(`- Forma editoriale e KDP: ${reg.publishingPreferences || 'Non ancora definita'}`);
  lines.push(`- Regole di collaborazione: ${reg.collaborationRules}`);
  lines.push(`- Prossima azione consigliata: ${reg.nextAction}`);
  lines.push(sep);

  lines.push(`${h2}2. IL LIBRO IN COSTRUZIONE — INDICE E CAPITOLI (${state.chapters.length})`);
  if (state.chapters.length === 0) {
    lines.push('Nessun capitolo ancora avviato. Appena racconti le tue prime idee, il libro prenderà forma qui.');
  } else {
    for (const chapter of [...state.chapters].sort((a, b) => a.order - b.order)) {
      lines.push(
        `${h3}Capitolo ${chapter.order}: ${chapter.title} [${BOOK_CHAPTER_STATUS_LABELS[chapter.status].toUpperCase()}]`
      );
      if (chapter.summary) lines.push(`Riassunto: ${chapter.summary}`);
      if (chapter.approvedAt) {
        lines.push(`Approvato il: ${new Date(chapter.approvedAt).toLocaleString('it-IT')}`);
      }
      lines.push(chapter.content || '(Testo ancora da raccontare insieme)');
      if (chapter.missingDetails.length > 0) {
        lines.push(`Dettagli da chiarire o verificare: ${chapter.missingDetails.join('; ')}`);
      }
      lines.push('');
    }
  }
  lines.push(sep);

  lines.push(`${h2}3. FATTI CONFERMATI, VERIFICHE E QUESTIONI APERTE`);
  lines.push(`${h3}Informazioni confermate dall’autore:`);
  if (reg.confirmedFacts.length === 0) {
    lines.push('- Nessuna informazione confermata registrata ancora.');
  } else {
    for (const fact of reg.confirmedFacts) lines.push(`- ${fact}`);
  }
  lines.push('');
  lines.push(`${h3}Elementi da verificare:`);
  if (reg.itemsToVerify.length === 0) {
    lines.push('- Nessun elemento da verificare.');
  } else {
    for (const item of reg.itemsToVerify) lines.push(`- [DA VERIFICARE] ${item}`);
  }
  lines.push('');
  lines.push(`${h3}Questioni aperte:`);
  if (reg.openQuestions.length === 0) {
    lines.push('- Nessuna questione aperta.');
  } else {
    for (const q of reg.openQuestions) lines.push(`- ${q}`);
  }
  lines.push(sep);

  lines.push(`${h2}4. FONTI, RICORDI E APPUNTI RACCOLTI (${state.ideas.length})`);
  if (state.ideas.length === 0) {
    lines.push('Nessun appunto raccolto finora.');
  } else {
    for (const idea of state.ideas) {
      lines.push(
        `- [${IDEA_CATEGORY_LABELS[idea.category]} · ${FACT_TYPE_LABELS[idea.factType]}] ${idea.title}: ${idea.content}`
      );
    }
  }
  lines.push(sep);

  if (state.drafts.length > 0) {
    lines.push(`${h2}5. BOZZE E NOTE AGGIUNTIVE (${state.drafts.length})`);
    for (const draft of state.drafts) {
      lines.push(`${h3}${draft.title} [STATO: ${DRAFT_STATUS_LABELS[draft.status].toUpperCase()}]`);
      if (draft.approvedAt) {
        lines.push(`Approvato il: ${new Date(draft.approvedAt).toLocaleString('it-IT')}`);
      }
      lines.push(draft.content);
      lines.push('');
    }
    lines.push(sep);
  }

  lines.push(
    `Nota di salvataggio: questo documento è stato generato sul tuo dispositivo per «${displayTitle}». Puoi copiarlo o salvarlo nella tua cartella Google Drive.`
  );

  return lines.join('\n');
}

export function buildNotebookLMSourcesText(state: ProjectState): string {
  const reg = state.registry;
  const displayTitle = getDisplayBookTitle(reg.bookWorkingTitle);
  const displayAuthor = getDisplayAuthorName(reg.authorName);
  const lines: string[] = [
    `# ARCHIVIO FONTI PER NOTEBOOKLM — ${displayTitle}`,
    `Autore: ${displayAuthor}`,
    `Formato opera: ${PROJECT_FORMAT_LABELS[reg.projectFormat]}`,
    '',
    '## Profilo del libro e voce dell’autore',
    `Titolo: ${displayTitle}`,
    reg.bookSubtitle ? `Sottotitolo: ${reg.bookSubtitle}` : '',
    `Idea centrale: ${reg.bookConcept || 'Da definire'}`,
    reg.bookMeaning ? `Significato profondo: ${reg.bookMeaning}` : '',
    reg.writingGoals ? `Obiettivi: ${reg.writingGoals}` : '',
    reg.dailyWritingFrequency ? `Ritmo quotidiano: ${reg.dailyWritingFrequency}` : '',
    reg.informationTypes ? `Natura delle informazioni: ${reg.informationTypes}` : '',
    `Lettori: ${reg.targetReaders || 'Da definire'}`,
    `Voce e stile: ${reg.styleGuidelines || 'Semplice e naturale'}`,
    `Confini ed esclusioni: ${reg.boundariesAndExclusions || 'Nessuno'}`,
    '',
    '## Fatti reali confermati (non modificare)',
    ...reg.confirmedFacts.map((f) => `- [FATTO REALE] ${f}`),
    '',
    '## Elementi da verificare con l’autore',
    ...reg.itemsToVerify.map((v) => `- [DA VERIFICARE] ${v}`),
    '',
    '## Fonti narrative, ricordi e trascrizioni',
    ...state.ideas.map(
      (idea) =>
        `### ${idea.title} (${FACT_TYPE_LABELS[idea.factType]})\n${idea.content}\n`
    ),
    '## Capitoli attuali',
    ...[...state.chapters]
      .sort((a, b) => a.order - b.order)
      .map(
        (c) =>
          `### Capitolo ${c.order}: ${c.title} [${BOOK_CHAPTER_STATUS_LABELS[c.status]}]\n${c.content || c.summary}\n`
      ),
  ];

  return lines.filter((line) => line !== undefined).join('\n');
}

export type ToneCheckCoherence =
  | 'coerente'
  | 'parzialmente_coerente'
  | 'da_allineare'
  | 'stile_non_definito';

export interface ToneCheckResult {
  coherence: ToneCheckCoherence;
  verdictLabel: string;
  shortAnalysis: string;
  gentleSuggestions: string[];
  analyzedCount: number;
  usedPhase4Style: boolean;
  checkedAt: string;
}

export interface InterviewProgressSummary {
  currentPhase: InterviewPhaseId;
  currentPhaseTitle: string;
  completedCount: number;
  totalPhases: number;
  stepPercent: number;
}

export function getInterviewProgressSummary(
  state: Pick<ProjectState, 'currentPhase' | 'completedPhases'>
): InterviewProgressSummary {
  const phase = getPhaseDefinition(state.currentPhase);
  const completedCount = state.completedPhases.length;
  const totalPhases = INTERVIEW_PHASES.length;
  const stepPercent = Math.round((state.currentPhase / totalPhases) * 100);
  return {
    currentPhase: state.currentPhase,
    currentPhaseTitle: phase.title,
    completedCount,
    totalPhases,
    stepPercent,
  };
}

export interface ToneCheckPreparedInput {
  hasStyleDefined: boolean;
  styleDescription: string;
  texts: Array<{
    source: string;
    title: string;
    excerpt: string;
  }>;
}

export function buildToneCheckInput(state: ProjectState): ToneCheckPreparedInput {
  const reg = state?.registry;
  const styleText = (reg?.styleGuidelines ?? '').trim();
  const genreText = (reg?.genreAndTone ?? '').trim();

  const styleParts: string[] = [];
  if (styleText) {
    styleParts.push(`Voce e stile (Fase 4): ${styleText}`);
  }
  if (genreText) {
    styleParts.push(`Genere e tono: ${genreText}`);
  }

  const texts: ToneCheckPreparedInput['texts'] = [];

  for (const chapter of (state?.chapters ?? []).slice(-6)) {
    const clean = (chapter?.content ?? '').trim();
    if (!clean) continue;
    texts.push({
      source: BOOK_CHAPTER_STATUS_LABELS[chapter.status],
      title: `Capitolo ${chapter.order}: ${chapter.title}`,
      excerpt: clean.slice(0, 700),
    });
  }

  for (const draft of (state?.drafts ?? []).slice(-6)) {
    const clean = (draft?.content ?? '').trim();
    if (!clean) continue;
    texts.push({
      source: DRAFT_STATUS_LABELS[draft.status],
      title: draft.title,
      excerpt: clean.slice(0, 700),
    });
  }

  for (const idea of (state?.ideas ?? []).slice(-6)) {
    const clean = (idea?.content ?? '').trim();
    if (!clean) continue;
    texts.push({
      source: IDEA_CATEGORY_LABELS[idea.category],
      title: idea.title,
      excerpt: clean.slice(0, 500),
    });
  }

  return {
    hasStyleDefined: styleText.length > 0,
    styleDescription: styleParts.join('\n'),
    texts,
  };
}

export const COVER_MOTIF_LABELS: Record<CoverMotif, string> = {
  penna: 'Penna classica',
  onde: 'Mare e onde',
  bussola: 'Viaggio e bussola',
  ulivo: 'Ramo d’ulivo',
  casa: 'Casa e famiglia',
  nessuno: 'Solo testo',
};

export const COVER_ART_STYLE_LABELS: Record<CoverArtStyle, string> = {
  incisione: 'Incisione classica',
  acquarello: 'Acquarello d’autore',
  olio: 'Olio e luce',
  architettura: 'Architettura italiana',
  minimale: 'Minimale da collezione',
};

export const COVER_ART_STYLE_DESCRIPTIONS: Record<CoverArtStyle, string> = {
  incisione: 'Tratti sottili calcografici, cornici editoriali e chiaroscuri precisi.',
  acquarello: 'Velature morbide, orizzonti liquidi e luce atmosferica.',
  olio: 'Profondità scenica, fasci di luce caldi e sagome ricche.',
  architettura: 'Proporzioni auree, archi e geometrie della grande editoria.',
  minimale: 'Ampio respiro museale con un unico segno scultoreo centrale.',
};

const SAFE_SVG_ELEMENTS = new Set([
  'svg',
  'defs',
  'g',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'path',
  'linearGradient',
  'radialGradient',
  'stop',
  'clipPath',
  'pattern',
  'mask',
]);

const SAFE_SVG_ATTRIBUTES = new Set([
  'xmlns',
  'viewBox',
  'width',
  'height',
  'preserveAspectRatio',
  'id',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'd',
  'points',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-miterlimit',
  'opacity',
  'transform',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientUnits',
  'gradientTransform',
  'spreadMethod',
  'clipPathUnits',
  'clip-path',
  'mask',
  'maskUnits',
  'maskContentUnits',
  'patternUnits',
  'patternContentUnits',
  'patternTransform',
  'shape-rendering',
  'clip-rule',
]);

const SAFE_SVG_PAINT =
  /^(?:none|currentColor|#[0-9a-f]{3,8}|[a-z]{1,24}|rgba?\([0-9eE+,.%\s-]+\)|hsla?\([0-9eE+,.%\s-]+\)|url\(#[A-Za-z_][A-Za-z0-9_.-]{0,79}\))$/i;
const SAFE_SVG_NUMBER = /^-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?(?:px|%)?$/i;

function isSafeSvgAttribute(name: string, value: string): boolean {
  if (
    !SAFE_SVG_ATTRIBUTES.has(name) ||
    value.length > 20_000 ||
    /[<>\u0000-\u001f]/.test(value)
  ) {
    return false;
  }

  if (name === 'xmlns') {
    return value === 'http://www.w3.org/2000/svg';
  }
  if (name === 'id') {
    return /^[A-Za-z_][A-Za-z0-9_.-]{0,79}$/.test(value);
  }
  if (name === 'viewBox') {
    const values = value.trim().split(/[ ,]+/).map(Number);
    return values.length === 4 && values.every(Number.isFinite) &&
      values[2] > 0 && values[3] > 0;
  }
  if (name === 'd') {
    return value.length <= 12_000 &&
      /^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]*$/.test(value);
  }
  if (name === 'points') {
    return value.length <= 12_000 &&
      /^[0-9eE+.,\s-]*$/.test(value);
  }
  if (name === 'fill' || name === 'stroke') {
    return SAFE_SVG_PAINT.test(value);
  }
  if (name === 'stop-color') {
    return /^(?:#[0-9a-f]{3,8}|[a-z]{1,24}|rgba?\([0-9eE+,.%\s-]+\)|hsla?\([0-9eE+,.%\s-]+\))$/i.test(value);
  }
  if (name === 'clip-path' || name === 'mask') {
    return /^url\(#[A-Za-z_][A-Za-z0-9_.-]{0,79}\)$/.test(value);
  }
  if (name === 'transform' || name === 'gradientTransform' || name === 'patternTransform') {
    return /^(?:(?:matrix|translate|scale|rotate|skewX|skewY)\s*\([0-9eE+,. \s-]+\)\s*)+$/.test(value);
  }
  if (name === 'preserveAspectRatio') {
    return /^(?:none|x(?:Min|Mid|Max)Y(?:Min|Mid|Max)(?:\s+(?:meet|slice))?)$/.test(value);
  }
  if (
    name === 'gradientUnits' ||
    name === 'patternUnits' ||
    name === 'patternContentUnits' ||
    name === 'clipPathUnits' ||
    name === 'maskUnits' ||
    name === 'maskContentUnits'
  ) {
    return value === 'userSpaceOnUse' || value === 'objectBoundingBox';
  }
  if (name === 'spreadMethod') {
    return value === 'pad' || value === 'reflect' || value === 'repeat';
  }
  if (name === 'stroke-linecap') {
    return value === 'butt' || value === 'round' || value === 'square';
  }
  if (name === 'stroke-linejoin') {
    return value === 'miter' || value === 'round' || value === 'bevel';
  }
  if (name === 'fill-rule' || name === 'clip-rule') {
    return value === 'nonzero' || value === 'evenodd';
  }
  if (name === 'shape-rendering') {
    return ['auto', 'optimizeSpeed', 'crispEdges', 'geometricPrecision'].includes(value);
  }
  if (name === 'stroke-dasharray') {
    return value === 'none' ||
      value.split(/[ ,]+/).every((part) => part.length > 0 && SAFE_SVG_NUMBER.test(part));
  }
  if (
    name === 'opacity' ||
    name === 'fill-opacity' ||
    name === 'stroke-opacity' ||
    name === 'stop-opacity'
  ) {
    const numeric = Number(value.replace(/%$/, ''));
    return Number.isFinite(numeric) && numeric >= 0 &&
      numeric <= (value.endsWith('%') ? 100 : 1);
  }
  if (name === 'stroke-miterlimit') {
    const numeric = Number(value);
    return Number.isFinite(numeric) && numeric >= 1 && numeric <= 100;
  }
  if (name === 'offset') {
    return SAFE_SVG_NUMBER.test(value);
  }

  return SAFE_SVG_NUMBER.test(value);
}

function parseSafeSvgAttributes(source: string): Map<string, string> | null {
  const attributes = new Map<string, string>();
  const attributePattern = /([A-Za-z_:][A-Za-z0-9:_.-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = attributePattern.exec(source)) !== null) {
    if (source.slice(cursor, match.index).trim()) return null;

    const name = match[1];
    const value = match[3] ?? match[4] ?? '';
    if (attributes.has(name) || !isSafeSvgAttribute(name, value)) return null;

    attributes.set(name, value);
    cursor = attributePattern.lastIndex;
  }

  if (source.slice(cursor).trim()) return null;
  return attributes;
}

function serializeSafeSvgTag(name: string, attributes: Map<string, string>): string {
  const serializedAttributes = Array.from(attributes.entries())
    .map(([key, value]) => key + '="' + value + '"')
    .join(' ');
  return serializedAttributes ? '<' + name + ' ' + serializedAttributes : '<' + name;
}

export function sanitizeCoverSvg(rawSvg: string): string {
  const input = (rawSvg || '').trim();
  if (!input || input.length > 180_000) return '';

  const startIndex = input.search(/<svg[\s>]/i);
  const endIndex = input.toLowerCase().lastIndexOf('</svg>');
  if (startIndex < 0 || endIndex <= startIndex) return '';

  const candidate = input.slice(startIndex, endIndex + '</svg>'.length);
  const tokenPattern = /<!--[\s\S]*?-->|<\/?[A-Za-z][A-Za-z0-9:-]*\b[^>]*>/g;
  const stack: string[] = [];
  let cursor = 0;
  let rootSeen = false;
  let rootClosed = false;
  let rootAttributes = new Map<string, string>();
  let sanitized = '';
  let token: RegExpExecArray | null;

  while ((token = tokenPattern.exec(candidate)) !== null) {
    const textBetween = candidate.slice(cursor, token.index);
    if (textBetween.trim()) return '';
    sanitized += textBetween;
    cursor = tokenPattern.lastIndex;

    const markup = token[0];
    if (markup.startsWith('<!--')) continue;

    const parsedTag = markup.match(/^<\s*(\/?)\s*([A-Za-z][A-Za-z0-9:-]*)\b([\s\S]*?)\s*(\/?)>$/);
    if (!parsedTag) return '';

    const isClosing = parsedTag[1] === '/';
    const name = parsedTag[2];
    const attributeText = parsedTag[3];
    const selfClosing = parsedTag[4] === '/';

    if (!SAFE_SVG_ELEMENTS.has(name) || rootClosed) return '';

    if (isClosing) {
      if (selfClosing || attributeText.trim() || stack[stack.length - 1] !== name) {
        return '';
      }
      stack.pop();
      sanitized += '</' + name + '>';
      if (name === 'svg') rootClosed = true;
      continue;
    }

    if (!rootSeen) {
      if (name !== 'svg' || stack.length !== 0 || selfClosing) return '';
      rootSeen = true;
    } else if (stack.length === 0 || name === 'svg') {
      return '';
    }

    const attributes = parseSafeSvgAttributes(attributeText);
    if (!attributes) return '';
    if (name === 'svg') rootAttributes = new Map(attributes);

    sanitized += serializeSafeSvgTag(name, attributes);
    if (selfClosing) {
      sanitized += '/>';
    } else {
      sanitized += '>';
      stack.push(name);
    }
  }

  if (
    candidate.slice(cursor).trim() ||
    !rootSeen ||
    !rootClosed ||
    stack.length !== 0
  ) {
    return '';
  }

  if (!rootAttributes.has('viewBox')) {
    rootAttributes.set('viewBox', '0 0 800 1200');
  }
  if (!rootAttributes.has('xmlns')) {
    rootAttributes.set('xmlns', 'http://www.w3.org/2000/svg');
  }

  const rootEnd = sanitized.indexOf('>');
  if (rootEnd < 0) return '';
  const rebuiltRoot = serializeSafeSvgTag('svg', rootAttributes) + '>';
  sanitized = rebuiltRoot + sanitized.slice(rootEnd + 1);

  return sanitized.length <= 180_000 ? sanitized : '';
}

export function deriveCoverMotifFromState(state: ProjectState): CoverMotif {
  const combined = `${state.registry.bookWorkingTitle} ${state.registry.bookConcept} ${state.registry.genreAndTone}`.toLowerCase();
  if (/(mare|porto|nave|barca|pescator|onda|spiaggia|isola)/.test(combined)) return 'onde';
  if (/(viagg|strad|treno|avventur|scopert|cammin|bussola)/.test(combined)) return 'bussola';
  if (/(famigl|casa|pad|mad|nonn|figl|paese|paesino|infanzia)/.test(combined)) return 'casa';
  if (/(terra|campagn|uliv|natura|montagn|bosco|orto)/.test(combined)) return 'ulivo';
  return 'penna';
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildPrintableBookHtml(state: ProjectState): string {
  const reg = state.registry;
  const sortedChapters = [...state.chapters].sort((a, b) => a.order - b.order);
  const title = escapeHtml(getDisplayBookTitle(reg.bookWorkingTitle));
  const subtitle = reg.bookSubtitle ? escapeHtml(reg.bookSubtitle) : '';
  const author = escapeHtml(getDisplayAuthorName(reg.authorName));
  const tagline = reg.coverTagline ? escapeHtml(reg.coverTagline) : '';

  const tocHtml =
    sortedChapters.length > 0
      ? sortedChapters
          .map(
            (c) =>
              `<li><span class="toc-num">Capitolo ${c.order}</span> — <strong>${escapeHtml(c.title)}</strong></li>`
          )
          .join('\n')
      : '<li>Nessun capitolo ancora inserito.</li>';

  const chaptersHtml =
    sortedChapters.length > 0
      ? sortedChapters
          .map((c) => {
            const paragraphs = (c.content || c.summary || 'Testo in preparazione insieme all’autore.')
              .split(/\n{2,}/)
              .map((p) => p.trim())
              .filter(Boolean)
              .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`)
              .join('\n');
            return `<section class="chapter">
  <p class="chapter-kicker">Capitolo ${c.order}</p>
  <h2>${escapeHtml(c.title)}</h2>
  ${paragraphs}
</section>`;
          })
          .join('\n')
      : `<section class="chapter">
  <h2>Primi appunti del libro</h2>
  <p>${escapeHtml(reg.bookConcept || 'Racconta le tue storie nell’app per vedere comparire qui i capitoli completi.')}</p>
</section>`;

  return `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} — ${author}</title>
<style>
  @page { size: 6in 9in; margin: 2cm 1.8cm; }
  body {
    font-family: Georgia, "Times New Roman", serif;
    color: #1c1917;
    background: #faf8f4;
    line-height: 1.7;
    margin: 0;
    padding: 2rem 1rem;
  }
  .book-wrap { max-width: 680px; margin: 0 auto; background: #fff; padding: 3rem 2.5rem; border: 1px solid #e5dec9; }
  .title-page { text-align: center; padding: 4rem 1rem; border-bottom: 1px solid #e5dec9; page-break-after: always; }
  .author { text-transform: uppercase; letter-spacing: 0.2em; font-size: 0.9rem; color: #1e3a8a; font-weight: bold; }
  h1 { font-size: 2.3rem; line-height: 1.2; margin: 1.5rem 0 0.75rem; }
  .subtitle { font-size: 1.15rem; color: #57534e; font-style: italic; margin: 0 0 2rem; }
  .tagline { margin-top: 3rem; font-size: 0.95rem; color: #44403c; font-style: italic; }
  .toc-page { padding: 2rem 0; border-bottom: 1px solid #e5dec9; page-break-after: always; }
  .toc-page h2 { font-size: 1.4rem; margin-bottom: 1rem; color: #1e3a8a; }
  .toc-page ul { list-style: none; padding: 0; margin: 0; }
  .toc-page li { padding: 0.45rem 0; border-bottom: 1px dotted #d6cebe; }
  .chapter { padding: 2rem 0; page-break-before: always; }
  .chapter-kicker { text-transform: uppercase; letter-spacing: 0.14em; font-size: 0.8rem; color: #1e3a8a; font-weight: bold; margin: 0 0 0.4rem; }
  .chapter h2 { font-size: 1.6rem; margin: 0 0 1.4rem; line-height: 1.25; }
  .chapter p { font-size: 1.05rem; margin: 0 0 1rem; text-align: justify; }
  @media print {
    body { background: #fff; padding: 0; }
    .book-wrap { border: none; padding: 0; max-width: none; }
    .no-print { display: none; }
  }
</style>
</head>
<body>
  <div class="book-wrap">
    <p class="no-print" style="background:#eef2ff;color:#1e3a8a;padding:12px 16px;border-radius:8px;font-family:sans-serif;font-size:14px;">
      Per salvare come PDF pronto da stampare: premi <strong>Ctrl+P</strong> (o <strong>Stampa / Condividi &gt; Salva come PDF</strong> sul telefono).
    </p>
    <section class="title-page">
      <p class="author">${author}</p>
      <h1>${title}</h1>
      ${subtitle ? `<p class="subtitle">${subtitle}</p>` : ''}
      ${tagline ? `<p class="tagline">“${tagline}”</p>` : ''}
    </section>
    <section class="toc-page">
      <h2>Indice del libro</h2>
      <ul>
        ${tocHtml}
      </ul>
    </section>
    ${chaptersHtml}
  </div>
</body>
</html>`;
}

export function getChapterWordCount(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

export interface BookReadinessSummary {
  totalChapters: number;
  approvedChapters: number;
  chaptersWithMissingDetails: number;
  totalWords: number;
  estimatedPrintPages: number;
}

export function getBookReadinessSummary(state: ProjectState): BookReadinessSummary {
  const chapters = state.chapters ?? [];
  let totalWords = 0;
  let approvedChapters = 0;
  let chaptersWithMissingDetails = 0;

  for (const ch of chapters) {
    if (ch.status === 'approvata') approvedChapters += 1;
    if (Array.isArray(ch.missingDetails) && ch.missingDetails.length > 0) {
      chaptersWithMissingDetails += 1;
    }
    totalWords += getChapterWordCount(ch.content || '');
  }

  const isComic = getWorkType(state.registry.workType) === 'fumetto';
  const comicPageCount = isComic ? (state.pages?.length ?? 0) : 0;
  const estimatedPrintPages = isComic
    ? comicPageCount > 0
      ? estimateComicPrintPages(comicPageCount)
      : 0
    : totalWords > 0
      ? Math.max(1, Math.ceil(totalWords / 250))
      : 0;

  return {
    totalChapters: chapters.length,
    approvedChapters,
    chaptersWithMissingDetails,
    totalWords,
    estimatedPrintPages,
  };
}

export interface KdpPublishingMetadata {
  title: string;
  subtitle: string;
  authorName: string;
  description: string;
  trimSizeLabel: string;
  languageLabel: string;
  chapterCount: number;
  estimatedPrintPages: number;
}

export function buildKdpPublishingMetadata(
  state: ProjectState
): KdpPublishingMetadata {
  const reg = state.registry;
  const readiness = getBookReadinessSummary(state);
  const isComic = getWorkType(reg.workType) === 'fumetto';
  const title = getDisplayBookTitle(reg.bookWorkingTitle);
  const subtitle = (reg.bookSubtitle || '').trim();
  const authorName = getDisplayAuthorName(reg.authorName);

  const descParts: string[] = [];
  if (isComic) {
    const seriesName = reg.seriesName.trim();
    const volumeNumber = Math.max(1, Math.round(reg.comicSpec.volumeNumber));
    descParts.push(
      seriesName
        ? `Serie «${seriesName}», volume ${volumeNumber}.`
        : `Volume ${volumeNumber}.`
    );
  }
  if (reg.bookConcept?.trim()) {
    descParts.push(reg.bookConcept.trim());
  }
  if (reg.bookMeaning?.trim()) {
    descParts.push(reg.bookMeaning.trim());
  }
  if (reg.bookPromise?.trim()) {
    descParts.push(reg.bookPromise.trim());
  }
  if (reg.targetReaders?.trim()) {
    descParts.push(`Pensato per: ${reg.targetReaders.trim()}.`);
  }
  if (
    state.chapters.length > 0 &&
    (!reg.bookConcept?.trim() && !reg.bookMeaning?.trim() && !reg.bookPromise?.trim())
  ) {
    const firstSummaries = [...state.chapters]
      .sort((a, b) => a.order - b.order)
      .slice(0, 3)
      .map((c) => c.summary?.trim() || c.title.trim())
      .filter(Boolean);
    if (firstSummaries.length > 0) {
      descParts.push(
        `Un’opera di ${authorName}: ${firstSummaries.join(' · ')}.`
      );
    }
  }
  if (descParts.length === 0) {
    descParts.push(
      `«${title}» di ${authorName}. Aggiungi i tuoi appunti o definisci l’idea del libro per completare automaticamente questa descrizione per Amazon KDP.`
    );
  }

  return {
    title,
    subtitle,
    authorName,
    description: descParts.join('\n\n'),
    trimSizeLabel: '6" × 9" (15,24 × 22,86 cm) — Formato consigliato Amazon KDP',
    languageLabel: 'Italiano',
    chapterCount: readiness.totalChapters,
    estimatedPrintPages: readiness.estimatedPrintPages,
  };
}

export interface OnboardingWizardInput {
  authorName: string;
  bookWorkingTitle: string;
  bookSubtitle?: string;
  seriesName?: string;
  volumeNumber?: number;
  projectFormat: ProjectFormat;
  workType?: WorkType;
  comicSpec?: Partial<ComicSpec>;
  writingStyle: string;
  writingStyleCustom?: string;
  bookConcept: string;
  bookMeaning: string;
  writingGoals: string;
  dailyWritingFrequency: string;
  informationTypes: string;
  chapterTypesSummary: string;
  plannedChapterCount: number;
  coverTheme: CoverTheme;
  coverMotif: CoverMotif;
  coverTagline?: string;
}

export interface OnboardingBlueprintResult {
  suggestedTitle?: string;
  suggestedSubtitle?: string;
  suggestedTagline?: string;
  suggestedCoverTheme?: CoverTheme;
  suggestedCoverMotif?: CoverMotif;
  refinedStyleGuidelines: string;
  plannedStructureSummary: string;
  plannedChapters: Array<{
    order: number;
    title: string;
    summary: string;
  }>;
  welcomeReply: string;
  starterPrompts: string[];
}

export function applyOnboardingBlueprint(
  state: ProjectState,
  input: OnboardingWizardInput,
  blueprint?: OnboardingBlueprintResult,
  options?: { nowIso?: string }
): ProjectState {
  const now = options?.nowIso ?? new Date().toISOString();
  const combinedStyle = [input.writingStyle.trim(), input.writingStyleCustom?.trim()]
    .filter(Boolean)
    .join(' — ');

  const title =
    input.bookWorkingTitle.trim() ||
    blueprint?.suggestedTitle?.trim() ||
    'Nuovo Libro';
  const subtitle =
    input.bookSubtitle?.trim() ||
    blueprint?.suggestedSubtitle?.trim() ||
    state.registry.bookSubtitle;
  const tagline =
    input.coverTagline?.trim() ||
    blueprint?.suggestedTagline?.trim() ||
    state.registry.coverTagline;

  const coverTheme = blueprint?.suggestedCoverTheme || input.coverTheme || state.registry.coverTheme;
  const coverMotif = blueprint?.suggestedCoverMotif || input.coverMotif || state.registry.coverMotif;
  const clampedCount = Math.max(1, Math.min(30, Math.round(input.plannedChapterCount || 6)));

  const incomingPlanned = blueprint?.plannedChapters ?? [];
  const nextChapters: BookChapter[] = [...state.chapters];
  const hasPartialOnboardingOutline = state.chapters.some((chapter) =>
    /^onboarding_chapter_\d+$/.test(chapter.id)
  );
  const shouldCreateOrCompleteOutline =
    nextChapters.length === 0 || hasPartialOnboardingOutline;

  if (shouldCreateOrCompleteOutline) {
    const plannedEntries =
      incomingPlanned.length > 0
        ? incomingPlanned.slice(0, clampedCount).map((chapter, index) => ({
            order: index + 1,
            title: chapter.title.trim().slice(0, 180) || `Capitolo ${index + 1}`,
            summary: chapter.summary.trim().slice(0, 950),
          }))
        : Array.from({ length: Math.min(clampedCount, 12) }, (_, index) => {
            const order = index + 1;
            const title =
              input.projectFormat === 'saga'
                ? `Capitolo ${order}`
                : input.projectFormat === 'multi_capitolo'
                  ? `Sezione ${order}`
                  : order === 1
                    ? 'Apertura'
                    : order === Math.min(clampedCount, 12)
                      ? 'Conclusione'
                      : `Capitolo ${order}`;
            return {
              order,
              title,
              summary:
                input.chapterTypesSummary.trim().slice(0, 950) ||
                'Sezione prevista dal piano iniziale.',
            };
          });

    for (const planned of plannedEntries) {
      const stableId = `onboarding_chapter_${planned.order}`;
      const alreadyExists = nextChapters.some(
        (chapter) =>
          chapter.id === stableId ||
          chapter.order === planned.order
      );
      if (alreadyExists) continue;

      nextChapters.push({
        id: stableId,
        order: planned.order,
        title: planned.title,
        summary: planned.summary,
        content: '',
        status: 'da_completare',
        missingDetails: [],
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  const authorGreeting = input.authorName.trim() ? ` ${input.authorName.trim()}` : '';
  const defaultWelcome = `Perfetto${authorGreeting}! Ho preparato «${title}» (${PROJECT_FORMAT_LABELS[input.projectFormat]}) con il tuo stile ${combinedStyle || 'naturale'} e il tuo ritmo (${input.dailyWritingFrequency}). Iniziamo dal primo capitolo o da ciò che vuoi raccontare oggi: cosa mettiamo dentro per cominciare?`;

  const starterOpts =
    blueprint?.starterPrompts && blueprint.starterPrompts.length > 0
      ? blueprint.starterPrompts.slice(0, 4)
      : [
          'Iniziamo dal Capitolo 1',
          'Ti racconto l’idea principale',
          'Voglio aggiungere un episodio o un dettaglio',
          'Fammi una domanda mirata tu',
        ];

  const welcomeMessage: ChatMessage = {
    id: 'msg-welcome',
    role: 'assistant',
    content: blueprint?.welcomeReply?.trim() || defaultWelcome,
    createdAt: now,
    phaseId: state.currentPhase,
    quickOptions: {
      prompt: 'Scegli da dove partire oppure parla al microfono:',
      options: starterOpts,
      multiSelect: false,
    },
  };

  const hasExistingUserMessages = state.messages.some((m) => m.role === 'user');
  const hasOnboardingWelcome = state.messages.some(
    (message) => message.id === 'assistant-onboarding-welcome'
  );
  const nextMessages = hasExistingUserMessages
    ? hasOnboardingWelcome
      ? state.messages
      : [...state.messages, { ...welcomeMessage, id: 'assistant-onboarding-welcome' }]
    : [welcomeMessage];

  return {
    ...state,
    messages: nextMessages,
    chapters: nextChapters.sort((a, b) => a.order - b.order),
    registry: {
      ...state.registry,
      workType: input.workType === 'fumetto' ? 'fumetto' : state.registry.workType,
      comicSpec: input.comicSpec
        ? normalizeComicSpec({ ...state.registry.comicSpec, ...input.comicSpec })
        : state.registry.comicSpec,
      authorName: input.authorName.trim(),
      bookWorkingTitle: title,
      bookSubtitle: subtitle,
      seriesName: input.seriesName?.trim() || state.registry.seriesName,
      volumeNumber:
        typeof input.volumeNumber === 'number' && input.volumeNumber >= 1
          ? Math.round(input.volumeNumber)
          : state.registry.volumeNumber,
      projectFormat: input.projectFormat,
      coverTheme,
      coverMotif,
      coverTagline: tagline,
      bookConcept: input.bookConcept.trim() || state.registry.bookConcept,
      bookMeaning: input.bookMeaning.trim() || state.registry.bookMeaning,
      writingGoals: input.writingGoals.trim() || state.registry.writingGoals,
      dailyWritingFrequency: input.dailyWritingFrequency.trim() || state.registry.dailyWritingFrequency,
      informationTypes: input.informationTypes.trim() || state.registry.informationTypes,
      styleGuidelines:
        blueprint?.refinedStyleGuidelines?.trim() ||
        combinedStyle ||
        state.registry.styleGuidelines,
      plannedChapterCount: clampedCount,
      plannedStructure:
        blueprint?.plannedStructureSummary?.trim() ||
        input.chapterTypesSummary.trim() ||
        state.registry.plannedStructure,
      onboardingCompleted: true,
      nextAction:
        nextChapters.length > 0
          ? `Racconta le prime scene per «${nextChapters[0].title}» seguendo il ritmo ${input.dailyWritingFrequency}.`
          : 'Racconta il primo contenuto in Parla.',
    },
    lastUpdatedAt: now,
  };
}
