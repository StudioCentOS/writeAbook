import { NextRequest, NextResponse } from 'next/server';
import { getTtsGeminiClient } from '@/lib/gemini';
import { requireFirebaseUser } from '@/lib/firebaseServer';
import { getSecurityFailure } from '@/lib/accessPolicy';

interface SpeakRequestBody {
  text?: string;
  voiceName?: string;
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/\[DA CHIEDERE[^\]]*\]/gi, ' — dettaglio da chiedere all’autore — ')
    .replace(/\[DA CHIARIRE[^\]]*\]/gi, ' — dettaglio da chiarire con l’autore — ')
    .replace(/[#*_`>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 3400);
}

export async function POST(req: NextRequest) {
  try {
    await requireFirebaseUser(req);
    const body = (await req.json()) as SpeakRequestBody;
    const cleaned = cleanTextForSpeech(body?.text ?? '');

    if (!cleaned) {
      return NextResponse.json(
        { error: 'Non c’è nessun testo da leggere ad alta voce.' },
        { status: 400 }
      );
    }

    const ai = getTtsGeminiClient();
    const voiceName =
      body?.voiceName === 'Puck' || body?.voiceName === 'Kore' || body?.voiceName === 'Aoede'
        ? body.voiceName
        : 'Kore';

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: `Leggi in italiano con voce calda, chiara, naturale e calma, adatta a un lettore adulto:\n\n${cleaned}`,
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName,
            },
          },
        },
      },
    });

    const parts = response.candidates?.[0]?.content?.parts ?? [];
    const audioPart = parts.find((p) => p.inlineData?.data);
    const audioBase64 = audioPart?.inlineData?.data;
    const mimeType = audioPart?.inlineData?.mimeType || 'audio/wav';

    if (!audioBase64) {
      return NextResponse.json(
        { error: 'La voce dell’assistente non è disponibile in questo momento.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      audioBase64,
      mimeType,
    });
  } catch (error) {
    const securityFailure = getSecurityFailure(error);
    if (securityFailure) return NextResponse.json({ error: securityFailure.message }, { status: securityFailure.status });
    console.error('Errore API /api/speak:', error);
    return NextResponse.json(
      {
        error:
          'Non riesco a leggere questo testo ad alta voce in questo momento. Puoi comunque leggerlo sullo schermo.',
      },
      { status: 500 }
    );
  }
}
