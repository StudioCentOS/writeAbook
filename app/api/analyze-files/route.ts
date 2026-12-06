import { NextRequest, NextResponse } from 'next/server';
import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient } from '@/lib/gemini';
import { authenticateBookRequest, securityErrorResponse } from '@/lib/server/requestAuth';
import { extractDocxTextFromBuffer } from '@/lib/docxExtract';
import {
  getDisplayAuthorName,
  getDisplayBookTitle,
} from '@/lib/editorial';
import type { AnalyzedImportResult, PreparedImportFile } from '@/lib/fileImport';

export const maxDuration = 60;

interface AnalyzeFilesRequestBody {
  bookId?: string;
  files?: PreparedImportFile[];
  authorNote?: string;
  generateChapters?: boolean;
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summaryForUncle: {
      type: Type.STRING,
      description:
        'Spiegazione calda, chiara e semplice in italiano (2-4 frasi) di tutto ciò che è stato letto e riordinato nei file caricati.',
    },
    detectedThemes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Da 1 a 5 temi principali trovati nei documenti.',
    },
    suggestedOrderNote: {
      type: Type.STRING,
      description:
        'Breve spiegazione dell’ordine cronologico o tematico scelto per organizzare i ricordi e i capitoli.',
    },
    filesReport: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          fileName: { type: Type.STRING },
          detectedDateOrPeriod: {
            type: Type.STRING,
            description: 'Anno, data o periodo ricavato dal testo (oppure "Data non indicata").',
          },
          ocrTranscript: {
            type: Type.STRING,
            description:
              'Trascrizione fedele OCR di ciò che è scritto nella foto, PDF o documento. Segnala parole illeggibili con [DA CHIARIRE CON L\'AUTORE: parola poco leggibile].',
          },
          summary: { type: Type.STRING },
          missingDetails: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'fileName',
          'detectedDateOrPeriod',
          'ocrTranscript',
          'summary',
          'missingDetails',
        ],
      },
    },
    extractedSources: {
      type: Type.ARRAY,
      description:
        'Ricordi, fatti reali, episodi o schede pronte da salvare in Ricordi e Fatti e da inviare a Google NotebookLM.',
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          content: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: ['ricordo', 'idea', 'episodio', 'persona', 'materiale', 'da_verificare'],
          },
          factType: {
            type: Type.STRING,
            enum: [
              'fatto_reale',
              'ricordo_personale',
              'opinione',
              'ricostruzione',
              'da_verificare',
            ],
          },
        },
        required: ['title', 'content', 'category', 'factType'],
      },
    },
    proposedChapters: {
      type: Type.ARRAY,
      description:
        'Capitoli ordinati e leggibili ricavati fedelmente dai file caricati (vuoto solo se l’utente ha chiesto solo appunti o non ci sono contenuti narrativi).',
      items: {
        type: Type.OBJECT,
        properties: {
          order: { type: Type.INTEGER },
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
          content: { type: Type.STRING },
          missingDetails: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['order', 'title', 'summary', 'content', 'missingDetails'],
      },
    },
    assistantFollowUpQuestion: {
      type: Type.STRING,
      description: 'Una sola domanda semplice in italiano per chiedere conferma all’autore.',
    },
  },
  required: [
    'summaryForUncle',
    'detectedThemes',
    'suggestedOrderNote',
    'filesReport',
    'extractedSources',
    'proposedChapters',
    'assistantFollowUpQuestion',
  ],
};

const DEFAULT_ANALYZE_REQUEST_LIMIT_BYTES = 4_000_000;
const EXTENDED_ANALYZE_REQUEST_LIMIT_BYTES = 19 * 1024 * 1024;
const MAX_IMPORT_FILE_BYTES = 14 * 1024 * 1024;
const MAX_IMPORT_FILES = 8;

function getAnalyzeRequestLimitBytes(): number {
  return process.env.VERCEL_SUPPORT_LARGE_REQUEST_BODY === '1'
    ? EXTENDED_ANALYZE_REQUEST_LIMIT_BYTES
    : DEFAULT_ANALYZE_REQUEST_LIMIT_BYTES;
}

