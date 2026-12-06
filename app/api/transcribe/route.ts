import { NextRequest, NextResponse } from 'next/server';
import { getGeminiClient, getTtsGeminiClient } from '@/lib/gemini';
import { requireFirebaseUser } from '@/lib/firebaseServer';
import { getSecurityFailure } from '@/lib/accessPolicy';

interface TranscribeRequestBody {
  audioBase64?: string;
  mimeType?: string;
}

const TRANSCRIBE_PROMPT =
  'Trascrivi fedelmente in italiano questo messaggio vocale dell’autore. Aggiungi punteggiatura naturale, mantieni esattamente le sue parole e il suo senso senza inventare nulla e senza aggiungere commenti. Se l’audio contiene solo silenzio, rispondi solo con stringa vuota.';

export async function POST(req: NextRequest) {
  try {
    await requireFirebaseUser(req);
    const body = (await req.json()) as TranscribeRequestBody;
    const audioBase64 = body?.audioBase64?.trim();
    const mimeType = (body?.mimeType || 'audio/webm').split(';')[0].trim();

    if (!audioBase64) {
      return NextResponse.json(
        { error: 'Nessun audio ricevuto dal microfono. Riprova a parlare tenendo vicino il telefono.' },
        { status: 400 }
      );
    }

    if (audioBase64.length > 15_000_000) {
      return NextResponse.json(
        { error: 'La registrazione è troppo lunga per un singolo invio. Prova a registrare messaggi più brevi (1-2 minuti).' },
        { status: 413 }
      );
    }

    const audioPart = {
      inlineData: {
        mimeType: mimeType || 'audio/webm',
        data: audioBase64,
      },
    };
    const contents = {
      parts: [audioPart, { text: TRANSCRIBE_PROMPT }],
    };

    const ai = getGeminiClient();
    const betaAi = getTtsGeminiClient();
    let text = '';
    let lastError: unknown = null;

    for (const attempt of [
      () => ai.models.generateContent({ model: 'gemini-3.5-transcribe', contents }),
      () => betaAi.models.generateContent({ model: 'gemini-3.5-transcribe', contents }),
      () => ai.models.generateContent({ model: 'gemini-4-hydrogen', contents }),
    ]) {
      try {
        const response = await attempt();
        text = (response.text ?? '').trim();
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
      }
    }

    if (lastError) {
      throw lastError;
    }

    if (!text) {
      return NextResponse.json(
        {
          error:
            'Non ho sentito parole chiare nella registrazione. Riprova parlando vicino al microfono oppure scrivi qui sotto.',
        },
        { status: 422 }
      );
    }

    return NextResponse.json({ text });
  } catch (error) {
    const securityFailure = getSecurityFailure(error);
    if (securityFailure) return NextResponse.json({ error: securityFailure.message }, { status: securityFailure.status });
    console.error('Errore API /api/transcribe:', error);
    return NextResponse.json(
      {
        error:
          'Non sono riuscito a trasformare la voce in testo in questo momento. Puoi riprovare tra un attimo o scrivere con la tastiera.',
      },
      { status: 500 }
    );
  }
}
