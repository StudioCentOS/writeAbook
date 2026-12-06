import { NextRequest, NextResponse } from 'next/server';
import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient } from '@/lib/gemini';
import { requireBookProject } from '@/lib/firebaseServer';
import { getSecurityFailure } from '@/lib/accessPolicy';
import {
  buildToneCheckInput,
  getDisplayAuthorName,
  getDisplayBookTitle,
  type ToneCheckResult,
} from '@/lib/editorial';

const TONE_CHECK_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    coherence: {
      type: Type.STRING,
      description:
        'Valore esatto tra: "coerente", "parzialmente_coerente", "da_allineare", "stile_non_definito".',
    },
    verdictLabel: {
      type: Type.STRING,
      description:
        'Etichetta breve e chiara in italiano (es. "Tono coerente con il tuo stile", "Quasi tutto coerente", "Piccoli punti da avvicinare allo stile", "Stile ancora da definire").',
    },
    shortAnalysis: {
      type: Type.STRING,
      description:
        'Analisi breve (2-3 frasi semplici, senza gergo) che confronta i testi dell’autore con lo stile stabilito, valorizzando la sua voce naturale.',
    },
    gentleSuggestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Da 1 a 3 proposte pratiche e gentili per l’autore (sempre presentate come suggerimenti opzionali, mai come obblighi o riscritture imposte).',
    },
  },
  required: ['coherence', 'verdictLabel', 'shortAnalysis', 'gentleSuggestions'],
};

export async function POST(req: NextRequest) {
  try {
    const incoming = (await req.json()) as { bookId?: string };
    const { state } = await requireBookProject(req, incoming);
    const body = { projectState: state };
    if (!body.projectState) {
      return NextResponse.json(
        { error: 'Mancano i dati del Registro del progetto.' },
        { status: 400 }
      );
    }

    const prepared = buildToneCheckInput(body.projectState);
    if (prepared.texts.length === 0) {
      return NextResponse.json(
        {
          error:
            'Inserisci prima almeno un ricordo, un’idea o un capitolo nel progetto per poter analizzare il tono.',
        },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    const authorName = body.projectState.registry.authorName?.trim();
    const displayAuthor = getDisplayAuthorName(authorName);
    const displayTitle = getDisplayBookTitle(body.projectState.registry.bookWorkingTitle);

    const textsBlock = prepared.texts
      .map((t, idx) => `${idx + 1}. [${t.source}] ${t.title}\n"${t.excerpt}"`)
      .join('\n\n');

    const prompt = `Sei l'assistente editoriale personale per il libro "${displayTitle}" (autore: ${displayAuthor}).
Analizza brevemente i testi inseriti finora per verificare se il tono usato è coerente con lo stile stabilito nelle preferenze dell'opera.

STILE STABILITO:
${
  prepared.hasStyleDefined
    ? prepared.styleDescription
    : 'Le preferenze di Voce e stile non sono ancora state definite nel dettaglio.'
}

TESTI INSERITI DALL'AUTORE:
${textsBlock}

REGOLE:
- Parla direttamente all'autore con il "tu"${authorName ? ` (puoi rivolgerti a ${authorName})` : ''}, con calore, rispetto e italiano semplicissimo (niente gergo tecnico).
- Non riscrivere i testi e non imporre correzioni: ogni osservazione deve essere presentata come una semplice PROPOSTA ("Se vuoi...", "Potresti provare...").
- Non inventare frasi o fatti che non sono presenti nei testi sopra.
- Se lo stile non è ancora stato definito, imposta coherence = "stile_non_definito", descrivi in breve che tono emerge naturalmente dai testi e suggerisci con gentilezza di definirlo nella configurazione o nella Fase 4 ("Voce e stile").
- Mantieni l'analisi breve e concreta (massimo 3 frasi per shortAnalysis e 1-3 suggerimenti sintetici).`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: TONE_CHECK_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'L’assistente non ha restituito l’analisi del tono. Riprova tra poco.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as Omit<
      ToneCheckResult,
      'analyzedCount' | 'usedPhase4Style' | 'checkedAt'
    >;

    const result: ToneCheckResult = {
      coherence: parsed.coherence,
      verdictLabel: parsed.verdictLabel,
      shortAnalysis: parsed.shortAnalysis,
      gentleSuggestions: parsed.gentleSuggestions ?? [],
      analyzedCount: prepared.texts.length,
      usedPhase4Style: prepared.hasStyleDefined,
      checkedAt: new Date().toISOString(),
    };

    return NextResponse.json(result);
  } catch (error) {
    const securityFailure = getSecurityFailure(error);
    if (securityFailure) {
      return NextResponse.json({ error: securityFailure.message }, { status: securityFailure.status });
    }
    console.error('Errore API /api/tone-check:', error);
    const message =
      error instanceof Error
        ? error.message
        : 'Errore durante l’analisi del tono dei testi.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
