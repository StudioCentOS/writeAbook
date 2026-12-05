import type {
  BookChapter,
  BookReadinessSummary,
  CoverMotif,
  CoverProposal,
  CoverTheme,
  IdeaNote,
  ProjectState,
  StudioWebSource,
  ToneCheckResult,
} from './editorial';

export function computeBookProgressPercent(
  readiness: BookReadinessSummary
): number {
  if (readiness.totalChapters === 0) {
    return readiness.totalWords > 0 ? 15 : 0;
  }
  const approvalRatio = readiness.approvedChapters / readiness.totalChapters;
  const wordRatio = Math.min(1, readiness.totalWords / 8000);
  return Math.max(
    10,
    Math.min(100, Math.round(approvalRatio * 60 + wordRatio * 40))
  );
}

export interface AgentExecutedToolStep {
  id: string;
  toolName: string;
  labelItalian: string;
  status: 'done' | 'needs_confirmation' | 'needs_google_auth' | 'skipped';
  detail: string;
}

export interface AgentStagedProposals {
  sourcesToAdd: Array<{
    title: string;
    content: string;
    category: IdeaNote['category'];
    factType: IdeaNote['factType'];
  }>;
  chaptersToUpsert: Array<{
    id?: string;
    order: number;
    title: string;
    summary: string;
    content: string;
    status: 'proposta' | 'revisione' | 'da_completare';
    missingDetails: string[];
  }>;
  coverProposals: CoverProposal[];
  registryPatch?: {
    bookWorkingTitle?: string;
    bookSubtitle?: string;
    coverTagline?: string;
    coverTheme?: CoverTheme;
    coverMotif?: CoverMotif;
    genreAndTone?: string;
    targetReaders?: string;
    publishingPreferences?: string;
    nextAction?: string;
  };
  toneAudit?: ToneCheckResult;
  kdpChecklist?: {
    readyPercent: number;
    missingSteps: string[];
    suggestedDescription: string;
    suggestedKeywords: string[];
  };
  requiresExternalSyncConfirmation?: {
    notebookLm: boolean;
    googleDrive: boolean;
  };
}

export interface BookAgentResponse {
  reply: string;
  executedSteps: AgentExecutedToolStep[];
  proposals: AgentStagedProposals;
  nextQuestion?: string;
  webSources?: StudioWebSource[];
  notebookLmSyncResult?: {
    notebookName: string;
    displayName: string;
    notebookUrl: string;
    createdCount: number;
    totalSourcesCount: number;
  };
  googleDriveSyncResult?: {
    folderId: string;
    folderName: string;
    folderUrl: string;
  };
}

