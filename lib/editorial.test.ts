import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTERVIEW_PHASES,
  WELCOME_MESSAGE_TEXT,
  applyAssistantUpdates,
  applyEditorialEngineOutput,
  applyOnboardingBlueprint,
  buildKdpPublishingMetadata,
  buildNotebookLMSourcesText,
  buildPrintableBookHtml,
  buildProjectExportText,
  buildToneCheckInput,
  canEditDraft,
  completeCurrentPhaseAndAdvance,
  createInitialProjectState,
  createManualBookChapter,
  deleteBookChapter,
  deleteChatMessage,
  deriveCoverMotifFromState,
  getBookReadinessSummary,
  getChapterWordCount,
  getDisplayAuthorName,
  getDisplayBookTitle,
  getInterviewProgressSummary,
  migrateProjectState,
  moveBookChapter,
  sanitizeCoverSvg,
  transitionChapterStatus,
  transitionDraftStatus,
  updateBookChapterManually,
  updateDraftText,
  updateIdeaNote,
  type BookChapter,
  type DraftEntry,
} from './editorial';
import {
  resolveCoverArtworkDataUrl,
  svgMarkupToDataUrl,
} from './coverStorage';

test('createInitialProjectState initializes generic 7-phase interview without hardcoded personal names', () => {
  const state = createInitialProjectState();
  assert.equal(INTERVIEW_PHASES.length, 7);
  assert.equal(state.currentPhase, 1);
  assert.equal(state.completedPhases.length, 0);
  assert.equal(state.messages.length, 1);
  assert.equal(state.messages[0].content, WELCOME_MESSAGE_TEXT);
  assert.equal(state.registry.authorName, '');
  assert.equal(getDisplayAuthorName(state.registry.authorName), 'Autore');
  assert.equal(getDisplayBookTitle(state.registry.bookWorkingTitle), 'Nuovo Libro');
  assert.equal(state.registry.onboardingCompleted, false);
  assert.equal(state.registry.projectFormat, 'libro_singolo');
  assert.deepEqual(state.chapters, []);
  assert.equal(state.registry.coverTheme, 'lapis');
});

test('approved drafts cannot be modified or transitioned without explicit unlock authorization', () => {
  const approvedDraft: DraftEntry = {
    id: 'draft-1',
    title: 'Capitolo 1 — Il porto all’alba',
    content: 'Testo approvato dall’autore.',
    status: 'approvata',
    approvedAt: '2026-12-04T10:00:00.000Z',
    createdAt: '2026-12-04T09:00:00.000Z',
    updatedAt: '2026-12-04T10:00:00.000Z',
  };

  assert.equal(canEditDraft(approvedDraft), false);

  assert.throws(() => {
    updateDraftText(approvedDraft, approvedDraft.title, 'Testo cambiato senza permesso');
  }, /autorizzazione esplicita/i);

  assert.throws(() => {
    transitionDraftStatus(approvedDraft, 'revisione');
  }, /autorizzazione esplicita/i);

  const unlocked = updateDraftText(
    approvedDraft,
    approvedDraft.title,
    'Testo rivisto con permesso dell’autore',
    { explicitUnlock: true }
  );
  assert.equal(unlocked.status, 'revisione');
  assert.equal(unlocked.approvedAt, undefined);
  assert.equal(canEditDraft(unlocked), true);
});