function validatePreparedImportFiles(files: unknown): files is PreparedImportFile[] {
  if (!Array.isArray(files) || files.length === 0 || files.length > MAX_IMPORT_FILES) {
    return false;
  }

  return files.every((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
    const file = entry as Partial<PreparedImportFile>;
    if (
      typeof file.fileName !== 'string' ||
      !file.fileName.trim() ||
      file.fileName.length > 180 ||
      typeof file.sizeBytes !== 'number' ||
      !Number.isFinite(file.sizeBytes) ||
      file.sizeBytes < 0 ||
      file.sizeBytes > MAX_IMPORT_FILE_BYTES
    ) {
      return false;
    }

    if (file.kind === 'text') {
      return (
        typeof file.textContent === 'string' &&
        file.textContent.length > 0 &&
        file.textContent.length <= 80_000 &&
        (file.mimeType === 'application/json' ||
          file.mimeType === 'application/rtf' ||
          file.mimeType?.startsWith('text/'))
      );
    }

    const allowedMimeTypes: Record<'image' | 'pdf' | 'docx', string[]> = {
      image: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
      pdf: ['application/pdf'],
      docx: [
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ],
    };
    if (
      file.kind !== 'image' &&
      file.kind !== 'pdf' &&
      file.kind !== 'docx'
    ) {
      return false;
    }
    if (!file.mimeType || !allowedMimeTypes[file.kind].includes(file.mimeType)) {
      return false;
    }
    if (
      typeof file.base64Data !== 'string' ||
      file.base64Data.length === 0 ||
      file.base64Data.length > Math.ceil((MAX_IMPORT_FILE_BYTES * 4) / 3) ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
        file.base64Data
      )
    ) {
      return false;
    }

    const decodedBytes = Math.floor((file.base64Data.length * 3) / 4) -
      (file.base64Data.endsWith('==') ? 2 : file.base64Data.endsWith('=') ? 1 : 0);
    return decodedBytes <= MAX_IMPORT_FILE_BYTES;
  });
}