export function mergeAgentProposalsIntoState(
  current: ProjectState,
  proposals: AgentStagedProposals,
  options: {
    applySources: boolean;
    applyChapters: boolean;
    applyRegistry: boolean;
    selectedCoverProposal?: CoverProposal | null;
  }
): {
  nextState: ProjectState;
  addedIdeaIds: string[];
  changedChapterIds: string[];
} {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  let nextIdeas = [...current.ideas];
  const addedIdeaIds: string[] = [];

  if (options.applySources && proposals.sourcesToAdd.length > 0) {
    const existingTitles = new Set(
      nextIdeas.map((item) => item.title.trim().toLowerCase())
    );
    proposals.sourcesToAdd.forEach((src, idx) => {
      const cleanTitle = src.title.trim().slice(0, 200);
      const cleanContent = src.content.trim().slice(0, 15000);
      if (!cleanTitle || !cleanContent) return;
      if (existingTitles.has(cleanTitle.toLowerCase())) return;
      existingTitles.add(cleanTitle.toLowerCase());
      const created: IdeaNote = {
        id: `src_ag_${now}_${idx}`,
        title: cleanTitle,
        content: cleanContent,
        category: src.category,
        factType: src.factType,
        createdAt: new Date(now + idx).toISOString(),
      };
      nextIdeas = [...nextIdeas, created];
      addedIdeaIds.push(created.id);
    });
  }

  let nextChapters = [...current.chapters];
  const changedChapterIds: string[] = [];

  if (options.applyChapters && proposals.chaptersToUpsert.length > 0) {
    for (let i = 0; i < proposals.chaptersToUpsert.length; i += 1) {
      const prop = proposals.chaptersToUpsert[i];
      const cleanTitle = prop.title.trim().slice(0, 200);
      const cleanContent = prop.content.trim().slice(0, 25000);
      if (!cleanTitle || !cleanContent) continue;

      const existingIdx = nextChapters.findIndex(
        (c) =>
          (prop.id && c.id === prop.id) ||
          c.title.trim().toLowerCase() === cleanTitle.toLowerCase()
      );

      if (existingIdx >= 0) {
        const existing = nextChapters[existingIdx];
        if (existing.status === 'approvata') {
          continue;
        }
        const updated: BookChapter = {
          ...existing,
          order: Math.max(1, Math.min(100, prop.order || existing.order)),
          title: cleanTitle,
          summary: (prop.summary || existing.summary).trim().slice(0, 1000),
          content: cleanContent,
          status:
            prop.missingDetails.length > 0
              ? 'da_completare'
              : prop.status || 'revisione',
          missingDetails: prop.missingDetails
            .map((d) => d.trim())
            .filter(Boolean)
            .slice(0, 20),
          updatedAt: nowIso,
        };
        nextChapters[existingIdx] = updated;
        changedChapterIds.push(updated.id);
      } else {
        const maxOrder = nextChapters.reduce((m, c) => Math.max(m, c.order), 0);
        const created: BookChapter = {
          id: `chap_ag_${now}_${i}`,
          order: Math.min(100, Math.max(1, prop.order || maxOrder + 1)),
          title: cleanTitle,
          summary: (prop.summary || '').trim().slice(0, 1000),
          content: cleanContent,
          status: prop.missingDetails.length > 0 ? 'da_completare' : 'proposta',
          missingDetails: prop.missingDetails
            .map((d) => d.trim())
            .filter(Boolean)
            .slice(0, 20),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        nextChapters.push(created);
        changedChapterIds.push(created.id);
      }
    }
    nextChapters = nextChapters.sort((a, b) => a.order - b.order);
  }

  let nextRegistry = { ...current.registry };
  if (options.applyRegistry && proposals.registryPatch) {
    const patch = proposals.registryPatch;
    nextRegistry = {
      ...nextRegistry,
      ...(patch.bookWorkingTitle ? { bookWorkingTitle: patch.bookWorkingTitle } : {}),
      ...(patch.bookSubtitle ? { bookSubtitle: patch.bookSubtitle } : {}),
      ...(patch.coverTagline ? { coverTagline: patch.coverTagline } : {}),
      ...(patch.coverTheme ? { coverTheme: patch.coverTheme } : {}),
      ...(patch.coverMotif ? { coverMotif: patch.coverMotif } : {}),
      ...(patch.genreAndTone ? { genreAndTone: patch.genreAndTone } : {}),
      ...(patch.targetReaders ? { targetReaders: patch.targetReaders } : {}),
      ...(patch.publishingPreferences
        ? { publishingPreferences: patch.publishingPreferences }
        : {}),
      ...(patch.nextAction ? { nextAction: patch.nextAction } : {}),
    };
  }

  if (options.selectedCoverProposal) {
    nextRegistry = {
      ...nextRegistry,
      bookWorkingTitle: options.selectedCoverProposal.title,
      bookSubtitle: options.selectedCoverProposal.subtitle,
      coverTagline: options.selectedCoverProposal.tagline,
      coverTheme: options.selectedCoverProposal.coverTheme,
      coverMotif:
        options.selectedCoverProposal.coverMotif ?? nextRegistry.coverMotif,
    };
  }

  return {
    nextState: {
      ...current,
      ideas: nextIdeas,
      chapters: nextChapters,
      registry: nextRegistry,
      lastUpdatedAt: nowIso,
    },
    addedIdeaIds,
    changedChapterIds,
  };
}