test('approved book chapters cannot be modified or overwritten by editorial engine without explicit unlock', () => {
  const approvedChapter: BookChapter = {
    id: 'cap-1',
    order: 1,
    title: 'Le origini a Napoli',
    summary: 'La casa di famiglia e i primi ricordi.',
    content: 'Testo approvato parola per parola dall’autore.',
    status: 'approvata',
    missingDetails: [],
    approvedAt: '2026-12-04T10:00:00.000Z',
    createdAt: '2026-12-04T09:00:00.000Z',
    updatedAt: '2026-12-04T10:00:00.000Z',
  };

  assert.throws(() => {
    transitionChapterStatus(approvedChapter, 'revisione');
  }, /autorizzazione esplicita/i);

  const unlocked = transitionChapterStatus(approvedChapter, 'revisione', {
    explicitUnlock: true,
  });
  assert.equal(unlocked.status, 'revisione');
  assert.equal(unlocked.approvedAt, undefined);

  const stateWithApproved = {
    ...createInitialProjectState(),
    chapters: [approvedChapter],
  };

  const afterEngine = applyEditorialEngineOutput(stateWithApproved, {
    reply: 'Ho aggiornato il resto del libro.',
    chapterUpdates: [
      {
        id: 'cap-1',
        order: 1,
        title: 'Le origini a Napoli',
        summary: 'Tentativo di sovrascrittura',
        content: 'Nuovo testo non richiesto',
      },
      {
        order: 2,
        title: 'Gli anni del lavoro',
        summary: 'Il primo impiego e gli incontri importanti.',
        content: 'Nel 1974 ho iniziato a lavorare in bottega.',
        missingDetails: ['Nome esatto della via [DA CHIEDERE ALL’AUTORE]'],
      },
    ],
    extractedSources: [
      {
        title: 'Primo lavoro 1974',
        content: 'Inizio in bottega nel 1974.',
        category: 'ricordo',
        factType: 'fatto_reale',
      },
    ],
  });

  assert.equal(afterEngine.chapters.length, 2);
  assert.equal(afterEngine.chapters[0].content, 'Testo approvato parola per parola dall’autore.');
  assert.equal(afterEngine.chapters[0].status, 'approvata');
  assert.equal(afterEngine.chapters[1].title, 'Gli anni del lavoro');
  assert.equal(afterEngine.chapters[1].status, 'proposta');
  assert.equal(afterEngine.ideas.length, 1);
  assert.equal(afterEngine.ideas[0].factType, 'fatto_reale');
});

test('migrateProjectState safely upgrades legacy localStorage states', () => {
  const migrated = migrateProjectState({
    currentPhase: 3,
    completedPhases: [1, 2],
    registry: {
      authorName: 'Autore di Prova',
      bookWorkingTitle: 'Vecchio Titolo',
    } as never,
  });
  assert.equal(migrated.currentPhase, 3);
  assert.deepEqual(migrated.chapters, []);
  assert.equal(migrated.registry.coverTheme, 'lapis');
  assert.equal(migrated.registry.bookWorkingTitle, 'Vecchio Titolo');
  assert.deepEqual(migrated.registry.collaboratorEmails, []);
});

test('applyAssistantUpdates merges facts and verification items without duplicates', () => {
  const initial = createInitialProjectState();
  const updated = applyAssistantUpdates(initial, {
    bookWorkingTitle: 'Le barche di Napoli',
    newConfirmedFacts: ['Nato e cresciuto vicino al porto'],
    newItemsToVerify: ['Anno esatto della prima partenza'],
  });
  const updatedAgain = applyAssistantUpdates(updated, {
    newConfirmedFacts: ['nato e cresciuto vicino al porto', 'Amava ascoltare i pescatori'],
    newItemsToVerify: ['Anno esatto della prima partenza'],
  });

  assert.equal(updatedAgain.registry.bookWorkingTitle, 'Le barche di Napoli');
  assert.equal(updatedAgain.registry.confirmedFacts.length, 2);
  assert.equal(updatedAgain.registry.itemsToVerify.length, 1);
});

test('completeCurrentPhaseAndAdvance marks current phase done and advances up to Phase 7', () => {
  let state = createInitialProjectState();
  state = completeCurrentPhaseAndAdvance(state);
  assert.equal(state.currentPhase, 2);
  assert.deepEqual(state.completedPhases, [1]);

  for (let i = 2; i <= 7; i++) {
    state = completeCurrentPhaseAndAdvance(state);
  }
  assert.equal(state.currentPhase, 7);
  assert.equal(state.completedPhases.length, 7);
});

