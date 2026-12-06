import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRIVE_DEFAULT_FOLDER_NAME,
  buildDriveBookFilenames,
  buildDriveFolderIdentityQuery,
  buildDriveFolderNameQuery,
  buildDriveFolderWebUrl,
  buildDriveMultipartPayload,
  escapeDriveQueryTerm,
  formatGoogleDriveItalianError,
  sanitizeDriveFilenamePart,
} from './googleDrive';

test('escapeDriveQueryTerm escapes backslashes and single quotes safely', () => {
  assert.equal(escapeDriveQueryTerm("Il Libro d'Oro \\ Prova"), "Il Libro d\\'Oro \\\\ Prova");
});

test('Drive folder lookup is scoped to a private per-book identity', () => {
  const identityQuery = buildDriveFolderIdentityQuery('0a1b2c3d');
  assert.match(identityQuery, /appProperties has/);
  assert.match(identityQuery, /writeAbookIdentity/);
  assert.match(identityQuery, /0a1b2c3d/);
  assert.match(identityQuery, /mimeType = 'application\\/vnd\\.google-apps\\.folder'/);

  const nameQuery = buildDriveFolderNameQuery("Il Libro d'Oro");
  assert.equal(
    nameQuery,
    "name = 'Il Libro d\\'Oro' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
  );
});

test('sanitizeDriveFilenamePart and buildDriveBookFilenames produce clean Drive and KDP filenames', () => {
  assert.equal(sanitizeDriveFilenamePart(''), DRIVE_DEFAULT_FOLDER_NAME);
  assert.equal(sanitizeDriveFilenamePart('Storie / di: "Mare"?'), 'Storie di Mare');

  const names = buildDriveBookFilenames('Profumo di Porto');
  assert.equal(names.docName, 'Manoscritto Modificabile — Profumo di Porto');
  assert.equal(names.pdfName, 'Libro Pronto Stampa Amazon KDP — Profumo di Porto.pdf');
  assert.equal(names.coverName, 'Copertina Alta Risoluzione KDP — Profumo di Porto.png');
  assert.equal(names.txtName, 'Scheda e Testo Completo — Profumo di Porto.txt');
});

test('buildDriveMultipartPayload packs JSON metadata and binary/text content cleanly', () => {
  const { contentTypeHeader, body } = buildDriveMultipartPayload(
    { name: 'copertina.png', mimeType: 'image/png' },
    Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    'image/png',
    'test_boundary'
  );

  assert.equal(contentTypeHeader, 'multipart/related; boundary=test_boundary');
  const textView = body.toString('utf8');
  assert.match(textView, /--test_boundary/);
  assert.match(textView, /"name":"copertina\.png"/);
  assert.match(textView, /Content-Type: image\/png/);
  assert.match(textView, /--test_boundary--$/);
});

test('formatGoogleDriveItalianError translates 401, 403, and 429 errors into clear Italian', () => {
  assert.match(formatGoogleDriveItalianError(401, 'Invalid Credentials'), /sessione Google è scaduta/);
  assert.match(
    formatGoogleDriveItalianError(403, 'Google Drive API has not been used in project'),
    /Google Cloud/
  );
  assert.match(
    formatGoogleDriveItalianError(403, 'Request had insufficient authentication scopes'),
    /spunta la casella/
  );
  assert.match(formatGoogleDriveItalianError(429, 'Rate limit exceeded'), /Troppe richieste/);
  assert.equal(
    buildDriveFolderWebUrl('abc123'),
    'https://drive.google.com/drive/folders/abc123'
  );
});
