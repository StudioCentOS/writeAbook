import { estimateComicPrintPages, sortComicPages } from './comicModel';
import type { ProjectState } from './editorial';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function displayTitle(state: ProjectState): string {
  const clean = state.registry.bookWorkingTitle.trim();
  if (clean && clean !== 'Nuovo Libro') return clean;
  return 'Nuovo Fumetto';
}

function displayAuthor(state: ProjectState): string {
  const clean = state.registry.authorName.trim();
  return clean || 'Autore';
}

function orderedEpisodes(state: ProjectState) {
  return [...state.chapters].sort((a, b) => a.order - b.order);
}

export function buildComicScriptSections(state: ProjectState): {
  title: string;
  author: string;
  subtitle: string;
  episodes: Array<{
    id: string;
    order: number;
    title: string;
    summary: string;
    pages: Array<{
      id: string;
      order: number;
      title: string;
      imageAssetId: string;
      status: string;
      dialogue: string[];
      captions: string[];
      effects: string[];
    }>;
  }>;
  pageCount: number;
  printPageCount: number;
} {
  const episodes = orderedEpisodes(state);
  const pages = sortComicPages(state.pages);

  return {
    title: displayTitle(state),
    author: displayAuthor(state),
    subtitle: state.registry.bookSubtitle.trim(),
    pageCount: pages.length,
    printPageCount: estimateComicPrintPages(pages.length),
    episodes: episodes.map((episode) => ({
      id: episode.id,
      order: episode.order,
      title: episode.title,
      summary: episode.summary,
      pages: pages
        .filter((page) => page.chapterId === episode.id)
        .map((page) => ({
          id: page.id,
          order: page.order,
          title: page.title,
          imageAssetId: page.imageAssetId,
          status: page.status,
          dialogue: page.balloons.map(
            (balloon) => (balloon.speaker ? balloon.speaker + ': ' : '') + balloon.text
          ),
          captions: page.captions.map(
            (caption) =>
              (caption.position === 'basso' ? 'In basso: ' : 'In alto: ') + caption.text
          ),
          effects: page.sfx.map((effect) => effect.text),
        })),
    })),
  };
}

export function buildComicScriptText(state: ProjectState): string {
  const script = buildComicScriptSections(state);
  const lines: string[] = [script.title, ''];

  if (script.subtitle) lines.push(script.subtitle, '');
  lines.push('Autore: ' + script.author);
  lines.push('Tavole: ' + script.pageCount);
  lines.push('Pagine di stampa: ' + script.printPageCount);
  lines.push('');

  for (const episode of script.episodes) {
    lines.push('='.repeat(48));
    lines.push('Episodio ' + episode.order + ': ' + episode.title);
    if (episode.summary) lines.push(episode.summary);
    lines.push('');

    for (const page of episode.pages) {
      lines.push('--- Tavola ' + page.order + (page.title ? ': ' + page.title : '') + ' ---');
      lines.push(
        page.imageAssetId
          ? 'Immagine presente: ' + page.imageAssetId
          : 'Immagine mancante.'
      );
      if (page.captions.length > 0) {
        lines.push('Didascalie:');
        for (const caption of page.captions) lines.push('  ' + caption);
      }
      if (page.dialogue.length > 0) {
        lines.push('Dialoghi:');
        for (const line of page.dialogue) lines.push('  ' + line);
      }
      if (page.effects.length > 0) {
        lines.push('Effetti: ' + page.effects.join(', '));
      }
      if (
        page.captions.length === 0 &&
        page.dialogue.length === 0 &&
        page.effects.length === 0
      ) {
        lines.push('Nessun testo in questa tavola.');
      }
      lines.push('');
    }
  }

  lines.push('Le immagini restano nel browser e nel pacchetto KDP esportato dall’app.');
  lines.push('');
  return lines.join('\n');
}

export function buildComicScriptHtml(state: ProjectState): string {
  const script = buildComicScriptSections(state);
  const body: string[] = [
    '<h1>' + escapeHtml(script.title) + '</h1>',
    script.subtitle ? '<p><strong>' + escapeHtml(script.subtitle) + '</strong></p>' : '',
    '<p>Autore: ' + escapeHtml(script.author) + '</p>',
    '<p>Tavole: ' + script.pageCount + ' · Pagine di stampa: ' + script.printPageCount + '</p>',
  ];

  for (const episode of script.episodes) {
    body.push(
      '<h2>Episodio ' + episode.order + ': ' + escapeHtml(episode.title) + '</h2>'
    );
    if (episode.summary) body.push('<p>' + escapeHtml(episode.summary) + '</p>');
    for (const page of episode.pages) {
      body.push('<h3>Tavola ' + page.order + ': ' + escapeHtml(page.title || 'Senza titolo') + '</h3>');
      body.push(
        '<p><em>' +
          (page.imageAssetId ? 'Immagine presente' : 'Immagine mancante') +
          '</em></p>'
      );
      if (page.captions.length > 0) {
        body.push('<ul>' + page.captions.map((c) => '<li>' + escapeHtml(c) + '</li>').join('') + '</ul>');
      }
      if (page.dialogue.length > 0) {
        body.push('<ul>' + page.dialogue.map((d) => '<li>' + escapeHtml(d) + '</li>').join('') + '</ul>');
      }
      if (page.effects.length > 0) {
        body.push('<p>Effetti: ' + escapeHtml(page.effects.join(', ')) + '</p>');
      }
    }
  }

  return [
    '<!DOCTYPE html>',
    '<html lang="it">',
    '<head>',
    '<meta charset="utf-8" />',
    '<title>' + escapeHtml(script.title) + '</title>',
    '</head>',
    '<body>',
    body.filter(Boolean).join('\n'),
    '</body>',
    '</html>',
  ].join('\n');
}
