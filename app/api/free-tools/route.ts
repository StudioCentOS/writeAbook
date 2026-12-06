import { NextRequest, NextResponse } from 'next/server';
import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient } from '@/lib/gemini';
import { requireFirebaseUser } from '@/lib/firebaseServer';
import { getSecurityFailure } from '@/lib/accessPolicy';
import {
  checkItalianTextWithLanguageTool,
  fetchWikidataItalianInsights,
  fetchWikipediaItalianSummary,
  geocodeItalianPlaces,
  type PhotoMemoryPromptResult,
} from '@/lib/freeEditorialTools';

export const maxDuration = 45;

interface FreeToolsBody {
  action?:
    | 'wikipedia_context'
    | 'geocode_places'
    | 'proofread_italian'
    | 'photo_memory_interview';
  query?: string;
  queries?: string[];
  places?: string[];
  text?: string;
  imageBase64?: string;
  mimeType?: string;
  bookTitle?: string;
}

const PHOTO_INTERVIEW_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    suggestedTitle: {
      type: Type.STRING,
      description: 'Titolo breve e affettuoso per questo ricordo fotografico (max 7 parole).',
    },
    visualSummary: {
      type: Type.STRING,
      description:
        'Descrizione calda e rispettosa in 2 brevi frasi di ciò che si vede nella foto (senza inventare nomi o date).',
    },
    eraOrPlaceHint: {
      type: Type.STRING,
      description:
        'Indizio visivo sull’ambiente o sull’epoca (es. "foto di famiglia all’aperto", "interni anni ’60-’70") oppure stringa vuota se incerto.',
    },
    questions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Esattamente 3 domande semplici, affettuose e dirette in italiano per aiutare una persona over 60 a raccontare a voce questa foto.',
    },
  },
  required: ['suggestedTitle', 'visualSummary', 'eraOrPlaceHint', 'questions'],
};

export async function POST(req: NextRequest) {
  try {
    await requireFirebaseUser(req);
    const body = (await req.json()) as FreeToolsBody;
    const action = body.action;

    if (action === 'wikipedia_context') {
      const list = Array.isArray(body.queries)
        ? body.queries
        : body.query
          ? [body.query]
          : [];
      const cleanQueries = list.map((q) => q.trim()).filter(Boolean).slice(0, 4);
      if (cleanQueries.length === 0) {
        return NextResponse.json(
          { error: 'Scrivi almeno un luogo o fatto storico da verificare.' },
          { status: 400 }
        );
      }
      const [insightsRaw, wikidata] = await Promise.all([
        Promise.all(cleanQueries.map((q) => fetchWikipediaItalianSummary(q))),
        fetchWikidataItalianInsights(cleanQueries[0]),
      ]);
      const insights = insightsRaw.filter(
        (item): item is NonNullable<typeof item> => Boolean(item)
      );

      return NextResponse.json({
        insight: insights[0] ?? null,
        insights,
        wikidata,
      });
    }

    if (action === 'geocode_places') {
      const places = Array.isArray(body.places) ? body.places : [];
      if (places.length === 0) {
        return NextResponse.json({ markers: [] });
      }
      const markers = await geocodeItalianPlaces(places);
      return NextResponse.json({ markers });
    }

    if (action === 'proofread_italian') {
      const text = body.text?.trim() || '';
      if (!text) {
        return NextResponse.json(
          { error: 'Inserisci prima il testo del capitolo da controllare.' },
          { status: 400 }
        );
      }
      const issues = await checkItalianTextWithLanguageTool(text);
      return NextResponse.json({ issues });
    }

    if (action === 'photo_memory_interview') {
      const base64 = body.imageBase64?.trim() || '';
      const mimeType = body.mimeType?.trim() || 'image/jpeg';
      if (!base64) {
        return NextResponse.json(
          { error: 'Carica prima una fotografia.' },
          { status: 400 }
        );
      }
      if (base64.length > 6_000_000) {
        return NextResponse.json(
          { error: 'La foto è troppo pesante: scegline una leggermente più leggera.' },
          { status: 400 }
        );
      }

      const ai = getGeminiClient();
      const res = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: base64,
                },
              },
              {
                text: `Osserva questa fotografia personale per il libro "${
                  body.bookTitle?.trim() || 'Il Mio Libro'
                }".
NON inventare mai nomi propri, parentele o anni se non sono scritti chiaramente nella foto.
Descrivi con calore cosa vedi in 2 frasi semplici e proponi 3 domande facili per aiutare l’autore a raccontare a voce il ricordo di questo scatto.`,
              },
            ],
          },
        ],
        config: {
          systemInstruction:
            'Sei un intervistatore gentile e paziente che aiuta persone over 60 a trasformare vecchie foto di famiglia in ricordi scritti per il loro libro. Zero parole tecniche.',
          responseMimeType: 'application/json',
          responseSchema: PHOTO_INTERVIEW_SCHEMA,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const raw = res.text?.trim() || '{}';
      const parsed = JSON.parse(raw) as PhotoMemoryPromptResult;
      return NextResponse.json({
        result: {
          suggestedTitle: parsed.suggestedTitle || 'Ricordo da fotografia',
          visualSummary: parsed.visualSummary || 'Una fotografia speciale da raccontare.',
          eraOrPlaceHint: parsed.eraOrPlaceHint || '',
          questions:
            Array.isArray(parsed.questions) && parsed.questions.length > 0
              ? parsed.questions.slice(0, 3)
              : [
                  'Chi c’è in questa fotografia?',
                  'Dove eravate e in che periodo è stata scattata?',
                  'Qual è il dettaglio più bello che ricordi di quel giorno?',
                ],
        },
      });
    }

    return NextResponse.json(
      { error: 'Azione non riconosciuta.' },
      { status: 400 }
    );
  } catch (error) {
    const securityFailure = getSecurityFailure(error);
    if (securityFailure) return NextResponse.json({ error: securityFailure.message }, { status: securityFailure.status });
    console.error('Free tools error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Impossibile completare l’operazione in questo momento.',
      },
      { status: 500 }
    );
  }
}