test('buildProjectExportText and buildNotebookLMSourcesText format generic author, chapters, and facts cleanly', () => {
  const state = createInitialProjectState({
    authorName: 'Giulia Bianchi',
    bookWorkingTitle: 'Sentieri di Vento',
  });
  state.ideas.push({
    id: 'idea-1',
    title: 'Ricordo del molo',
    content: 'Il profumo del caffè alle cinque del mattino.',
    category: 'ricordo',
    factType: 'ricordo_personale',
    createdAt: '2026-12-04T12:00:00.000Z',
  });
  state.chapters.push({
    id: 'cap-1',
    order: 1,
    title: 'Il molo all’alba',
    summary: 'Prime luci sul porto.',
    content: 'Capitolo di prova.',
    status: 'proposta',
    missingDetails: [],
    createdAt: '2026-12-04T12:05:00.000Z',
    updatedAt: '2026-12-04T12:05:00.000Z',
  });

  const md = buildProjectExportText(state, 'md');
  assert.match(md, /SENTIERI DI VENTO — GIULIA BIANCHI/);
  assert.match(md, /Ricordo del molo/);
  assert.match(md, /Capitolo 1: Il molo all’alba/);
  assert.match(md, /Google Drive/);

  const nb = buildNotebookLMSourcesText(state);
  assert.match(nb, /ARCHIVIO FONTI PER NOTEBOOKLM — Sentieri di Vento/);
  assert.match(nb, /Autore: Giulia Bianchi/);
  assert.match(nb, /Ricordo del molo/);
});

test('getInterviewProgressSummary reports phase title, completed count, and step percentage', () => {
  let state = createInitialProjectState();
  const initialProgress = getInterviewProgressSummary(state);
  assert.equal(initialProgress.currentPhase, 1);
  assert.equal(initialProgress.currentPhaseTitle, 'Idea e motivazione');
  assert.equal(initialProgress.completedCount, 0);
  assert.equal(initialProgress.totalPhases, 7);
  assert.equal(initialProgress.stepPercent, 14);

  state = completeCurrentPhaseAndAdvance(state);
  state = completeCurrentPhaseAndAdvance(state);
  state = completeCurrentPhaseAndAdvance(state);
  const phase4Progress = getInterviewProgressSummary(state);
  assert.equal(phase4Progress.currentPhase, 4);
  assert.equal(phase4Progress.currentPhaseTitle, 'Voce e stile');
  assert.equal(phase4Progress.completedCount, 3);
  assert.equal(phase4Progress.stepPercent, 57);
});

test('buildToneCheckInput collects Phase 4 style and author texts cleanly', () => {
  const state = createInitialProjectState();
  assert.equal(buildToneCheckInput(state).hasStyleDefined, false);
  assert.equal(buildToneCheckInput(state).texts.length, 0);

  state.registry.styleGuidelines = 'Semplice, caldo e colloquiale, senza parole difficili.';
  state.ideas.push({
    id: 'i-1',
    title: 'Il porto',
    content: 'Mio padre camminava piano lungo la banchina.',
    category: 'ricordo',
    factType: 'ricordo_personale',
    createdAt: '2026-12-04T12:00:00.000Z',
  });
  state.drafts.push({
    id: 'd-1',
    title: 'Bozza inizio',
    content: 'La mattina presto si sentiva solo il rumore delle barche.',
    status: 'bozza',
    createdAt: '2026-12-04T12:10:00.000Z',
    updatedAt: '2026-12-04T12:10:00.000Z',
  });

  const prepared = buildToneCheckInput(state);
  assert.equal(prepared.hasStyleDefined, true);
  assert.match(prepared.styleDescription, /Semplice, caldo e colloquiale/);
  assert.equal(prepared.texts.length, 2);
});

