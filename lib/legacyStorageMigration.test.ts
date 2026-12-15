import test from 'node:test';
import assert from 'node:assert/strict';
import { migratedStorageKey } from './legacyStorageMigration';

test('migratedStorageKey maps legacy personal keys to neutral writebook keys', () => {
  assert.equal(
    migratedStorageKey('nome_persona_laboratorio_editoriale_v1:uid123'),
    'writebook_laboratorio_editoriale_v1:uid123'
  );
  assert.equal(
    migratedStorageKey('nome_persona_cover_motif_v1:uid123'),
    'writebook_cover_motif_v1:uid123'
  );
  assert.equal(
    migratedStorageKey('nome_persona_auto_read_v1'),
    'writebook_auto_read_v1'
  );
  assert.equal(
    migratedStorageKey('nome_persona_large_text_v2'),
    'writebook_large_text_v2'
  );
});

test('migratedStorageKey leaves neutral and unrelated keys alone', () => {
  assert.equal(migratedStorageKey('writebook_auto_read_v1'), null);
  assert.equal(migratedStorageKey('writebook_laboratorio_editoriale_v1:uid123'), null);
  assert.equal(migratedStorageKey('chiave_senza_suffisso'), null);
  assert.equal(migratedStorageKey(''), null);
});
