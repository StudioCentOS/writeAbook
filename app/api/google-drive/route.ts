import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authenticateBookRequest, securityErrorResponse } from '@/lib/server/requestAuth';
import {
  buildPrintableBookHtml,
  buildProjectExportText,
  getDisplayBookTitle,
} from '@/lib/editorial';
import {
  DRIVE_API_BASE,
  DRIVE_DEFAULT_FOLDER_NAME,
  DRIVE_UPLOAD_API_BASE,
  DRIVE_FOLDER_IDENTITY_PROPERTY,
  GOOGLE_DOC_MIME,
  GOOGLE_FOLDER_MIME,
  buildDriveFolderIdentityQuery,
  buildDriveFolderNameQuery,
  buildDriveBookFilenames,
  buildDriveFolderWebUrl,
  buildDriveMultipartPayload,
  escapeDriveQueryTerm,
  formatGoogleDriveItalianError,
  getDriveBookFolderName,
  type DriveSyncedFileSummary,
} from '@/lib/googleDrive';

export const maxDuration = 60;

interface GoogleDriveRequestBody {
  action?: 'list_folder' | 'ensure_folder' | 'sync_book';
  bookId?: string;
  coverPngBase64?: string | null;
}

class GoogleDriveHttpError extends Error {
  status: number;
  rawMessage: string;

  constructor(status: number, rawMessage: string) {
    super(rawMessage);
    this.status = status;
    this.rawMessage = rawMessage;
  }
}

async function parseDriveError(res: Response): Promise<GoogleDriveHttpError> {
  const rawText = await res.text();
  let message = rawText || res.statusText;
  try {
    const parsed = JSON.parse(rawText) as {
      error?: { message?: string };
    };
    if (parsed?.error?.message) {
      message = parsed.error.message;
    }
  } catch {
    // Mantiene rawText
  }
  return new GoogleDriveHttpError(res.status, message);
}

interface RawDriveFile {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  appProperties?: Record<string, string>;
}

const DRIVE_FOLDER_FIELDS = 'files(id,name,mimeType,webViewLink,appProperties),nextPageToken';
const DRIVE_FOLDER_IDENTITY_FIELDS = 'id,name,mimeType,webViewLink,appProperties';

function getDriveFolderIdentityKey(ownerUid: string, bookId: string): string {
  return createHash('sha256')
    .update(ownerUid + ':' + bookId, 'utf8')
    .digest('hex');
}