test('buildPrintableBookHtml renders print-ready Italian manuscript and deriveCoverMotifFromState matches topic', () => {
  const state = createInitialProjectState();
  state.registry.bookWorkingTitle = 'Storie di mare e barche';
  state.registry.bookSubtitle = 'Ricordi dal porto';
  state.chapters.push({
    id: 'cap-1',
    order: 1,
    title: 'La partenza',
    summary: 'Mattina presto',
    content: 'Primo paragrafo.\n\nSecondo paragrafo.',
    status: 'proposta',
    missingDetails: [],
    createdAt: '2026-12-04T12:00:00.000Z',
    updatedAt: '2026-12-04T12:00:00.000Z',
  });

  assert.equal(deriveCoverMotifFromState(state), 'onde');
  const html = buildPrintableBookHtml(state);
  assert.match(html, /<!DOCTYPE html>/);
  assert.match(html, /Storie di mare e barche/);
  assert.match(html, /Indice del libro/);
  assert.match(html, /La partenza/);
});

test('WELCOME_MESSAGE_TEXT is concise and deleteChatMessage restores welcome when emptied', () => {
  assert.ok(WELCOME_MESSAGE_TEXT.length < 200);
  let state = createInitialProjectState();
  state.messages.push({
    id: 'user-1',
    role: 'user',
    content: 'Ciao',
    createdAt: '2026-12-05T00:00:00.000Z',
  });
  state = deleteChatMessage(state, 'user-1');
  assert.equal(state.messages.length, 1);

  state = deleteChatMessage(state, 'msg-welcome');
  assert.equal(state.messages.length, 1);
  assert.equal(state.messages[0].id, 'msg-welcome');
});

test('manual chapter creation, manual edit, and chapter deletion re-index cleanly while protecting approved chapters', () => {
  let state = createInitialProjectState();
  const c1 = createManualBookChapter(state, {
    title: 'Infanzia',
    summary: 'I primi anni',
    content: 'Testo capitolo uno.',
  });
  state = c1.nextState;
  const c2 = createManualBookChapter(state, {
    title: 'Gioventù',
    content: 'Testo capitolo due.',
  });
  state = c2.nextState;
  assert.equal(state.chapters.length, 2);
  assert.equal(state.chapters[1].order, 2);

  state = updateBookChapterManually(state, c2.createdChapter.id, {
    title: 'Gioventù al porto',
    content: 'Testo aggiornato dall’autore.',
  });
  assert.equal(state.chapters[1].title, 'Gioventù al porto');

  // Lock chapter 1
  state = {
    ...state,
    chapters: state.chapters.map((c) =>
      c.id === c1.createdChapter.id ? transitionChapterStatus(c, 'approvata') : c
    ),
  };

  assert.throws(() => {
    deleteBookChapter(state, c1.createdChapter.id);
  }, /Sbloccalo prima/i);

  assert.throws(() => {
    updateBookChapterManually(state, c1.createdChapter.id, { title: 'Altro' });
  }, /Sbloccalo prima/i);

  state = deleteBookChapter(state, c2.createdChapter.id);
  assert.equal(state.chapters.length, 1);
  assert.equal(state.chapters[0].order, 1);
});

test('updateIdeaNote updates saved memory text and classification inline', () => {
  let state = createInitialProjectState();
  state.ideas.push({
    id: 'src-1',
    title: 'Mio zio',
    content: 'Ricordo della domenica.',
    category: 'ricordo',
    factType: 'ricordo_personale',
    createdAt: '2026-12-05T00:00:00.000Z',
  });
  state = updateIdeaNote(state, 'src-1', {
    title: 'Zio Antonio al porto',
    content: 'Ogni domenica mattina portava il pane fresco.',
    factType: 'fatto_reale',
  });
  assert.equal(state.ideas[0].title, 'Zio Antonio al porto');
  assert.equal(state.ideas[0].factType, 'fatto_reale');
  assert.match(state.ideas[0].content, /pane fresco/);
});

