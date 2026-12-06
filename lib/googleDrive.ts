export const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
export const DRIVE_UPLOAD_API_BASE = 'https://www.googleapis.com/upload/drive/v3';
export const DRIVE_DEFAULT_FOLDER_NAME = 'Il Mio Libro';
export const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';
export const GOOGLE_FOLDER_MIME = 'application/vnd.google-apps.folder';
export const DRIVE_FOLDER_IDENTITY_PROPERTY = 'writeAbookIdentity';

export interface DriveSyncedFileSummary {
  id: string;
  name: string;
  mimeType: string;
  webViewLink: string;
}

export interface LinkedGoogleDriveInfo {
  folderId: string;
  folderName: string;
  folderUrl: string;
  lastSyncedAt: string;
  docFile?: DriveSyncedFileSummary;
  pdfFile?: DriveSyncedFileSummary;
  coverFile?: DriveSyncedFileSummary;
  txtFile?: DriveSyncedFileSummary;
}

export function escapeDriveQueryTerm(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function buildDriveFolderNameQuery(folderName: string): string {
  return `name = '${escapeDriveQueryTerm(folderName)}' and mimeType = '${GOOGLE_FOLDER_MIME}' and trashed = false`;
}

export function buildDriveFolderIdentityQuery(identityKey: string): string {
  return `appProperties has { key = '${DRIVE_FOLDER_IDENTITY_PROPERTY}' and value = '${escapeDriveQueryTerm(identityKey)}' } and mimeType = '${GOOGLE_FOLDER_MIME}' and trashed = false`;
}

export function sanitizeDriveFilenamePart(title: string): string {
  const clean = (title || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return clean || DRIVE_DEFAULT_FOLDER_NAME;
}

export function getDriveBookFolderName(bookTitle?: string): string {
  const safe = sanitizeDriveFilenamePart(bookTitle || '');
  if (!safe || safe === DRIVE_DEFAULT_FOLDER_NAME || safe.toLowerCase() === 'nuovo libro') {
    return DRIVE_DEFAULT_FOLDER_NAME;
  }
  return safe;
}

export function buildDriveBookFilenames(bookTitle: string): {
  docName: string;
  pdfName: string;
  coverName: string;
  txtName: string;
} {
  const safeTitle = sanitizeDriveFilenamePart(bookTitle);
  return {
    docName: `Manoscritto Modificabile — ${safeTitle}`,
    pdfName: `Libro Pronto Stampa Amazon KDP — ${safeTitle}.pdf`,
    coverName: `Copertina Alta Risoluzione KDP — ${safeTitle}.png`,
    txtName: `Scheda e Testo Completo — ${safeTitle}.txt`,
  };
}

export function buildDriveMultipartPayload(
  metadata: Record<string, unknown>,
  content: string | Buffer,
  contentType: string,
  boundary = `editorial_book_drive_${Date.now()}`
): { contentTypeHeader: string; body: Buffer } {
  const metaHeader =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${contentType}\r\n\r\n`;

  const closing = `\r\n--${boundary}--`;

  const contentBuffer =
    typeof content === 'string' ? Buffer.from(content, 'utf8') : content;

  const body = Buffer.concat([
    Buffer.from(metaHeader, 'utf8'),
    contentBuffer,
    Buffer.from(closing, 'utf8'),
  ]);

  return {
    contentTypeHeader: `multipart/related; boundary=${boundary}`,
    body,
  };
}

export function buildDriveFolderWebUrl(folderId: string): string {
  return `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`;
}

export function formatGoogleDriveItalianError(
  status: number,
  rawMessage?: string
): string {
  const lower = (rawMessage || '').toLowerCase();

  if (status === 401 || lower.includes('invalid credentials') || lower.includes('unauthenticated')) {
    return 'La sessione Google è scaduta. Tocca di nuovo «Attiva permessi Google Drive» e riprova.';
  }

  if (status === 403) {
    if (
      lower.includes('has not been used') ||
      lower.includes('is disabled') ||
      lower.includes('accessnotconfigured')
    ) {
      return 'L’API Google Drive va attivata nel progetto Google Cloud associato all’app. Attiva Google Drive API su Google Cloud e riprova.';
    }
    if (lower.includes('insufficient') || lower.includes('scope')) {
      return 'Manca il permesso per salvare i file su Google Drive. Tocca «Attiva permessi Google Drive» e spunta la casella di Google Drive.';
    }
    return 'Google Drive ha rifiutato l’operazione. Controlla di aver concesso il permesso e riprova.';
  }

  if (status === 429 || lower.includes('rate limit') || lower.includes('quota')) {
    return 'Troppe richieste verso Google Drive in pochi secondi. Attendi un attimo e riprova.';
  }

  if (status >= 500) {
    return 'Google Drive è temporaneamente occupato. Riprova tra qualche secondo.';
  }

  return rawMessage && rawMessage.trim()
    ? `Errore Google Drive: ${rawMessage.trim()}`
    : 'Non è stato possibile salvare il libro su Google Drive. Riprova tra un attimo.';
}
