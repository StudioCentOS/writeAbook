import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialProjectState } from './editorial';
import { mergeAgentProposalsIntoState } from './bookAgent';

test('mergeAgentProposalsIntoState adds sources and drafts while protecting approved chapters', () => {
  const base = createInitialProjectState();
  base.chapters = [
    {
      id: 'chap_locked',
      order: 1,
      title: 'Le origini',
      summary: 'Approvato',
      content: 'Testo finale approvato dal nonno/zio',
      status: 'approvata',
      missingDetails: [],
      approvedAt: '2026-01-01T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const { nextState, addedIdeaIds, changedChapterIds } = mergeAgentProposalsIntoState(
    base,
    {
      sourcesToAdd: [
        {
          title: 'Ricordo della bottega 1972',
          content: 'Mio padre apriva alle sette.',
          category: 'ricordo',
          factType: 'fatto_reale',
        },
      ],
      chaptersToUpsert: [
        {
          id: 'chap_locked',
          order: 1,
          title: 'Le origini',
          summary: 'Tentativo di modifica',
          content: 'Sovrascrittura non autorizzata',
          status: 'revisione',
          missingDetails: [],
        },
        {
          order: 2,
          title: 'Gli anni in bottega',
          summary: 'Dal 1972 in poi',
          content: 'Mio padre apriva alle sette. [DA CHIARIRE CON L\'AUTORE: indirizzo]',
          status: 'da_completare',
          missingDetails: ['Indirizzo esatto della bottega'],
        },
      ],
      coverProposals: [
        {
          id: 'cov1',
          title: 'Il Profumo del Legno',
          subtitle: 'Una storia di famiglia',
          tagline: 'Dalla bottega ai giorni nostri',
          coverTheme: 'bordeaux',
          coverMotif: 'casa',
          reason: 'Fedele alle origini',
        },
      ],
    },
    {
      applySources: true,
      applyChapters: true,
      applyRegistry: true,
      selectedCoverProposal: {
        id: 'cov1',
        title: 'Il Profumo del Legno',
        subtitle: 'Una storia di famiglia',
        tagline: 'Dalla bottega ai giorni nostri',
        coverTheme: 'bordeaux',
        coverMotif: 'casa',
        reason: 'Fedele alle origini',
      },
    }
  );

  assert.equal(addedIdeaIds.length, 1);
  assert.equal(changedChapterIds.length, 1);
  assert.equal(nextState.chapters.length, 2);
  assert.equal(nextState.chapters[0].content, 'Testo finale approvato dal nonno/zio');
  assert.equal(nextState.chapters[1].status, 'da_completare');
  assert.equal(nextState.registry.bookWorkingTitle, 'Il Profumo del Legno');
  assert.equal(nextState.registry.coverMotif, 'casa');
});