test('moveBookChapter swaps chapter order cleanly even when chapters are approved', () => {
  let state = createInitialProjectState();
  const c1 = createManualBookChapter(state, {
    title: 'Primo capitolo',
    content: 'Uno due tre quattro cinque.',
  });
  state = c1.nextState;
  const c2 = createManualBookChapter(state, {
    title: 'Secondo capitolo',
    content: 'Sei sette otto.',
  });
  state = c2.nextState;

  // Approve chapter 1
  state = {
    ...state,
    chapters: state.chapters.map((c) =>
      c.id === c1.createdChapter.id ? transitionChapterStatus(c, 'approvata') : c
    ),
  };

  // Move chapter 1 down -> becomes order 2, chapter 2 becomes order 1
  const movedDown = moveBookChapter(state, c1.createdChapter.id, 'down');
  assert.equal(movedDown.chapters[0].id, c2.createdChapter.id);
  assert.equal(movedDown.chapters[0].order, 1);
  assert.equal(movedDown.chapters[1].id, c1.createdChapter.id);
  assert.equal(movedDown.chapters[1].order, 2);
  assert.equal(movedDown.chapters[1].status, 'approvata');

  // Out-of-bounds move returns state unchanged
  const same = moveBookChapter(movedDown, c2.createdChapter.id, 'up');
  assert.equal(same, movedDown);
});

test('getChapterWordCount and getBookReadinessSummary compute accurate metrics', () => {
  let state = createInitialProjectState();
  assert.equal(getChapterWordCount('   '), 0);
  assert.equal(getChapterWordCount('Ciao mondo, questo è un test.'), 6);

  const c1 = createManualBookChapter(state, {
    title: 'Cap 1',
    content: 'Una parola due parole tre.',
  });
  state = {
    ...c1.nextState,
    chapters: c1.nextState.chapters.map((c) => ({
      ...c,
      status: 'approvata' as const,
      missingDetails: ['Anno preciso [DA CHIEDERE ALL’AUTORE]'],
    })),
  };

  const readiness = getBookReadinessSummary(state);
  assert.equal(readiness.totalChapters, 1);
  assert.equal(readiness.approvedChapters, 1);
  assert.equal(readiness.chaptersWithMissingDetails, 1);
  assert.equal(readiness.totalWords, 5);
  assert.equal(readiness.estimatedPrintPages, 1);
});

test('buildKdpPublishingMetadata formats non-invented Amazon KDP copy fields cleanly with dynamic fallback', () => {
  const state = createInitialProjectState();
  state.registry.bookWorkingTitle = 'Profumo di Porto';
  state.registry.bookSubtitle = 'Una vita tra le barche';
  state.registry.bookConcept = 'Racconti autentici della gioventù sul molo.';
  state.registry.targetReaders = 'Figli, nipoti e amici';

  const kdp = buildKdpPublishingMetadata(state);
  assert.equal(kdp.title, 'Profumo di Porto');
  assert.equal(kdp.subtitle, 'Una vita tra le barche');
  assert.equal(kdp.authorName, 'Autore');
  assert.match(kdp.description, /Racconti autentici della gioventù sul molo/);
  assert.match(kdp.trimSizeLabel, /6" × 9"/);
  assert.equal(kdp.languageLabel, 'Italiano');
});

