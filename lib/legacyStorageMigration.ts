/**
 * Migrazione delle vecchie chiavi di memoria locale.
 *
 * Le chiavi storiche contenevano un nome proprio di persona. Le chiavi nuove
 * usano solo il prefisso neutro `writebook_`. Il riconoscimento avviene dal
 * suffisso della chiave, così il vecchio nome non deve essere scritto nel
 * sorgente: chiavi vecchie e nuove condividono lo stesso suffisso.
 */
const LEGACY_KEY_SUFFIXES = [
  '_laboratorio_editoriale_v1',
  '_cover_motif_v1',
  '_notebooklm_link_v1',
  '_gdrive_link_v1',
  '_auto_read_v1',
  '_large_text_v2',
] as const;

/**
 * Dato il nome di una chiave esistente, restituisce il nome neutro
 * corrispondente, oppure `null` se la chiave non va migrata.
 * Il suffisso utente (`:<uid>`) viene conservato.
 */
export function migratedStorageKey(key: string): string | null {
  if (key.startsWith('writebook_')) return null;
  const suffix = LEGACY_KEY_SUFFIXES.find((candidate) => key.includes(candidate));
  if (!suffix) return null;
  return 'writebook' + key.slice(key.indexOf(suffix));
}
