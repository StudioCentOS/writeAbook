export const DEFAULT_LOGIN_EMAIL_DOMAIN = 'laboratorioeditoriale.it';

export function normalizeLoginEmail(identifier: string): string {
  const cleaned = identifier.trim().toLowerCase();
  if (!cleaned) return '';
  if (!cleaned.includes('@') && !/\s/.test(cleaned)) {
    return `${cleaned}@${DEFAULT_LOGIN_EMAIL_DOMAIN}`;
  }
  return cleaned;
}

export function formatFirebaseAuthErrorItalian(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const rawMsg =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: unknown }).message ?? '')
      : '';

  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    msg.includes('INVALID_LOGIN_CREDENTIALS')
  ) {
    return 'Email, nome utente o password non corretti. Controlla i dati e riprova.';
  }
  if (code === 'auth/invalid-email') {
    return 'Inserisci un nome utente valido (es. enricocaputo) oppure un indirizzo email valido.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Esiste già un account con questa email. Prova ad accedere dalla scheda Accedi.';
  }
  if (code === 'auth/weak-password') {
    return 'La password deve contenere almeno 6 caratteri.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Troppi tentativi ravvicinati. Attendi qualche minuto e riprova.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Connessione internet assente o instabile. Riprova tra un momento.';
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return 'Accesso con Google annullato. Puoi riprovare quando vuoi.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Questo metodo di accesso non è ancora attivo sul progetto Firebase.';
  }
  if (code === 'auth/user-disabled') {
    return 'Questo account è stato temporaneamente disabilitato.';
  }
  if (
    code === 'auth/unauthorized-domain' ||
    msg.includes('unauthorized-domain') ||
    rawMsg.includes('unauthorized-domain') ||
    msg.includes('not authorized for OAuth operations') ||
    rawMsg.includes('not authorized for OAuth operations')
  ) {
    return 'L’accesso con Google non è attivo su questo indirizzo web. Nella console Firebase, sezione Autenticazione → Impostazioni → Domini autorizzati, aggiungi il dominio del sito (per esempio writebook.studiocentos.com). L’accesso con email e password funziona subito.';
  }
  return 'Impossibile completare l’accesso in questo momento. Riprova tra qualche secondo.';
}

export function formatFirestoreSyncErrorItalian(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  let inner = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed?.error) inner = parsed.error;
  } catch {
    // Non è JSON
  }
  const lower = inner.toLowerCase();
  if (lower.includes('quota')) {
    return 'Limite giornaliero del salvataggio online raggiunto. I tuoi testi restano comunque al sicuro su questo dispositivo.';
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'Salvataggio online in attesa di autorizzazione delle regole Firestore. Puoi continuare a scrivere qui sul dispositivo.';
  }
  return inner || 'Impossibile collegare il salvataggio online in questo momento.';
}