test('applyOnboardingBlueprint configures style, meaning, goals, frequency, info rules, cover, and planned chapters', () => {
  const initial = createInitialProjectState();
  const configured = applyOnboardingBlueprint(
    initial,
    {
      authorName: 'Marco Rossi',
      bookWorkingTitle: 'Cronache della Collina',
      projectFormat: 'saga',
      seriesName: 'Le Stagioni del Nord',
      volumeNumber: 1,
      writingStyle: 'Narrativo e immersivo',
      bookConcept: 'Un racconto generazionale ambientato tra le colline negli anni Ottanta.',
      bookMeaning: 'Custodire le radici e capire come cambiano i legami nel tempo.',
      writingGoals: 'Pubblicare una trilogia su Amazon KDP',
      dailyWritingFrequency: '2 volte al giorno (mattina e sera)',
      informationTypes: 'Mix di realtà e narrazione',
      chapterTypesSummary: 'Prologo, capitoli corali e note storiche',
      plannedChapterCount: 4,
      coverTheme: 'bosco',
      coverMotif: 'ulivo',
      coverTagline: 'Dove il tempo lascia traccia',
    },
    {
      suggestedSubtitle: 'Volume I — Le Stagioni del Nord',
      refinedStyleGuidelines: 'Narrativo e immersivo, ritmo cinematografico e attento ai dettagli sensoriali.',
      plannedStructureSummary: '4 capitoli dall’infanzia al ritorno in collina.',
      plannedChapters: [
        { order: 1, title: 'La casa tra gli ulivi', summary: 'Presentazione dei luoghi.' },
        { order: 2, title: 'L’inverno del cambiamento', summary: 'La prima svolta.' },
      ],
      welcomeReply: 'Ciao Marco! Tutto è pronto per il Volume 1 di Cronache della Collina.',
      starterPrompts: ['Iniziamo da La casa tra gli ulivi', 'Racconto il protagonista'],
    }
  );

  assert.equal(configured.registry.onboardingCompleted, true);
  assert.equal(configured.registry.authorName, 'Marco Rossi');
  assert.equal(configured.registry.projectFormat, 'saga');
  assert.equal(configured.registry.coverTheme, 'bosco');
  assert.equal(configured.registry.coverMotif, 'ulivo');
  assert.equal(configured.registry.dailyWritingFrequency, '2 volte al giorno (mattina e sera)');
  assert.equal(configured.chapters.length, 2);
  assert.equal(configured.chapters[0].status, 'da_completare');
  assert.match(configured.messages[0].content, /Cronache della Collina/);
});

test('sanitizeCoverSvg accepts safe vector markup and rejects elements or attributes outside its allowlist', () => {
  const safe = `
    <svg viewBox="0 0 800 1200" xmlns="http://www.w3.org/2000/svg" width="800" height="1200">
      <defs>
        <linearGradient id="ink" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fff" stop-opacity="1" />
          <stop offset="100%" stop-color="#121212" stop-opacity="0.9" />
        </linearGradient>
      </defs>
      <g id="cover" transform="translate(0, 0)">
        <path d="M 0 0 L 100 100 Z" fill="url(#ink)" stroke="#121212" stroke-width="2" />
      </g>
    </svg>
  `;
  const clean = sanitizeCoverSvg(safe);
  assert.ok(clean.startsWith('<svg'));
  assert.ok(clean.endsWith('</svg>'));
  assert.match(clean, /linearGradient/);
  assert.ok(clean.includes('fill="url(#ink)"'));

  const unsafe = `
    <svg onclick="alert(1)">
      <script>fetch('https://evil.test')</script>
      <foreignObject><div>bad</div></foreignObject>
      <image href="https://evil.test/x.png" />
      <path d="M0 0 L10 10" onload="evil()" />
    </svg>
  `;
  assert.equal(sanitizeCoverSvg(unsafe), '');
  assert.equal(
    sanitizeCoverSvg('<svg><path style="fill:url(https://evil.test/a.svg)" /></svg>'),
    ''
  );
  assert.equal(
    sanitizeCoverSvg('<svg><use href="data:image/svg+xml;base64,PHN2Zz4=" /></svg>'),
    ''
  );
  assert.equal(sanitizeCoverSvg('not an svg at all'), '');
});