async function findFolderByIdentity(
  accessToken: string,
  folderName: string,
  identityKey: string
): Promise<RawDriveFile | null> {
  const identityUrl = new URL(DRIVE_API_BASE + '/files');
  identityUrl.searchParams.set('q', buildDriveFolderIdentityQuery(identityKey));
  identityUrl.searchParams.set('fields', DRIVE_FOLDER_FIELDS);
  identityUrl.searchParams.set('pageSize', '2');

  const identityResponse = await fetch(identityUrl.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (!identityResponse.ok) throw await parseDriveError(identityResponse);

  const identityResult = (await identityResponse.json()) as { files?: RawDriveFile[] };
  const existingTaggedFolder = identityResult.files?.[0];
  if (existingTaggedFolder) return existingTaggedFolder;

  // Adopt one legacy folder without a WriteAbook identity marker. A folder already
  // tagged for another book is never reused, even when its visible name is identical.
  const legacyUrl = new URL(DRIVE_API_BASE + '/files');
  legacyUrl.searchParams.set('q', buildDriveFolderNameQuery(folderName));
  legacyUrl.searchParams.set('fields', DRIVE_FOLDER_FIELDS);
  legacyUrl.searchParams.set('pageSize', '100');

  let pageToken: string | null = null;
  for (let page = 0; page < 10; page += 1) {
    if (pageToken) {
      legacyUrl.searchParams.set('pageToken', pageToken);
    } else {
      legacyUrl.searchParams.delete('pageToken');
    }

    const legacyResponse = await fetch(legacyUrl.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    if (!legacyResponse.ok) throw await parseDriveError(legacyResponse);

    const legacyResult = (await legacyResponse.json()) as {
      files?: RawDriveFile[];
      nextPageToken?: string;
    };
    const legacyFolder = (legacyResult.files ?? []).find(
      (folder) => !folder.appProperties?.[DRIVE_FOLDER_IDENTITY_PROPERTY]
    );
    if (legacyFolder) {
      return tagDriveFolderWithIdentity(accessToken, legacyFolder, identityKey);
    }

    pageToken = legacyResult.nextPageToken ?? null;
    if (!pageToken) return null;
  }

  throw new GoogleDriveHttpError(
    502,
    'La cartella Drive contiene troppi risultati per verificare in sicurezza il collegamento al libro.'
  );
}

async function tagDriveFolderWithIdentity(
  accessToken: string,
  folder: RawDriveFile,
  identityKey: string
): Promise<RawDriveFile> {
  const url = new URL(
    DRIVE_API_BASE + '/files/' + encodeURIComponent(folder.id)
  );
  url.searchParams.set('fields', DRIVE_FOLDER_IDENTITY_FIELDS);
  const res = await fetch(url.toString(), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appProperties: {
        ...(folder.appProperties ?? {}),
        [DRIVE_FOLDER_IDENTITY_PROPERTY]: identityKey,
      },
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw await parseDriveError(res);
  return (await res.json()) as RawDriveFile;
}

async function createDriveFolder(
  accessToken: string,
  folderName: string,
  identityKey: string
): Promise<RawDriveFile> {
  const url = new URL(DRIVE_API_BASE + '/files');
  url.searchParams.set('fields', DRIVE_FOLDER_IDENTITY_FIELDS);
  const res = await fetch(url.toString(), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: GOOGLE_FOLDER_MIME,
      appProperties: {
        [DRIVE_FOLDER_IDENTITY_PROPERTY]: identityKey,
      },
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw await parseDriveError(res);
  return (await res.json()) as RawDriveFile;
}

async function ensureDriveFolder(
  accessToken: string,
  folderName: string,
  identityKey: string
): Promise<{ folder: RawDriveFile; created: boolean }> {
  const existing = await findFolderByIdentity(accessToken, folderName, identityKey);
  if (existing) return { folder: existing, created: false };

  const folder = await createDriveFolder(accessToken, folderName, identityKey);
  return { folder, created: true };
}

async function listFilesInFolder(
  accessToken: string,
  folderId: string
): Promise<RawDriveFile[]> {
  const q = `'${escapeDriveQueryTerm(folderId)}' in parents and trashed = false`;
  const url = `${DRIVE_API_BASE}/files?q=${encodeURIComponent(
    q
  )}&fields=${encodeURIComponent('files(id,name,mimeType,webViewLink)')}&pageSize=50`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw await parseDriveError(res);
  const data = (await res.json()) as { files?: RawDriveFile[] };
  return Array.isArray(data.files) ? data.files : [];
}

async function upsertMultipartDriveFile(params: {
  accessToken: string;
  folderId: string;
  existingFiles: RawDriveFile[];
  fileName: string;
  targetMimeType: string;
  sourceContentType: string;
  content: string | Buffer;
}): Promise<DriveSyncedFileSummary> {
  const existing = params.existingFiles.find((f) => f.name === params.fileName);
  const isUpdate = Boolean(existing?.id);

  const metadata: Record<string, unknown> = {
    name: params.fileName,
    mimeType: params.targetMimeType,
  };
  if (!isUpdate) {
    metadata.parents = [params.folderId];
  }

  const { contentTypeHeader, body } = buildDriveMultipartPayload(
    metadata,
    params.content,
    params.sourceContentType
  );

  const fields = encodeURIComponent('id,name,mimeType,webViewLink');
  const url = isUpdate
    ? `${DRIVE_UPLOAD_API_BASE}/files/${encodeURIComponent(
        existing!.id
      )}?uploadType=multipart&fields=${fields}`
    : `${DRIVE_UPLOAD_API_BASE}/files?uploadType=multipart&fields=${fields}`;

  const res = await fetch(url, {
    method: isUpdate ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': contentTypeHeader,
    },
    body: new Uint8Array(body),
  });

  if (!res.ok) throw await parseDriveError(res);
  const saved = (await res.json()) as RawDriveFile;
  return {
    id: saved.id,
    name: saved.name,
    mimeType: saved.mimeType,
    webViewLink:
      saved.webViewLink ||
      `https://drive.google.com/file/d/${encodeURIComponent(saved.id)}/view`,
  };
}

async function exportGoogleDocAsPdfBuffer(
  accessToken: string,
  docId: string
): Promise<Buffer> {
  const url = `${DRIVE_API_BASE}/files/${encodeURIComponent(
    docId
  )}/export?mimeType=${encodeURIComponent('application/pdf')}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw await parseDriveError(res);
  const arrBuf = await res.arrayBuffer();
  return Buffer.from(arrBuf);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as GoogleDriveRequestBody;
    const { state, identity, bookId } = await authenticateBookRequest(req, body.bookId);
    const folderIdentityKey = getDriveFolderIdentityKey(identity.uid, bookId);
    const authHeader = req.headers.get('Authorization') || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const accessToken = match?.[1]?.trim();

    if (!accessToken) {
      return NextResponse.json(
        {
          error:
            'Serve il permesso Google per Google Drive: tocca «Collega Google Drive» per accedere.',
          needsAuth: true,
        },
        { status: 401 }
      );
    }

    const action = body?.action || 'list_folder';

    if (action === 'list_folder') {
      const folderName = getDriveBookFolderName(state.registry.bookWorkingTitle);
      const folder = await findFolderByIdentity(accessToken, folderName, folderIdentityKey);
      if (!folder) {
        return NextResponse.json({ folder: null, files: [] });
      }
      const files = await listFilesInFolder(accessToken, folder.id);
      return NextResponse.json({
        folder: {
          id: folder.id,
          name: folder.name,
          url: folder.webViewLink || buildDriveFolderWebUrl(folder.id),
        },
        files,
      });
    }

    if (action === 'ensure_folder') {
      const folderName = getDriveBookFolderName(state.registry.bookWorkingTitle);
      const result = await ensureDriveFolder(
        accessToken,
        folderName || DRIVE_DEFAULT_FOLDER_NAME,
        folderIdentityKey
      );

      return NextResponse.json({
        folder: {
          id: result.folder.id,
          name: result.folder.name,
          url: result.folder.webViewLink || buildDriveFolderWebUrl(result.folder.id),
        },
        created: result.created,
      });
    }

    if (action === 'sync_book') {
      const bookTitle = getDisplayBookTitle(state.registry.bookWorkingTitle);
      const folderName = getDriveBookFolderName(state.registry.bookWorkingTitle);
      const { folder } = await ensureDriveFolder(
        accessToken,
        folderName || DRIVE_DEFAULT_FOLDER_NAME,
        folderIdentityKey
      );

      const existingFiles = await listFilesInFolder(accessToken, folder.id);
      const filenames = buildDriveBookFilenames(bookTitle);

      // 1. Upload/update native editable Google Doc converted from KDP HTML
      const printableHtml = buildPrintableBookHtml(state);
      const docFile = await upsertMultipartDriveFile({
        accessToken,
        folderId: folder.id,
        existingFiles,
        fileName: filenames.docName,
        targetMimeType: GOOGLE_DOC_MIME,
        sourceContentType: 'text/html; charset=UTF-8',
        content: printableHtml,
      });

      // 2. Export the Google Doc via Google Drive as real PDF and save PDF in folder
      let pdfFile: DriveSyncedFileSummary | undefined;
      try {
        const pdfBuffer = await exportGoogleDocAsPdfBuffer(accessToken, docFile.id);
        pdfFile = await upsertMultipartDriveFile({
          accessToken,
          folderId: folder.id,
          existingFiles,
          fileName: filenames.pdfName,
          targetMimeType: 'application/pdf',
          sourceContentType: 'application/pdf',
          content: pdfBuffer,
        });
      } catch (pdfErr) {
        console.warn('Avviso esportazione PDF da Google Doc:', pdfErr);
      }

      // 3. Upload/update 1600x2400 Cover PNG if provided
      let coverFile: DriveSyncedFileSummary | undefined;
      const cleanCoverBase64 = (body.coverPngBase64 || '')
        .replace(/^data:image\/png;base64,/i, '')
        .trim();
      if (cleanCoverBase64) {
        const pngBuffer = Buffer.from(cleanCoverBase64, 'base64');
        if (pngBuffer.length > 0) {
          coverFile = await upsertMultipartDriveFile({
            accessToken,
            folderId: folder.id,
            existingFiles,
            fileName: filenames.coverName,
            targetMimeType: 'image/png',
            sourceContentType: 'image/png',
            content: pngBuffer,
          });
        }
      }

      // 4. Upload/update complete plain text backup
      const fullText = buildProjectExportText(state, 'txt');
      const txtFile = await upsertMultipartDriveFile({
        accessToken,
        folderId: folder.id,
        existingFiles,
        fileName: filenames.txtName,
        targetMimeType: 'text/plain',
        sourceContentType: 'text/plain; charset=UTF-8',
        content: fullText,
      });

      return NextResponse.json({
        folderId: folder.id,
        folderName: folder.name,
        folderUrl: folder.webViewLink || buildDriveFolderWebUrl(folder.id),
        docFile,
        pdfFile,
        coverFile,
        txtFile,
      });
    }

    return NextResponse.json({ error: 'Azione non supportata.' }, { status: 400 });
  } catch (error) {
    const securityResponse = securityErrorResponse(error);
    if (securityResponse) return securityResponse;
    if (error instanceof GoogleDriveHttpError) {
      return NextResponse.json(
        {
          error: formatGoogleDriveItalianError(error.status, error.rawMessage),
          needsAuth: error.status === 401,
        },
        { status: error.status >= 400 && error.status < 600 ? error.status : 502 }
      );
    }
    const rawMsg = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: formatGoogleDriveItalianError(500, rawMsg) },
      { status: 500 }
    );
  }
}