export async function GET() {
  return NextResponse.json({
    maxRequestBytes: getAnalyzeRequestLimitBytes(),
    maxFileBytes: MAX_IMPORT_FILE_BYTES,
    maxFiles: MAX_IMPORT_FILES,
  }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(req: NextRequest) {
  try {
    const configuredLimit = getAnalyzeRequestLimitBytes();
    const declaredLength = Number(req.headers.get('content-length') ?? 0);
    if (declaredLength > configuredLimit) {
      return NextResponse.json(
        { error: 'I file selezionati superano il limite di caricamento configurato. Riduci il numero o la dimensione dei file e riprova.' },
        { status: 413 }
      );
    }

    const rawBody = (await req.json()) as unknown;
    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      return NextResponse.json({ error: 'Corpo della richiesta non valido.' }, { status: 400 });
    }
    const body = rawBody as AnalyzeFilesRequestBody;
    const serializedBodyBytes = Buffer.byteLength(JSON.stringify(body), 'utf8');
    if (serializedBodyBytes > configuredLimit) {
      return NextResponse.json(
        { error: 'I file selezionati superano il limite di caricamento configurato. Riduci il numero o la dimensione dei file e riprova.' },
        { status: 413 }
      );
    }

    if (!validatePreparedImportFiles(body.files)) {
      return NextResponse.json(
        { error: 'I file caricati non sono validi. Sono ammessi al massimo 8 file, ciascuno entro 14 MB, nei formati foto, PDF, Word o testo.' },
        { status: 400 }
      );
    }
    const files = body.files;

    if (typeof body.authorNote === 'string' && body.authorNote.length > 2_000) {
      return NextResponse.json(
        { error: 'La nota sui documenti è troppo lunga. Riducila a 2.000 caratteri.' },
        { status: 400 }
      );
    }

    const parts: Array<
      { text: string } | { inlineData: { mimeType: string; data: string } }
    > = [];

    const { state } = await authenticateBookRequest(req, body.bookId);
    const authorDisplay = state
      ? getDisplayAuthorName(state.registry.authorName)
      : 'Autore';
    const bookDisplay = state
      ? getDisplayBookTitle(state.registry.bookWorkingTitle)
      : 'Il Mio Libro';

    const existingChaptersList = (state?.chapters ?? [])
      .map((c) => `Cap. ${c.order} "${c.title}" (${c.status})`)
      .join(' | ');

    const contextHeader = `PROGETTO LIBRO: "${bookDisplay}" — Autore: ${authorDisplay}
Stile concordato: ${state?.registry.styleGuidelines || state?.registry.genreAndTone || 'Italiano semplice, caldo, umano e chiaro'}
Capitoli già esistenti: ${existingChaptersList || 'Nessuno'}
Ricordi già salvati: ${(state?.ideas ?? []).length}
Nota dell'autore sui file caricati: ${body.authorNote?.trim() || 'Nessuna nota aggiuntiva'}
Richiesta capitoli dai file: ${body.generateChapters !== false ? 'SÌ, riordina e prepara anche bozze di capitoli fedeli' : 'NO, prepara solo trascrizione OCR e ricordi'}

COMPITO:
1. Leggi con massima cura OCR ogni file (anche grafia a mano su carta, foto di quaderni, lettere, ritagli di giornale, PDF scansionati, Word e file di testo).
2. Trascrivi fedelmente ogni file in filesReport.ocrTranscript. Se una parola scritta a mano è illeggibile o manca una data/nome, NON inventare mai: scrivi "[DA CHIARIRE CON L'AUTORE: ...]" ed elencalo in missingDetails.
3. Estrai schede ordinate in extractedSources distinguendo fatti reali, ricordi personali e cose da verificare.
4. Riordina i contenuti in modo cronologico o tematico naturale preparando da 1 a 2 capitoli ben leggibili in proposedChapters (senza usare luoghi comuni artificiali e senza toccare titoli già approvati).`;

    parts.push({ text: contextHeader });

    for (const file of files) {
      if (file.kind === 'image' && file.base64Data) {
        parts.push({
          text: `\n--- FILE FOTO/IMMAGINE: ${file.fileName} ---`,
        });
        parts.push({
          inlineData: {
            mimeType: file.mimeType || 'image/jpeg',
            data: file.base64Data,
          },
        });
      } else if (file.kind === 'pdf' && file.base64Data) {
        parts.push({
          text: `\n--- DOCUMENTO PDF: ${file.fileName} ---`,
        });
        parts.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: file.base64Data,
          },
        });
      } else if (file.kind === 'docx' && file.base64Data) {
        const buf = Buffer.from(file.base64Data, 'base64');
        const extracted = extractDocxTextFromBuffer(buf);
        if (!extracted.trim()) {
          return NextResponse.json(
            {
              error: `Il file Word «${file.fileName}» sembra vuoto o protetto. Prova a salvarlo come PDF o testo.`,
            },
            { status: 422 }
          );
        }
        parts.push({
          text: `\n--- DOCUMENTO WORD (.docx): ${file.fileName} ---\n${extracted.slice(0, 80000)}`,
        });
      } else if (file.kind === 'text' && file.textContent) {
        parts.push({
          text: `\n--- FILE DI TESTO: ${file.fileName} ---\n${file.textContent.slice(0, 80000)}`,
        });
      }
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction:
          'Sei un lettore OCR ed editor letterario italiano per un autore adulto. Rispetti al 100% la verità storica e le parole autentiche dell’autore: mai inventare date, luoghi o fatti assenti dai documenti. Scrivi in italiano semplice, caloroso e leggibile.',
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const rawJson = (response.text ?? '').trim();
    if (!rawJson) {
      return NextResponse.json(
        { error: 'Non sono riuscito a leggere il contenuto di questi file. Riprova tra poco.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawJson) as AnalyzedImportResult;
    return NextResponse.json(parsed);
  } catch (error) {
    const securityResponse = securityErrorResponse(error);
    if (securityResponse) return securityResponse;
    console.error('Errore API /api/analyze-files:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Errore durante la lettura OCR e il riordino dei file.',
      },
      { status: 500 }
    );
  }
}