test('svgMarkupToDataUrl and resolveCoverArtworkDataUrl prioritize safe uploaded image or sanitized SVG', () => {
  const svgUrl = svgMarkupToDataUrl('<svg viewBox="0 0 800 1200"><rect width="800" height="1200" /></svg>');
  assert.ok(svgUrl?.startsWith('data:image/svg+xml;charset=utf-8,'));

  const resolvedSvg = resolveCoverArtworkDataUrl({
    bookId: 'b1',
    artStyle: 'incisione',
    svgMarkup: '<svg viewBox="0 0 800 1200"><circle cx="400" cy="600" r="80" /></svg>',
    updatedAt: '2026-12-05T00:00:00.000Z',
  });
  assert.ok(resolvedSvg?.startsWith('data:image/svg+xml;charset=utf-8,'));

  const resolvedCustom = resolveCoverArtworkDataUrl({
    bookId: 'b1',
    artStyle: 'minimale',
    svgMarkup: '<svg viewBox="0 0 800 1200"><circle cx="400" cy="600" r="80" /></svg>',
    customImageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    updatedAt: '2026-12-05T00:00:00.000Z',
  });
  assert.equal(resolvedCustom, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(resolveCoverArtworkDataUrl(null), null);
});


test('first-book onboarding creates a deterministic starter structure when the AI blueprint is unavailable', () => {
  const state = createInitialProjectState({ id: 'book-onboarding-fallback' });
  const input = {
    authorName: 'Ada Rossi',
    bookWorkingTitle: '',
    projectFormat: 'libro_singolo' as const,
    writingStyle: 'Caldo e colloquiale',
    writingStyleCustom: '',
    bookConcept: 'Voglio raccontare la storia della mia famiglia.',
    bookMeaning: 'Lasciare i ricordi ai nipoti.',
    writingGoals: 'Completare il libro.',
    dailyWritingFrequency: 'Una volta alla settimana',
    informationTypes: 'Ricordi personali',
    chapterTypesSummary: 'Dall’infanzia a oggi.',
    plannedChapterCount: 8,
    coverTheme: 'lapis' as const,
    coverMotif: 'penna' as const,
    coverTagline: '',
  };

  const result = applyOnboardingBlueprint(state, input, undefined, {
    nowIso: '2026-12-06T10:00:00.000Z',
  });

  assert.equal(result.registry.authorName, 'Ada Rossi');
  assert.equal(result.registry.bookConcept, input.bookConcept);
  assert.equal(result.registry.bookMeaning, input.bookMeaning);
  assert.equal(result.registry.onboardingCompleted, true);
  assert.equal(result.chapters.length, 8);
  assert.equal(result.chapters[0].order, 1);
  assert.equal(result.chapters[0].id, 'onboarding_chapter_1');
  assert.equal(result.chapters[0].status, 'da_completare');
  assert.equal(result.messages.length, 1);

  const repeated = applyOnboardingBlueprint(state, input, undefined, {
    nowIso: '2026-12-07T10:00:00.000Z',
  });
  assert.deepEqual(
    repeated.chapters.map((chapter) => chapter.id),
    result.chapters.map((chapter) => chapter.id)
  );
  assert.match(result.messages[0].content, /Ada Rossi/);
  assert.equal(result.messages[0].id, 'msg-welcome');
});

test('first-book onboarding preserves existing approved chapters and author conversation', () => {
  const state = createInitialProjectState({ id: 'book-onboarding-existing' });
  const approvedChapter: BookChapter = {
    id: 'chapter-approved',
    order: 1,
    title: 'Il primo ricordo',
    summary: 'Testo già approvato.',
    content: 'Questo testo deve restare identico.',
    status: 'approvata',
    missingDetails: [],
    approvedAt: '2026-12-01T10:00:00.000Z',
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
  state.chapters = [approvedChapter];
  state.messages = [
    ...state.messages,
    {
      id: 'author-message-1',
      role: 'user',
      content: 'Vorrei raccontare il giorno del mio matrimonio.',
      createdAt: '2026-12-01T11:00:00.000Z',
      phaseId: 1,
    },
  ];

  const input = {
    authorName: 'Ada Rossi',
    bookWorkingTitle: 'La mia storia',
    projectFormat: 'libro_singolo' as const,
    writingStyle: 'Semplice e diretto',
    writingStyleCustom: '',
    bookConcept: 'La storia della mia famiglia.',
    bookMeaning: 'Conservare i ricordi.',
    writingGoals: 'Completare il libro.',
    dailyWritingFrequency: 'Una volta alla settimana',
    informationTypes: 'Ricordi personali',
    chapterTypesSummary: 'Cronologia della famiglia.',
    plannedChapterCount: 8,
    coverTheme: 'avorio' as const,
    coverMotif: 'casa' as const,
    coverTagline: '',
  };
  const blueprint = {
    suggestedTitle: 'La casa dei ricordi',
    suggestedSubtitle: 'Storie di famiglia',
    suggestedTagline: 'Una vita raccontata con parole semplici',
    suggestedCoverTheme: 'avorio' as const,
    suggestedCoverMotif: 'casa' as const,
    refinedStyleGuidelines: 'Frasi semplici, voce personale e ritmo naturale.',
    plannedStructureSummary: 'Racconto cronologico dei ricordi di famiglia.',
    plannedChapters: [
      { order: 1, title: 'Le origini', summary: 'La famiglia e i primi ricordi.' },
      { order: 2, title: 'Una nuova casa', summary: 'I cambiamenti della vita.' },
    ],
    welcomeReply: 'Cominciamo dai ricordi che vuoi conservare.',
    starterPrompts: ['Parliamo della tua famiglia.', 'Da quale ricordo vuoi iniziare?'],
  };

  const result = applyOnboardingBlueprint(state, input, blueprint, {
    nowIso: '2026-12-06T12:00:00.000Z',
  });

  assert.equal(result.registry.bookWorkingTitle, 'La mia storia');
  assert.equal(result.registry.bookSubtitle, 'Storie di famiglia');
  assert.deepEqual(result.chapters, [approvedChapter]);
  assert.equal(result.messages.length, 3);
  assert.equal(result.messages[1].id, 'author-message-1');
  assert.equal(result.messages[2].id, 'assistant-onboarding-welcome');
  assert.equal(result.messages[2].content, blueprint.welcomeReply);
  assert.equal(result.registry.onboardingCompleted, true);
});


test('first-book onboarding completes a partially persisted outline without duplicating existing starter chapters', () => {
  const state = createInitialProjectState({ id: 'book-onboarding-retry' });
  const firstChapter: BookChapter = {
    id: 'onboarding_chapter_1',
    order: 1,
    title: 'Apertura',
    summary: 'Sezione già salvata prima di una perdita di connessione.',
    content: '',
    status: 'da_completare',
    missingDetails: [],
    createdAt: '2026-12-06T09:00:00.000Z',
    updatedAt: '2026-12-06T09:00:00.000Z',
  };
  state.chapters = [firstChapter];

  const input = {
    authorName: 'Ada Rossi',
    bookWorkingTitle: 'La mia storia',
    projectFormat: 'libro_singolo' as const,
    writingStyle: 'Caldo e colloquiale',
    writingStyleCustom: '',
    bookConcept: 'La storia della mia famiglia.',
    bookMeaning: 'Conservare i ricordi.',
    writingGoals: 'Completare il libro.',
    dailyWritingFrequency: 'Una volta alla settimana',
    informationTypes: 'Ricordi personali',
    chapterTypesSummary: 'Dall’infanzia a oggi.',
    plannedChapterCount: 4,
    coverTheme: 'lapis' as const,
    coverMotif: 'penna' as const,
    coverTagline: '',
  };

  const result = applyOnboardingBlueprint(state, input, undefined, {
    nowIso: '2026-12-06T12:00:00.000Z',
  });

  assert.equal(result.chapters.length, 4);
  assert.equal(result.chapters[0].id, 'onboarding_chapter_1');
  assert.equal(result.chapters[0].summary, firstChapter.summary);
  assert.deepEqual(
    result.chapters.map((chapter) => chapter.id),
    [
      'onboarding_chapter_1',
      'onboarding_chapter_2',
      'onboarding_chapter_3',
      'onboarding_chapter_4',
    ]
  );
});
