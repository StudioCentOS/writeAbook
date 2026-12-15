# Backlog ablativo - writeAbook

Priorità: P0 blocca consegna o sicurezza immediata. P1 rimozione o consolidamento sicuro con prova. P2 miglioramento con rischio contenuto. P3 richiede decisione, test nuovi o lavoro grosso.

Ogni voce nasce da una misura del 2026-12-15. Lo stato è OBSERVED quando il codice lo prova, INFERRED quando serve un consumatore esterno che il repo non mostra, UNKNOWN quando manca una prova eseguibile da qui.

## AB-01 Baseline e inventario

- Stato: completata.
- Evidenza: `docs/audit/LOOP_STATE.md`, tabella baseline su `fc2de3e`.
- Accettazione: comandi documentati eseguiti e registrati con esito vero, fallimenti preesistenti separati dalle regressioni. Nessun fallimento preesistente trovato.

## AB-02 Rimozione codice morto provato

- Priorità: P1. Stato: in corso.
- Decisione: REMOVE per il componente e per le funzioni senza chiamanti. SIMPLIFY non si applica perché qui il codice non serve a nessun percorso.
- Evidenza OBSERVED:
  - `components/VoiceTextarea.tsx` ha 288 righe e zero import in tutto il repository tracciato. L'unica occorrenza del nome è dentro il file stesso. La dettatura vocale attiva passa da `MobileVoiceComposer` e da `lib/voiceAudio.ts`.
  - `react-markdown` è in `package.json` e nel lockfile, con zero import nel sorgente. Il rendering del manoscritto non usa librerie Markdown: esporta testo e documenti dai moduli in `lib/`.
  - In `lib/firebase.ts` le funzioni `getNotebookAccessToken`, `clearNotebookAccessToken` e `requestNotebookOAuthToken` sono alias dei nomi Google Workspace già in uso (`getGoogleWorkspaceAccessToken`, `clearGoogleWorkspaceAccessToken`, `requestGoogleWorkspaceOAuthToken`). Nessun chiamante, nemmeno interno.
  - In `lib/firebase.ts` `listBooksForUser` e `deleteBookInFirestore` non hanno chiamanti. La libreria multi libro uscita dal prodotto nel commit `561d7ae` si porta dietro `listBooksForUser`. La cancellazione del libro nel percorso attivo passa da `resetBookInFirestore`. `CloudBookEntry` serve solo a `listBooksForUser` e cade con lei.
  - In `lib/coverCanvas.ts` `generateBookCoverPngDataUrl` e `generateBookCoverPngBase64` non hanno chiamanti esterni. Il percorso attivo usa `renderHighResBookCoverPngDataUrl` e `renderHighResBookCoverPngBase64`. La seconda chiama la prima, quindi cadono insieme.
  - In `lib/comicAssetStorage.ts` `readComicImageDimensions` non ha chiamanti.
- Consumatori cercati: import statici, import dinamici, stringhe con il nome, registri componenti, test, script, documenti di squadra. Zero risultati fuori dai file stessi.
- Accettazione: `tsc`, `lint`, test e build verdi nel worktree dopo la rimozione. Diff letto per intero. Se un controllo va rosso per la rimozione, la slice si ferma e il colpevole entra qui come prova contraria.

## AB-03 Immagine Docker dallo standalone

