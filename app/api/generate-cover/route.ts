import { NextRequest, NextResponse } from 'next/server';
import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient } from '@/lib/gemini';
import { requireBookProject } from '@/lib/firebaseServer';
import { getSecurityFailure } from '@/lib/accessPolicy';
import {
  COVER_ART_STYLE_LABELS,
  COVER_THEME_META,
  getDisplayAuthorName,
  getDisplayBookTitle,
  sanitizeCoverSvg,
  type CoverArtStyle,
  type CoverTheme,
} from '@/lib/editorial';

export const maxDuration = 60;

interface GenerateCoverRequest {
  bookId?: string;
  artStyle?: CoverArtStyle;
  coverTheme?: CoverTheme;
  refinementInstruction?: string;
  previousArtDirection?: string;
}

const COVER_GENERATION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    artTitle: {
      type: Type.STRING,
      description: 'Titolo breve dell’opera illustrata (2-6 parole, italiano).',
    },
    artDirectionNote: {
      type: Type.STRING,
      description:
        'Descrizione elegante in italiano (2 frasi) dell’illustrazione creata su misura per questo libro.',
    },
    suggestedSpineTitle: {
      type: Type.STRING,
      description: 'Titolo breve calibrato per il dorso verticale del libro stampato.',
    },
    backCoverBlurb: {
      type: Type.STRING,
      description:
        'Testo per la quarta di copertina (2 paragrafi intensi, concreti, senza frasi fatte, basati solo su quanto raccontato dall’autore).',
    },
    svgMarkup: {
      type: Type.STRING,
      description:
        'Codice SVG completo, valido e autosufficiente con attributo viewBox="0 0 800 1200" e xmlns="http://www.w3.org/2000/svg". ZERO tag <text> o <tspan>. Solo forme vettoriali, gradienti e livelli artistici.',
    },
  },
  required: [
    'artTitle',
    'artDirectionNote',
    'suggestedSpineTitle',
    'backCoverBlurb',
    'svgMarkup',
  ],
};

function getArtStylePromptNotes(style: CoverArtStyle): string {
  switch (style) {
    case 'incisione':
      return 'Stile INCISIONE CLASSICA (calcografia editoriale): usa linee sottili parallele, tratteggi incrociati, cornici geometriche raffinate, archi o orizzonti nitidi, contrasti chiaroscurali eleganti con tratti fini (stroke-width tra 0.8 e 2.5) e campiture tono su tono.';
    case 'acquarello':
      return 'Stile ACQUARELLO LETTERARIO: usa forme organiche fluide, velature stratificate semitrasparenti (fill-opacity 0.15 - 0.65), radialGradient e linearGradient morbidi, orizzonti poetici, luci soffuse e atmosfera mediterranea o atmosferica.';
    case 'olio':
      return 'Stile PITTURA A OLIO CLASSICHEGGIANTE: costruisci profondità scenica in 4 piani (cielo o fondo atmosferico, fascio di luce calda diagonale, elementi architettonici o naturali in controluce, primo piano scultoreo) con ricche sfumature cromatiche.';
    case 'architettura':
      return 'Stile ARCHITETTURA EDITORIALE (ispirazione grande editoria italiana del Novecento): composizione razionalista impeccabile, archi, colonnati, scale, aperture prospettiche, proporzioni auree, forme geometriche nette ed equilibrate.';
    case 'minimale':
    default:
      return 'Stile MINIMALE DA COLLEZIONE: ampissimo respiro visivo (65% spazio negativo materico), una sola figura o emblema centrale scultoreo costruito con 10-18 curve raffinate, sottili linee di sezione aurea e grande pulizia museale.';
  }
}

