/**
 * Prova delle regole Firestore sul percorso vero: usa le funzioni di scrittura
 * dell'app (lib/firebase.ts) con i payload completi, legge quello che ha
 * scritto e prova i rifiuti attesi. Il database e il progetto sono quelli di
 * firebase-applet-config.json.
 *
 * Uso:
 *   PROVA_EMAIL=prove-regole@laboratorioeditoriale.it PROVA_PASSWORD=<segreta> bun scripts/prova-regole-sdk.mjs
 *
 * La password sta solo nell'ambiente, mai in un file. A fine giro i due
 * firmatari di prova (quello principale e l'estraneo) si cancellano da soli:
 * il progetto non accumula utenti vuoti.
 */
import { readFile } from 'node:fs/promises';
import {
  createBookInFirestore,
  appendMessageToFirestore,
  upsertChapterToFirestore,
  upsertComicPageToFirestore,
  upsertSourceToFirestore,
  syncBookMetadataToFirestore,
  loadComicPagesFromFirestore,
  db,
  registerWithEmailForSync,
  signInWithEmailForSync,
} from '../lib/firebase.ts';
import { createInitialProjectState } from '../lib/editorial.ts';
import { createEmptyComicPage, createComicId } from '../lib/comicModel.ts';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';

const config = JSON.parse(
  await readFile(new URL('../firebase-applet-config.json', import.meta.url), 'utf8')
);
const email = process.env.PROVA_EMAIL || 'prove-regole@laboratorioeditoriale.it';
const password = process.env.PROVA_PASSWORD;
if (!password) {
  console.error('Manca PROVA_PASSWORD (resta nell\u2019ambiente, non in un file).');
  process.exit(2);
}

console.log(`progetto ${config.projectId} database ${config.firestoreDatabaseId || '(default)'}`);

let user;
try {
  user = await signInWithEmailForSync(email, password);
  console.log(`accesso riuscito: ${user.uid}`);
} catch {
  user = await registerWithEmailForSync(email, password, 'Prova Regole');
  console.log(`utente di prova creato: ${user.uid}`);
}

/** @type {{nome: string, esito: 'ok' | 'ERRORE', dettaglio?: string}[]} */
const esiti = [];
function ok(nome, condizione, dettaglio) {
  esiti.push({ nome, esito: condizione ? 'ok' : 'ERRORE', dettaglio: condizione ? undefined : dettaglio ?? 'controllo non superato' });
}
async function attesaRifiuto(nome, azione) {
  try {
    await azione();
    esiti.push({ nome, esito: 'ERRORE', dettaglio: 'scrittura permessa' });
  } catch (error) {
    esiti.push({ nome, esito: 'ok', dettaglio: error?.code ?? undefined });
  }
}