- Priorità: P1. Stato: da fare dopo AB-02.
- Decisione: CONSOLIDATE. `next.config.ts` dichiara `output: 'standalone'` e la build produce `.next/standalone` da 66 MB già presenti. `infra/Dockerfile` ignora lo standalone e copia `node_modules` intero (776 MB nell'immagine `writebook:561d7ae`) più `.next` intero (318 MB), per un totale di 1,6 GB misurati con `docker history`.
- Evidenza OBSERVED: `docker images` mostra `writebook:561d7ae` a 1,6 GB. Lo stesso Dockerfile copia sorgenti `app`, `lib`, `components`, `hooks` e `metadata.json` nel runtime. `metadata.json` non è importato da nessun file del repository.
- Accettazione: nuova immagine costruita in locale, contenitore avviato con un `.env` finto senza segreti veri, home in 200 dal vivo, `GET /api/analyze-files` che risponde con i limiti, `GET /api/mcp` che risponde con il catalogo, asset statici e font serviti. Dimensione finale registrata nel log. Il deploy su soliso resta una decisione separata e non si esegue in questa iterazione.
- Rischio: lo standalone non include `public/` né `.next/static`. Vanno copiati esplicitamente. Il comando di avvio cambia da `next start` a `server.js` dello standalone, con `HOSTNAME` e `PORT` già presenti nel Dockerfile.

## AB-04 File sorgente esposti in `public/assets/aistudio`

- Priorità: P2. Stato: in attesa di decisione.
- Decisione provvisoria: DEFER.
- Evidenza OBSERVED: due documenti di istruzioni stanno in `public/`, quindi sono raggiungibili per URL come file statici. Nessun file del repository li cita. Il loro contenuto descrive il comportamento dell'agente editoriale. Il nome file contiene un codice (`1f83d53a`), segno possibile di un consumatore esterno tipo AI Studio che il repository non può provare né escludere.
- Accettazione quando si chiude: Ciro conferma che nessun sistema esterno legge quegli URL. Solo allora i file escono da `public/` e finiscono in `docs/`, oppure si cancellano se la copia in `.agents/skills` li sostituisce. Senza conferma restano dov'è sono.

## AB-05 Segreto per le regole Firestore

- Priorità: P1 operativa, non di codice. Stato: aperta, ferma su decisione di Ciro.
- Evidenza OBSERVED: il job `deploy-firestore-rules` in `.github/workflows/ci.yml` stampa «skipping automatic Firestore rules deployment» ed esce 0 se `FIREBASE_SERVICE_ACCOUNT` è vuoto. L'handoff del 14/12 sera dice che le regole vive sono state pubblicate a mano, release `ff90c17d` byte identica al file del repo, verificata con 28 controlli su 28.
- Accettazione: il segreto esiste nelle impostazioni del repository, un push su `main` pubblica davvero le regole, e `bun scripts/prova-regole-sdk.mjs` ridà 28 su 28 dopo la pubblicazione. Nessun valore segreto entra mai in chat, commit o log.

## AB-06 Prova di accesso Google in produzione

- Priorità: P1 operativa. Stato: aperta, serve un account vero di Ciro.
- Evidenza: `docs/HANDOFF-2026-12-14.md` prova che il dominio era la causa e il commit `fc2de3e` registra il dominio autorizzato con home in 200. La prova con un accesso Google vero sul dominio di produzione non risulta eseguita.
- Accettazione: accesso reale su `https://writebook.studiocentos.com` con «Crea account o continua con Google», libro personale aperto, sincronizzazione Firestore senza errori in console. Un agente non la può chiudere senza credenziali dell'utente, che non si passano mai in chat.

## AB-07 Modelli Gemini sparsi in undici punti

- Priorità: P2. Stato: DEFER con motivo.
- Decisione: CONSOLIDATE in futuro, non ora.
- Evidenza OBSERVED: le stringhe modello (`gemini-4-hydrogen`, `gemini-3.5-transcribe`, `gemini-3.8-flash-tts`, `gemini-3.8-flash-lite-tts`) compaiono in 11 rotte API. `lib/gemini.ts` centralizza il client ma non la scelta del modello. Nessuna variabile d'ambiente la sovrascrive.
- Rischio: non è provabile da questo PC quali ID accetta l'ambiente di produzione di Ciro. Centralizzare senza quella prova rischia di rompere trascrizione e sintesi vocale.
- Accettazione: una mappa unica dei modelli in `lib/gemini.ts` con riserve invariate per rotta, stessa sequenza di tentativi in `transcribe`, e prova dal vivo di una trascrizione e di una sintesi con chiave vera. Prima serve la conferma scritta degli ID validi.

## AB-08 Intestazioni di sicurezza assenti

- Priorità: P2. Stato: DEFER con motivo.
- Evidenza OBSERVED: `next.config.ts` non definisce `headers()`. Non esiste un middleware. `infra/nginx-writebook.conf` aggiunge solo `X-Content-Type-Options: nosniff`. Mancano `Content-Security-Policy`, `X-Frame-Options` o `frame-ancestors`, `Strict-Transport-Security` e `Referrer-Policy` nel controllo del repository.
- Rischio: una CSP scritta senza prova rompe popup Google, download blob e anteprime. Va trattata come slice separata con prova browser vera su desktop e mobile, regola delle consegne.
- Accettazione: intestazioni servite dalla risposta viva, login Google ancora funzionante, export e stampa ancora funzionanti, zero errori in console nei percorsi provati.

## AB-09 File enormi senza test sui componenti

- Priorità: P2. Stato: DEFER con motivo.
- Evidenza OBSERVED: `components/EditorialWorkspace.tsx` ha 3.070 righe, `lib/editorial.ts` 2.321, `components/BookPreviewView.tsx` 2.140, `components/SaveAndSyncView.tsx` 1.597, `lib/firebase.ts` 1.307 e `app/api/book-agent/route.ts` 1.104. La home compilata pesa 466 kB di First Load JS. I 18 file di test coprono moduli `lib/`. Nessun componente React ha un test dedicato, e moduli come `lib/firebase.ts`, `lib/coverCanvas.ts`, `lib/coverStorage.ts`, `lib/freeEditorialTools.ts`, `lib/printBook.ts` e `lib/server/requestAuth.ts` non hanno un test diretto col loro nome.
- Decisione: prima si aggiungono test di comportamento sui percorsi che si toccano, poi si spezza. Spezzare ora sarebbe una riscrittura senza rete.
- Accettazione per la prima sottofetta: due o più test nuovi verdi che descrivono il comportamento attuale di `EditorialWorkspace` su login, cambio scheda e salvataggio, senza cambiare il comportamento.

## AB-10 Blueprint e regole come doppia fonte dello schema

- Priorità: P3. Stato: aperto.
- Evidenza OBSERVED: `firebase-blueprint.json` descrive lo schema Firestore in JSON. Nessun codice lo importa. `firestore.rules` applica lo schema vero, e `.teamswarm/progetto.md` impone che i due restino allineati a mano. `security_spec.md` descrive le stesse invarianti in prosa.
- Accettazione: un test che confronta gli enum principali del blueprint con quelli delle regole, oppure la rimozione del blueprint con decisione registrata. La prima strada è più sicura perché il file è citato dai rapporti di squadra.

## AB-11 README comandi contro CI

- Priorità: P3. Stato: aperto.
- Evidenza OBSERVED: `README.md` indica `npx tsc --noEmit` e `npm run dev` come via locale. La CI usa Bun 1.4.5, `bun install --frozen-lockfile`, `bunx tsc --noEmit`, `bun run lint`, `bun run test`, `bun run build`. Su questo PC `bunx` non esiste come binario separato e Node è 26 mentre la CI fissa Node 22.
- Accettazione: README allineato alla CI, con `bunx tsc` sostituito dal binario del lockfile dove `bunx` manca, e nota esplicita sulla versione Node attesa.

## AB-12 Vecchi export di tipo senza chiamanti

- Priorità: P3. Stato: aperto.
- Evidenza OBSERVED: una scansione per nome trova 78 export senza riferimenti in altri file sorgente. La gran parte sono tipi usati come forma di ritorno dentro lo stesso modulo, oppure superficie pubblica pensata per consumatori futuri. Assenza di prova non è prova di morte.
- Decisione: non si rimuove nulla da questa lista senza una prova per simbolo. I simboli con zero occorrenze anche nel proprio file sono già in AB-02.

## AB-13 Tre builder fumetto con tre contratti incompatibili

- Priorità: P1. Stato: aperta, aggiunge la mappa in `docs/audit/SUDDIVISIONE-LIBRI-FUMETTI.md`.
- Decisione: CONSOLIDATE verso il builder dentro writeAbook. REMOVE per le altre copie dopo conferma di Ciro.
- Evidenza OBSERVED: il builder in writeAbook ha 782 righe, 8 test Rust e accetta il manifest `kdp-manifest.v1` oppure i dialoghi storici. Il builder standalone `kdp-comic-builder` ha 392 righe, zero test e accetta una sceneggiatura con battute per personaggio. Il server `onde-granata-mcp` ha 498 righe, zero test e accetta immagini in base64 con una didascalia. I tre formati non si convertono tra loro senza riscrittura.
- Accettazione: Ciro sceglie quale builder resta. Se resta il builder di writeAbook, gli altri due escono dal disco di lavoro o finiscono in archivio con una nota. Un volume di prova generato oggi da writeAbook deve impaginarsi con il builder scelto senza passaggi manuali.

## AB-14 Server MCP esterno senza protezione obbligatoria

- Priorità: P1 sicurezza. Stato: aperta.
- Evidenza OBSERVED: in `onde-granata-mcp/src/main.rs` il token viene da `MCP_AUTH_TOKEN` e il controllo si attiva solo se il valore esiste, alle righe 327 e 481. Senza variabile il servizio risponde senza autenticazione. La riga 485 applica CORS con origine, metodi e intestazioni su `Any`. Il servizio ascolta su `0.0.0.0`. Il progetto usa carattere Helvetica integrato senza incorporamento esterno e dipende da `image` 0.24 contro `image` 0.25 di writeAbook.
- Accettazione: se il server resta in vita, il token diventa obbligatorio all'avvio con errore esplicito, CORS si restringe ai chiamanti dichiarati, i test coprono i quattro strumenti e il PDF usa un font incorporato. Se il server esce, la voce si chiude con la rimozione registrata in AB-13.

## AB-15 Ponte flow-runner dichiarato ma assente dai file

- Priorità: P2. Stato: aperta.
- Evidenza OBSERVED: il documento del server esterno dice di aggiungere `.mcp.json.snippet` al `.mcp.json` di flow-runner e di usare `call_mcp_tool`. Il meccanismo esiste in `src/core.rs` alla riga 207. Il file `.mcp.json` di flow-runner registra TrendRadar, Google Maps e Advanced GSC. Il blocco del server tavole non è presente. Una ricerca su `src/`, `.mcp.json` e `config/` non trova libro, fumetto, KDP o Onde Granata.
- Accettazione: o il blocco entra nel `.mcp.json` di flow-runner con prova di una chiamata vera in modalità dry-run, oppure i documenti smettono di dichiarare il collegamento. Nel secondo caso la voce entra in AB-13.

## AB-16 Archivio della PR vecchia fuori dal repository

- Priorità: P3. Stato: aperta, fuori dal perimetro di scrittura di questo ramo.
- Evidenza OBSERVED: `/home/autcir/Projects/flow-runner/writeabook-pr-files(1)` e la patch `writeabook-pr-anime-kdp-rust(2).patch` contengono la pull request 3 già fusa nel commit `ee9faa5`. Le quattro skill sono identiche alla copia attuale. Il builder è cresciuto da 173 a 782 righe dopo la fusione. Gli zip del 2026-12-13 conservano le stesse copie.
- Accettazione: Ciro decide se tenere l'archivio com'è o spostarlo in una cartella di archivio datata. Nessun file di writeAbook cambia.