export async function POST(req: NextRequest) {
  try {
    const incoming = (await req.json()) as GenerateCoverRequest;
    const { state } = await requireBookProject(req, incoming);
    const body: GenerateCoverRequest = incoming;
    if (!state) {
      return NextResponse.json(
        { error: 'Mancano i dati del libro per creare la copertina illustrata.' },
        { status: 400 }
      );
    }

    const reg = state.registry;
    const artStyle: CoverArtStyle = body.artStyle || 'incisione';
    const coverTheme: CoverTheme = body.coverTheme || reg.coverTheme || 'lapis';
    const themeMeta = COVER_THEME_META[coverTheme];

    const authorDisplay = getDisplayAuthorName(reg.authorName);
    const bookDisplay = getDisplayBookTitle(reg.bookWorkingTitle);

    const chapterDigest = [...(state.chapters ?? [])]
      .sort((a, b) => a.order - b.order)
      .slice(0, 8)
      .map((c) => `Cap.${c.order} "${c.title}": ${c.summary || c.content.slice(0, 220)}`)
      .join('\n');

    const memoryDigest = (state.ideas ?? [])
      .slice(-10)
      .map((i) => `- ${i.title}: ${i.content.slice(0, 180)}`)
      .join('\n');

    const prompt = `Sei un direttore artistico di una prestigiosa casa editrice italiana (livello museale, editoria d'arte e Amazon KDP).
Devi progettare e disegnare l'ILLUSTRAZIONE DI COPERTINA VETTORIALE (formato 2:3, viewBox="0 0 800 1200") per questo libro specifico:

DATI DELL'OPERA:
- Titolo: "${bookDisplay}"
- Sottotitolo: "${reg.bookSubtitle || 'Nessuno'}"
- Frase di copertina: "${reg.coverTagline || 'Nessuna'}"
- Autore: ${authorDisplay}
- Idea centrale: ${reg.bookConcept || 'Opera personale e narrativa'}
- Significato profondo: ${reg.bookMeaning || 'Da raccontare'}
- Genere e tono: ${reg.genreAndTone || reg.styleGuidelines || 'Narrativa d’autore'}
- Tema cromatico di base scelto: ${themeMeta.label} (sfondo ${themeMeta.bgHex}, oro/accento ${themeMeta.accentHex}, inchiostro testo ${themeMeta.textHex})
- Stile visivo richiesto: ${COVER_ART_STYLE_LABELS[artStyle]} — ${getArtStylePromptNotes(artStyle)}

CAPITOLI E FONTI DELL'OPERA (ispira l'illustrazione ai luoghi, oggetti e atmosfere reali di questo testo):
${chapterDigest || 'Nessun capitolo ancora sviluppato.'}

RICORDI E IMMAGINI CHIAVE:
${memoryDigest || 'Nessun ricordo aggiuntivo.'}

${
  body.refinementInstruction?.trim()
    ? `INDICAZIONE SPECIFICA DELL'AUTORE PER QUESTA VERSIONE:\n"${body.refinementInstruction.trim()}"\n${
        body.previousArtDirection
          ? `Direzione artistica precedente da evolvere: ${body.previousArtDirection}\n`
          : ''
      }`
    : ''
}
REQUISITI TECNICI OBBLIGATORI PER svgMarkup:
1. Radice esatta: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1200" width="800" height="1200" preserveAspectRatio="xMidYMid slice">
2. ZERO TAG TESTO: NON inserire MAI elementi <text>, <tspan>, parole, lettere, numeri o loghi testuali nell'SVG! Il titolo e il nome dell'autore verranno impaginati nitidamente sopra la tavola dalla tipografia editoriale.
3. COMPOSIZIONE INTELLIGENTE PER IL TITOLO: lascia la fascia superiore (y: 120..420) relativamente calma o atmosferica in armonia con ${themeMeta.bgHex}, e concentra il soggetto illustrato più ricco nella fascia medio-bassa (y: 440..1080) così titolo e sottotitolo rimangono sempre leggibilissimi.
4. RICCHEZZA ARTISTICA REALE: usa almeno 28-60 elementi grafici curati dentro <defs> (linearGradient, radialGradient, clipPath, pattern sottili) e livelli organizzati (<g id="sfondo">, <g id="luce">, <g id="soggetto">, <g id="dettagli">). Mai forme banali infantili; crea una vera tavola d'autore degna di una libreria.
5. SICUREZZA: niente <script>, niente <foreignObject>, niente link http esterni, niente attributi on*.
6. QUARTA DI COPERTINA (backCoverBlurb): scrivi 2 paragrafi autentici e magnetici fedeli ai contenuti dell'autore, zero frasi fatte generiche.`;

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: COVER_GENERATION_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'Il laboratorio grafico non ha restuito la tavola illustrata. Riprova.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as {
      artTitle: string;
      artDirectionNote: string;
      suggestedSpineTitle: string;
      backCoverBlurb: string;
      svgMarkup: string;
    };

    const cleanSvg = sanitizeCoverSvg(parsed.svgMarkup || '');
    if (!cleanSvg) {
      return NextResponse.json(
        {
          error:
            'La tavola illustrata generata non era valida per il formato stampa. Riprova con un altro stile o indicazione.',
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      artTitle: (parsed.artTitle || 'Tavola d’autore').trim(),
      artDirectionNote: (parsed.artDirectionNote || '').trim(),
      suggestedSpineTitle: (parsed.suggestedSpineTitle || bookDisplay).trim(),
      backCoverBlurb: (parsed.backCoverBlurb || '').trim(),
      artStyle,
      svgMarkup: cleanSvg,
    });
  } catch (error) {
    const securityFailure = getSecurityFailure(error);
    if (securityFailure) {
      return NextResponse.json({ error: securityFailure.message }, { status: securityFailure.status });
    }
    console.error('Errore API /api/generate-cover:', error);
    const message =
      error instanceof Error
        ? error.message
        : 'Errore durante la creazione dell’illustrazione di copertina.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