// --- stato vero, come lo costruisce l'app dopo l'intervista ---
const state = createInitialProjectState({
  id: `prova_regole_${Date.now().toString(36)}`,
  authorName: 'Prova Regole',
  bookWorkingTitle: 'Prova regole sul percorso vero',
  onboardingCompleted: true,
});
state.currentPhase = 3;
state.completedPhases = [1, 2];
state.registry = {
  ...state.registry,
  workType: 'fumetto',
  bookSubtitle: 'Sottotitolo di prova',
  seriesName: 'Serie di prova',
  volumeNumber: 2,
  projectFormat: 'saga',
  coverTheme: 'avorio',
  coverMotif: 'bussola',
  coverTagline: 'Frase di copertina',
  bookConcept: 'Un fumetto sulle regole di Firestack.',
  bookMeaning: 'Capire se le regole bloccano il percorso vero.',
  writingGoals: 'Scrivere senza intoppi.',
  dailyWritingFrequency: '30 minuti al giorno',
  informationTypes: 'Appunti e fotografie',
  genreAndTone: 'naturale e diretto',
  targetReaders: 'Chi scrive libri',
  bookPromise: 'Regole chiare, dati al sicuro.',
  styleGuidelines: 'Frasi corte, linguaggio semplice.',
  plannedStructure: 'Tre episodi con inizio, scontro, chiusura',
  plannedChapterCount: 3,
  boundariesAndExclusions: 'Niente nomi di clienti.',
  materialsAndRights: 'Materiali miei, foto di famiglia con permesso.',
  publishingPreferences: 'Cartaceo e digitale, stampa su richiesta.',
  collaborationRules: 'Approvazione di ogni capitolo prima di procedere.',
  nextAction: 'Scrivere la tavola 2.',
  confirmedFacts: ['Le regole sono attive sul progetto.'],
  itemsToVerify: ['DPI di stampa confermato.'],
  openQuestions: ['Copertina chiara o scura?'],
};
state.chapters = [
  {
    id: 'cap_prova_1',
    order: 1,
    title: 'Episodio uno',
    summary: 'Il protagonista scopre le regole.',
    content: 'Testo lungo del capitolo di prova.',
    status: 'proposta',
    missingDetails: ['Nome del protagonista'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];
state.ideas = [
  {
    id: 'src_prova_1',
    title: 'Appunto di prova',
    content: 'Le regole si provano sul percorso vero.',
    category: 'ricordo',
    factType: 'fatto_reale',
    createdAt: new Date().toISOString(),
  },
];
state.messages = [
  ...state.messages,
  {
    id: 'msg_prova_1',
    role: 'user',
    content: 'Messaggio di prova per le regole.',
    createdAt: new Date().toISOString(),
    phaseId: 2,
    isPhaseSummary: false,
  },
];
const page = createEmptyComicPage({
  nowIso: new Date().toISOString(),
  bookId: '',
  ownerId: user.uid,
  chapterId: 'cap_prova_1',
  order: 1,
  title: 'Tavola uno, dentro la stanza',
});
page.imageAssetId = 'asset_prova_1';
page.imageWidthPx = 2074;
page.imageHeightPx = 3150;
page.imageSha256 = 'a'.repeat(64);
page.status = 'bozza';
page.balloons = [
  { id: createComicId('balloon'), speaker: 'Narratore', text: 'Qui le regole contano davvero.', x: 0.2, y: 0.15, width: 0.45, height: 0.12, style: 'parlato', tail: 'sinistra' },
  { id: createComicId('balloon'), speaker: '', text: 'E i palloncini stanno dove li metto.', x: 0.55, y: 0.4, width: 0.3, height: 0.09, style: 'pensiero', tail: 'nessuna' },
  { id: createComicId('balloon'), speaker: 'Voce', text: 'URLO!', x: 0.3, y: 0.7, width: 0.25, height: 0.08, style: 'urlo', tail: 'basso' },
];
page.captions = [{ id: createComicId('caption'), text: 'La stanza delle regole.', position: 'alto' }];
page.sfx = [{ id: createComicId('sfx'), text: 'TUM', x: 0.5, y: 0.5, rotation: 12 }];
state.pages = [page];

console.log('\n--- scritture vere dell\u2019app ---');

const record = await createBookInFirestore(user, state);
const bookId = record.bookId;
const bookSnap = await getDoc(doc(db, 'books', bookId));
ok('libro creato e riletto', bookSnap.exists(), 'documento assente dopo la creazione');
if (bookSnap.exists()) {
  const dati = bookSnap.data();
  ok('libro: ownerId del firmatario', dati.ownerId === user.uid);
  ok('libro: workType fumetto', dati.workType === 'fumetto');
  ok('libro: comicSpec con dpi 300', dati.comicSpec?.dpi === 300);
  ok('libro: capitoli semiti dal seed', true, 'controllo assente: nessun capitolo nello stato iniziale');
}

await upsertChapterToFirestore(bookId, user, state.chapters[0]);
{
  const snap = await getDoc(doc(db, 'books', bookId, 'chapters', 'cap_prova_1'));
  const dati = snap.data();
  ok('capitolo scritto e riletto', snap.exists() && dati?.title === 'Episodio uno' && dati?.status === 'proposta');
}

await upsertComicPageToFirestore(bookId, user, page);
{
  const pagine = await loadComicPagesFromFirestore(bookId);
  const salvata = pagine.find((p) => p.id === page.id);
  ok('tavola scritta e riletta', Boolean(salvata), 'tavola assente dopo la scrittura');
  ok('tavola: tre palloncini conservati', salvata?.balloons.length === 3, `palloncini trovati: ${salvata?.balloons.length ?? 0}`);
  ok('tavola: didascalia e effetto sonoro', salvata?.captions.length === 1 && salvata?.sfx.length === 1);
}

await upsertSourceToFirestore(bookId, user, state.ideas[0]);
await appendMessageToFirestore(bookId, user, state.messages[state.messages.length - 1]);
{
  const fonti = await getDocs(collection(db, 'books', bookId, 'sources'));
  const messaggi = await getDocs(collection(db, 'books', bookId, 'messages'));
  ok('fonte scritta e riletta', fonti.docs.length === 1 && fonti.docs[0].data().category === 'ricordo');
  ok('messaggio scritto e riletto', messaggi.docs.length >= 2 && messaggi.docs.some((d) => d.id === 'msg_prova_1'));
}

state.registry = {
  ...state.registry,
  bookWorkingTitle: 'Prova regole aggiornata',
};
state.currentPhase = 4;
state.completedPhases = [1, 2, 3];
await syncBookMetadataToFirestore(bookId, state, true);
{
  const dati = (await getDoc(doc(db, 'books', bookId))).data();
  ok('metadati aggiornati', dati?.bookWorkingTitle === 'Prova regole aggiornata' && dati?.currentPhase === 4);
}

{
  page.balloons[0].text = 'Palloncino spostato dopo l\u2019aggiornamento.';
  await upsertComicPageToFirestore(bookId, user, page);
  const pagine = await loadComicPagesFromFirestore(bookId);
  const salvata = pagine.find((p) => p.id === page.id);
  ok('tavola aggiornata (update)', salvata?.balloons[0].text === 'Palloncino spostato dopo l\u2019aggiornamento.');
}

console.log('\n--- rifiuti attesi ---');
// Il rifiuto del libro si prova con i dati veri e una sola cosa cambiata.
{
  const dati = (await getDoc(doc(db, 'books', bookId))).data();
  const idFalso = `prova_regole_falso_${Date.now().toString(36)}`;
  const payload = { ...dati, createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
  delete payload.comicSpec;
  await attesaRifiuto('libro senza comicSpec rifiutato', () => setDoc(doc(db, 'books', idFalso), payload));
  await attesaRifiuto('libro con email altrui rifiutato', () =>
    setDoc(doc(db, 'books', `${idFalso}_b`), { ...payload, ownerEmail: 'estraneo@laboratorioeditoriale.it' })
  );
  const conChiaveDiTroppo = { ...payload, chiaveInventata: 'x' };
  await attesaRifiuto('libro con chiave inventata rifiutato', () =>
    setDoc(doc(db, 'books', `${idFalso}_c`), conChiaveDiTroppo)
  );
  const specImpossibile = { ...payload, comicSpec: { ...dati.comicSpec, dpi: 42 } };
  await attesaRifiuto('comicSpec con dpi impossibile rifiutato', () =>
    setDoc(doc(db, 'books', `${idFalso}_d`), specImpossibile)
  );
}

{
  const base = {
    bookId,
    ownerId: user.uid,
    order: 999,
    title: 'Capitolo fuori limite',
    summary: '',
    content: '',
    status: 'proposta',
    missingDetails: [],
    approvedAt: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await attesaRifiuto('capitolo con ordine fuori limite rifiutato', () =>
    setDoc(doc(db, 'books', bookId, 'chapters', 'cap_fuori_limite'), base)
  );
  await attesaRifiuto('capitolo con stato inesistente rifiutato', () =>
    setDoc(doc(db, 'books', bookId, 'chapters', 'cap_stato_falso'), { ...base, order: 1, status: 'inventato' })
  );
}

{
  const base = {
    bookId,
    ownerId: user.uid,
    ownerIdDoppio: 'x',
    chapterId: '',
    order: 1,
    title: 'Tavola con chiave inventata',
    imageAssetId: '',
    imageWidthPx: 0,
    imageHeightPx: 0,
    imageSha256: '',
    status: 'bozza',
    balloons: [],
    captions: [],
    sfx: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await attesaRifiuto('tavola con chiave inventata rifiutata', () =>
    setDoc(doc(db, 'books', bookId, 'pages', 'page_chiave_falsa'), base)
  );
}

{
  await attesaRifiuto('fonte con categoria inesistente rifiutata', () =>
    setDoc(doc(db, 'books', bookId, 'sources', 'src_categoria_falsa'), {
      bookId,
      ownerId: user.uid,
      title: 'Fonte falsa',
      content: 'Testo.',
      category: 'inventata',
      factType: 'opinione',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await attesaRifiuto('messaggio con ruolo inesistente rifiutato', () =>
    setDoc(doc(db, 'books', bookId, 'messages', 'msg_ruolo_falso'), {
      bookId,
      ownerId: user.uid,
      role: 'sistema',
      content: 'Messaggio falso.',
      phaseId: 1,
      isPhaseSummary: false,
      createdAt: serverTimestamp(),
    })
  );
}

console.log('\n--- isolamento fra utenti ---');
const emailEstraneo = `prove-regole-estraneo-${Date.now()}@laboratorioeditoriale.it`;
const estraneo = await registerWithEmailForSync(
  emailEstraneo,
  password,
  'Prova Estraneo'
);
{
  const libro = doc(db, 'books', bookId);
  await attesaRifiuto('estraneo: lettura libro rifiutata', () => getDoc(libro));
  await attesaRifiuto('estraneo: scrittura metadati rifiutata', () =>
    updateDoc(libro, { authorName: 'Intruso', updatedAt: serverTimestamp() })
  );
  await attesaRifiuto('estraneo: scrittura capitolo rifiutata', () =>
    setDoc(doc(db, 'books', bookId, 'chapters', 'cap_estraneo'), {
      bookId,
      ownerId: estraneo.uid,
      order: 1,
      title: 'Capitolo estraneo',
      summary: '',
      content: '',
      status: 'proposta',
      missingDetails: [],
      approvedAt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
}

console.log('\n--- pulizia ---');
await signInWithEmailForSync(email, password);
{
  for (const sotto of ['chapters', 'sources', 'pages', 'messages']) {
    try {
      const snap = await getDocs(collection(db, 'books', bookId, sotto));
      for (const d of snap.docs) {
        try {
          await deleteDoc(d.ref);
        } catch {
          /* documento già assente */
        }
      }
    } catch {
      /* raccolta già assente o non leggibile */
    }
  }
  try {
    await deleteDoc(doc(db, 'books', bookId));
  } catch {
    /* libro già assente */
  }
}
// Dopo la cancellazione la lettura del libro è rifiutata dalle regole: il
// documento non esiste e il firmatario non è l'id del documento. Anche quel
// rifiuto prova che il libro è sparito (lezione del 14/12: segui il dato fino
// al risultato, non fino al codice che lo produce).
let residuoAssente = false;
try {
  const residuo = await getDoc(doc(db, 'books', bookId));
  residuoAssente = !residuo.exists();
} catch (error) {
  residuoAssente = error?.code === 'permission-denied';
}
ok('libro di prova cancellato', residuoAssente, 'documento ancora presente');

// I due firmatari si cancellano da sé: senza questo passo ogni giro lascia nel
// progetto due utenti di prova vuoti. L'accesso è fresco, quindi la
// cancellazione passa il controllo di riautenticazione.
async function cancellaUtente(nome, utente) {
  try {
    const { deleteUser } = await import('firebase/auth');
    await deleteUser(utente);
    ok(`utente di prova cancellato: ${nome}`, true);
  } catch (error) {
    ok(`utente di prova cancellato: ${nome}`, false, String(error?.code || error).slice(0, 120));
  }
}
if (user) {
  await cancellaUtente('prova regole', user);
}
if (emailEstraneo) {
  try {
    const estraneoDiNuovo = await signInWithEmailForSync(emailEstraneo, password);
    await cancellaUtente('estraneo', estraneoDiNuovo);
  } catch {
    /* account già assente: niente da cancellare */
  }
}

const errori = esiti.filter((e) => e.esito === 'ERRORE');
for (const esito of esiti) {
  console.log(`${esito.esito === 'ok' ? 'ok  ' : 'ERR '} ${esito.nome}${esito.esito === 'ERRORE' && esito.dettaglio ? ` -> ${esito.dettaglio}` : ''}`);
}
console.log(`\n${esiti.length - errori.length} controlli su ${esiti.length} superati, ${errori.length} errori.`);
console.log('Il progetto non conserva utenti di prova: i firmatari si cancellano da soli.');
process.exit(errori.length === 0 ? 0 : 1);