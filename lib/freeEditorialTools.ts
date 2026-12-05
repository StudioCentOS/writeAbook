export interface WikipediaInsight {
  query: string;
  title: string;
  description: string;
  extract: string;
  url: string;
}

export interface BookPlaceMarker {
  query: string;
  label: string;
  displayName: string;
  lat: number;
  lon: number;
  osmUrl: string;
}

export interface ProofreadIssue {
  id: string;
  message: string;
  shortMessage: string;
  offset: number;
  length: number;
  badText: string;
  contextText: string;
  replacements: string[];
  category: string;
}

export interface PhotoMemoryPromptResult {
  suggestedTitle: string;
  visualSummary: string;
  eraOrPlaceHint: string;
  questions: string[];
}

export async function fetchWikipediaItalianSummary(
  rawQuery: string
): Promise<WikipediaInsight | null> {
  const query = rawQuery.trim();
  if (!query) return null;

  const searchUrl = new URL('https://it.wikipedia.org/w/api.php');
  searchUrl.searchParams.set('action', 'opensearch');
  searchUrl.searchParams.set('search', query);
  searchUrl.searchParams.set('limit', '1');
  searchUrl.searchParams.set('namespace', '0');
  searchUrl.searchParams.set('format', 'json');

  const searchRes = await fetch(searchUrl.toString(), {
    headers: {
      'User-Agent': 'LaboratorioEditoriale/1.0 (https://laboratorioeditoriale.it)',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!searchRes.ok) return null;

  const searchJson = (await searchRes.json()) as [string, string[], string[], string[]];
  const matchedTitle = searchJson?.[1]?.[0];
  if (!matchedTitle) return null;

  const summaryRes = await fetch(
    `https://it.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
      matchedTitle.replace(/ /g, '_')
    )}`,
    {
      headers: {
        'User-Agent': 'LaboratorioEditoriale/1.0 (https://laboratorioeditoriale.it)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    }
  );
  if (!summaryRes.ok) return null;

  const summary = (await summaryRes.json()) as {
    title?: string;
    description?: string;
    extract?: string;
    content_urls?: { desktop?: { page?: string } };
  };
  if (!summary.extract) return null;

  return {
    query,
    title: summary.title || matchedTitle,
    description: summary.description || '',
    extract: summary.extract.slice(0, 900),
    url:
      summary.content_urls?.desktop?.page ||
      `https://it.wikipedia.org/wiki/${encodeURIComponent(matchedTitle.replace(/ /g, '_'))}`,
  };
}

export async function geocodeItalianPlaces(
  placeNames: string[]
): Promise<BookPlaceMarker[]> {
  const unique = Array.from(
    new Set(
      placeNames
        .map((p) => p.trim())
        .filter((p) => p.length >= 2)
    )
  ).slice(0, 6);

  const markers: BookPlaceMarker[] = [];
  for (const name of unique) {
    try {
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.searchParams.set('q', name);
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('limit', '1');
      url.searchParams.set('accept-language', 'it');

      const res = await fetch(url.toString(), {
        headers: {
          'User-Agent': 'LaboratorioEditoriale/1.0 (https://laboratorioeditoriale.it)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) continue;

      const list = (await res.json()) as Array<{
        lat?: string;
        lon?: string;
        display_name?: string;
        name?: string;
      }>;
      const top = list?.[0];
      if (!top?.lat || !top?.lon) continue;
      const lat = Number(top.lat);
      const lon = Number(top.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      markers.push({
        query: name,
        label: top.name || name,
        displayName: top.display_name || name,
        lat,
        lon,
        osmUrl: `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(
          5
        )}#map=13/${lat.toFixed(5)}/${lon.toFixed(5)}`,
      });
    } catch {
      // Ignora singolo luogo non trovato
    }
  }
  return markers;
}

export interface WikidataInsight {
  id: string;
  label: string;
  description: string;
  url: string;
}

export interface LocalTimelineHint {
  year: string;
  excerpt: string;
  sourceTitle: string;
}

export interface LocalPersonHint {
  name: string;
  roleLabel: string;
  mentions: number;
  sources: string[];
}

export async function fetchWikidataItalianInsights(
  rawQuery: string
): Promise<WikidataInsight[]> {
  const query = rawQuery.trim();
  if (!query) return [];

  try {
    const url = new URL('https://www.wikidata.org/w/api.php');
    url.searchParams.set('action', 'wbsearchentities');
    url.searchParams.set('search', query);
    url.searchParams.set('language', 'it');
    url.searchParams.set('uselang', 'it');
    url.searchParams.set('limit', '3');
    url.searchParams.set('format', 'json');

    const res = await fetch(url.toString(), {
      headers: {
        'User-Agent': 'LaboratorioEditoriale/1.0 (https://laboratorioeditoriale.it)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];

    const json = (await res.json()) as {
      search?: Array<{
        id?: string;
        label?: string;
        description?: string;
        concepturi?: string;
      }>;
    };
    return (json.search || [])
      .filter((item) => item.id && item.label)
      .map((item) => ({
        id: String(item.id),
        label: String(item.label),
        description: String(item.description || ''),
        url: item.concepturi || `https://www.wikidata.org/wiki/${encodeURIComponent(String(item.id))}`,
      }));
  } catch {
    return [];
  }
}

export async function checkItalianTextWithLanguageTool(
  rawText: string
): Promise<ProofreadIssue[]> {
  const text = rawText.trim().slice(0, 12000);
  if (!text) return [];

  const body = new URLSearchParams();
  body.set('text', text);
  body.set('language', 'it');
  body.set('enabledOnly', 'false');

  const res = await fetch('https://api.languagetool.org/v2/check', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      'User-Agent': 'LaboratorioEditoriale/1.0',
    },
    body: body.toString(),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error('Il servizio gratuito di correzione bozze è momentaneamente occupato.');
  }

  const data = (await res.json()) as {
    matches?: Array<{
      message?: string;
      shortMessage?: string;
      offset?: number;
      length?: number;
      context?: { text?: string };
      replacements?: Array<{ value?: string }>;
      rule?: { category?: { name?: string }; id?: string };
    }>;
  };

  const matches = Array.isArray(data.matches) ? data.matches : [];
  return matches.slice(0, 25).map((m, idx) => {
    const offset = Math.max(0, Number(m.offset) || 0);
    const length = Math.max(0, Number(m.length) || 0);
    const badText = text.slice(offset, offset + length);
    return {
      id: `lt_${idx}_${offset}`,
      message: m.message || 'Possibile miglioramento linguistico.',
      shortMessage: m.shortMessage || m.message || 'Suggerimento',
      offset,
      length,
      badText,
      contextText: m.context?.text || badText,
      replacements: (m.replacements || [])
        .map((r) => r.value?.trim() || '')
        .filter(Boolean)
        .slice(0, 4),
      category: m.rule?.category?.name || 'Grammatica e stile',
    };
  });
}

const PLACE_PREPOSITION_REGEX =
  /\b(?:a|ad|in|da|di|verso|vicino\s+a|nel|nella|nello|sul|sulla)\s+([A-ZÀÈÉÌÒÙ][a-zàèéìòù'’\-]{2,}(?:\s+[A-ZÀÈÉÌÒÙ][a-zàèéìòù'’\-]{2,}){0,2})/g;

const PLACE_STOPWORDS = new Set([
  'Capitolo',
  'Ricordo',
  'Ricordi',
  'Mamma',
  'Papà',
  'Nonna',
  'Nonno',
  'Zia',
  'Zio',
  'Casa',
  'Italia',
  'Natale',
  'Pasqua',
  'Domenica',
  'Lunedì',
  'Martedì',
  'Mercoledì',
  'Giovedì',
  'Venerdì',
  'Sabato',
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
  'Signore',
  'Signora',
  'Dio',
  'Prima',
  'Dopo',
  'Quando',
  'Sempre',
]);

export function extractCandidatePlacesFromBook(
  texts: Array<{ title: string; content: string }>,
  studioPlaces: Array<{ name: string; roleOrPlace: string }> = []
): string[] {
  const candidates: string[] = [];

  for (const item of studioPlaces) {
    if (item.roleOrPlace?.trim().length >= 3) {
      candidates.push(item.roleOrPlace.trim());
    }
    if (item.name?.trim().length >= 3) {
      candidates.push(item.name.trim());
    }
  }

  for (const entry of texts) {
    const combined = `${entry.title}\n${entry.content}`;
    PLACE_PREPOSITION_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = PLACE_PREPOSITION_REGEX.exec(combined)) !== null) {
      const place = (match[1] || '').trim().replace(/[.,;:!?]+$/, '');
      if (place.length >= 3 && !PLACE_STOPWORDS.has(place)) {
        candidates.push(place);
      }
    }
  }

  return Array.from(new Set(candidates)).slice(0, 8);
}

const FAMILY_ROLE_REGEX =
  /\b(nonna|nonno|mamma|madre|papà|padre|zia|zio|cugino|cugina|fratello|sorella|marito|moglie|figlio|figlia)(?:\s+([A-ZÀÈÉÌÒÙ][a-zàèéìòù'’]{2,20}))?/gi;

export function extractLocalYearsAndPeople(
  entries: Array<{ title: string; content: string }>
): { years: LocalTimelineHint[]; people: LocalPersonHint[] } {
  const yearsMap = new Map<string, LocalTimelineHint>();
  const peopleMap = new Map<string, { roleLabel: string; mentions: number; sources: Set<string> }>();

  for (const entry of entries) {
    const text = `${entry.title}. ${entry.content}`.trim();
    if (!text) continue;

    const yearMatches = text.match(/\b(19[1-9]\d|20[0-2]\d)\b/g);
    if (yearMatches) {
      for (const y of yearMatches) {
        if (!yearsMap.has(y)) {
          const idx = text.indexOf(y);
          const start = Math.max(0, idx - 45);
          const end = Math.min(text.length, idx + 85);
          const snippet = text.slice(start, end).replace(/\s+/g, ' ').trim();
          yearsMap.set(y, {
            year: y,
            excerpt: `${start > 0 ? '…' : ''}${snippet}${end < text.length ? '…' : ''}`,
            sourceTitle: entry.title || 'Appunto',
          });
        }
      }
    }

    FAMILY_ROLE_REGEX.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = FAMILY_ROLE_REGEX.exec(text)) !== null) {
      const roleRaw = (m[1] || '').toLowerCase();
      const properName = (m[2] || '').trim();
      const label = properName
        ? `${roleRaw.charAt(0).toUpperCase() + roleRaw.slice(1)} ${properName}`
        : roleRaw.charAt(0).toUpperCase() + roleRaw.slice(1);
      const key = label.toLowerCase();
      const existing = peopleMap.get(key);
      if (existing) {
        existing.mentions += 1;
        existing.sources.add(entry.title || 'Appunto');
      } else {
        peopleMap.set(key, {
          roleLabel: properName ? roleRaw : 'Famiglia',
          mentions: 1,
          sources: new Set([entry.title || 'Appunto']),
        });
      }
    }
  }

  const years = Array.from(yearsMap.values()).sort((a, b) =>
    a.year.localeCompare(b.year)
  );
  const people: LocalPersonHint[] = Array.from(peopleMap.entries())
    .map(([key, info]) => ({
      name: key.replace(/\b\w/g, (c) => c.toUpperCase()),
      roleLabel: info.roleLabel,
      mentions: info.mentions,
      sources: Array.from(info.sources).slice(0, 4),
    }))
    .sort((a, b) => b.mentions - a.mentions)
    .slice(0, 16);

  return { years, people };
}

