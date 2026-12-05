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
