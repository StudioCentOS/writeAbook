# Backlog ablativo - writebook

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

- Priorità: P1. Stato: completata nel ramo, in attesa di CI e merge. Deploy su soliso non eseguito, decisione separata.
- Decisione: CONSOLIDATE. `next.config.ts` dichiara `output: 'standalone'` e la build produce `.next/standalone` da 66 MB già presenti. `infra/Dockerfile` ignorava lo standalone e copiava `node_modules` intero (776 MB nell'immagine `writebook:561d7ae`) più `.next` intero (318 MB), per un totale di 1,6 GB misurati con `docker history`.
- Fatto: il runtime copia ora `.next/standalone`, `.next/static` e `public/`, e avvia `bun server.js`. Sorgenti, `metadata.json` e configurazioni spariscono dall'immagine finale.
- Prova OBSERVED del 2026-12-15: `docker build -t writebook:audit-ab03` verde. Immagine finale 373 MB contro 1,6 GB. Contenitore avviato in locale su `127.0.0.1:4071` con chiave Gemini finta. Risposte 200 su home, `/api/analyze-files` con limiti corretti, `/api/mcp`, manifest PWA, icona e font WOFF2. Log pulito, avvio Next pronto in 99 ms.

## AB-04 File sorgente esposti in `public/assets/aistudio`

- Priorità: P2. Stato: in attesa di decisione.
- Decisione provvisoria: DEFER.
- Evidenza OBSERVED: due documenti di istruzioni stanno in `public/`, quindi sono raggiungibili per URL come file statici. Nessun file del repository li cita. Il loro contenuto descrive il comportamento dell'agente editoriale. Il nome file contiene un codice (`1f83d53a`), segno possibile di un consumatore esterno tipo AI Studio che il repository non può provare né escludere.
- Accettazione quando si chiude: Ciro conferma che nessun sistema esterno legge quegli URL. Solo allora i file escono da `public/` e finiscono in `docs/`, oppure si cancellano se la copia in `.agents/skills` li sostituisce. Senza conferma restano dov'è sono.

## AB-05 Segreto per le regole Firestore

- Priorità: P1 operativa. Stato: completata e provata il 2026-12-15.
- Fatto: creato l'account di servizio dedicato `writebook-ci@studiocentos-holding.iam.gserviceaccount.com` con il solo ruolo `roles/firebaserules.admin` sul progetto `studiocentos-holding`. La chiave JSON è stata impostata come segreto GitHub `FIREBASE_SERVICE_ACCOUNT` nel repository `StudioCentOS/writebook` e distrutta in locale subito dopo. Id chiave `b41c55ef3f0a5431847cd7afbb4fd7a9b6fe41b8`, utile per revocarla in futuro.
- Prove OBSERVED:
  - Prima del segreto, `gh secret list` era vuoto. Dopo l'impostazione elenca `FIREBASE_SERVICE_ACCOUNT` con data 2026-12-15. Il valore non è mai stato stampato.
  - Le regole vive sulla holding sono byte identiche al file del repository: hash SHA-256 `6780fdea4438c043`, 18.359 byte, release `cloud.firestore` con ruleset `ff90c17d` del 2026-12-14.
  - Con la credenziale CI, in configurazione gcloud temporanea poi rimossa, il server ha creato il ruleset `ff877448` dal contenuto del repo con hash identico. La credenziale è stata revocata dal PC e la chiave locale distrutta.
  - Il job CI sul push di `main` ha pubblicato davvero: run `49561265143`, tentativo 2, log con `Deploy complete!` dopo il controllo compilazione di `firestore.rules`. Due intoppi nella corsa, entrambi corretti: il comando puntava al pacchetto SDK `firebase` invece della CLI `firebase-tools`, e l'account CI non poteva leggere i servizi, corretto con il ruolo di sola lettura sui servizi elencato in D-010.
  - Prova SDK sul percorso vero, 2026-12-15: `PROVA_PASSWORD=<casuale> bun scripts/prova-regole-sdk.mjs` dà 28 controlli su 28 superati, con libro e utenti di prova cancellati dallo script stesso a fine giro.
- Progetto gemello OBSERVED: `studiocentos-writebook` ha un suo database gratuito con regole più vecchie, 19.508 byte, hash diverso. L'app usa `studiocentos-holding` da configurazione. Pulizia del gemello a decisione di Ciro.
- Costo OBSERVED: il database della holding è `freeTier: true`, edizione STANDARD, località `europe-west8`, fatturazione disattivata sul progetto. È il piano gratuito Spark. Le regole non cambiano il costo.

## AB-06 Prova di accesso Google in produzione

- Priorità: P1 operativa. Stato: flusso sbloccato e provato il 2026-12-15 fino alla pagina account Google. Il completamento con l'account vero di Ciro, con apertura del libro personale, resta la sua prova di un clic.
- Prova OBSERVED: il deploy su soliso del 14/12 era fermo al vecchio progetto `gen-lang-client-0085047180`, dove il dominio non risulta autorizzato. Ridistribuita la versione con la holding, il clic vero sul pulsante in Chrome senza finestre apre `accounts.google.com` con client della holding e nessun errore di dominio in console. La lista `authorizedDomains` della holding contiene `writebook.studiocentos.com`.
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

- Priorità: P3. Stato: completata nel ramo.
- Fatto: `package.json` guadagna lo script `typecheck` con `tsc --noEmit`. Il README usa `bun run dev`, `bun run typecheck`, `bun run lint`, `bun run test` e `bun run build`, con nota esplicita che la CI fissa Node 22 e usa `bunx tsc --noEmit`.

## AB-12 Vecchi export di tipo senza chiamanti

- Priorità: P3. Stato: aperto.
- Evidenza OBSERVED: una scansione per nome trova 78 export senza riferimenti in altri file sorgente. La gran parte sono tipi usati come forma di ritorno dentro lo stesso modulo, oppure superficie pubblica pensata per consumatori futuri. Assenza di prova non è prova di morte.
- Decisione: non si rimuove nulla da questa lista senza una prova per simbolo. I simboli con zero occorrenze anche nel proprio file sono già in AB-02.

## AB-13 Tre builder fumetto con tre contratti incompatibili

- Priorità: P1. Stato: direzione approvata da Ciro il 2026-12-15. Ritiro dei builder esterni bloccato finché le capacità esclusive non migrano o vengono dichiarate abbandonate.
- Decisione: CONSOLIDATE verso il builder dentro writebook. REMOVE per le copie esterne dopo la migrazione qui sotto.
- Evidenza OBSERVED degli agenti del 2026-12-15:
  - Il builder standalone ha tre capacità che writebook non ha: copertina immagine vera da `cover_clean`, pagine bonus da colorare ricavate dalle tavole con algoritmo Sobel fino a 24 pagine, pagina finale di richiamo al club.
  - Il coloring del builder writebook usa una soglia sui grigi. Il Sobel delle copie esterne produce contorni veri. Su tavole già in bianco e nero pulito la differenza si riduce.
  - Il server MCP aggiunge servizio remoto, `sync_continuity` con canon di serie nel sorgente e `generate_kdp_metadata` con parole chiave fisse. Nessun consumatore reale trovato in writebook o in flow-runner.
  - La copia storica della PR non ha capacità esclusive. È stata archiviata in AB-16.
- Accettazione: in writebook entrano copertina immagine dal campo `cover` del manifest oggi ignorato, riempimento con bonus da colorare Sobel al posto delle pagine bianche, e una pagina finale di richiamo configurabile invece di quella fissa di serie. Solo dopo ci si può chiedere se `caption_end`, impilamento battute senza coordinate e flag di padding libero servano ancora. A quel punto standalone e server escono o finiscono in archivio.
- Nota: il server MCP scrive anche `continuity.json` e ha un deploy Cloud Run dichiarato nei documenti. Vedi AB-14.

## AB-14 Server MCP esterno senza protezione obbligatoria

- Priorità: P1 sicurezza. Stato: decisione presa con AB-13, ritiro dopo migrazione. Se Ciro cambia idea e lo tiene in vita, valgono le correzioni qui elencate.
- Evidenza OBSERVED: token facoltativo in `onde-granata-mcp/src/main.rs` righe 327 e 481, CORS `Any` a riga 485, bind `0.0.0.0`, font Helvetica non incorporato, zero test, nessun limite a corpo e immagini, Dockerfile senza utente non root.
- Consumatori OBSERVED: nessuno in writebook, nessuno in flow-runner. UNKNOWN resta un consumo manuale esterno mai tracciato nei due repository.
- Deploy Cloud Run INFERRED assente nei progetti probabili: il 2026-12-15 `gcloud run services list` in `autcir-youtube` e in `studiocentos-holding` risponde che l'API Cloud Run non è mai stata abilitata. Resta UNKNOWN un altro progetto o account.
- Accettazione in caso di ritiro: il servizio, se esiste in un progetto diverso, va cancellato da Ciro e il token revocato. Archiviare il codice da solo non spegne niente.
- Accettazione in caso di vita: avvio rifiutato senza token lungo, CORS ristretto, limiti a corpo e immagini, font incorporato con prova `pdffonts`, test sui quattro strumenti, utente non root nel Dockerfile.

## AB-15 Ponte flow-runner dichiarato ma assente dai file

- Priorità: P2. Stato: chiusa con decisione di non attivare il ponte.
- Evidenza OBSERVED: `call_mcp_tool` in `flow-runner/src/core.rs` alla riga 207 è un client generico già usato da trends, leads e seo verso altri server. URL e token arrivano da `AppConfig` in `src/config.rs`, non dal `.mcp.json`, che serve al client Claude Code. Per il server delle tavole mancano campi di configurazione, un passo dedicato e lo snippet applicato. Nessun passo esistente può chiamarlo oggi.
- Decisione: il ponte non si attiva. Attivarlo vorrebbe dire aggiungere configurazione e un passo nuovo a un progetto che non ne ha bisogno finché il builder unico sta dentro writebook.
- Accettazione: chiusa quando AB-13 ritirerà il server esterno. Le dichiarazioni del ponte stanno tutte nella cartella del server e cadono con lei. Nel repository writebook restano solo i riferimenti generici a flow-runner, già corretti dalle skill verso `tools/kdp-builder`.

## AB-16 Archivio della PR vecchia fuori dal repository

- Priorità: P3. Stato: completata il 2026-12-15.
- Fatto: la cartella estratta e la patch della PR 3 sono state spostate in `~/Projects/flow-runner/archivio-2026-12-15/`. Gli zip originali del 2026-12-13 restano nella cartella padre. `kdp-comic-builder` e `onde-granata-mcp` restano dov'è sono finché AB-13 non chiude la migrazione.

## AB-17 Difetti del builder writebook corretti con prova

- Priorità: P1. Stato: completata nel ramo, con test.
- Difetti corretti dopo la revisione degli agenti:
  - Didascalie multiple sullo stesso lato si impilano invece di coprirsi a vicenda. Didascalie troppo alte per la pagina fermano la generazione con errore esplicito.
  - Palloncino con testo troppo lungo fallisce con errore nominativo. Niente più righe tagliate in silenzio nel PDF.
  - Con `--manifest` il font TTF diventa obbligatorio. Senza, il comando esce con errore prima di scrivere il PDF. Il percorso storico senza manifest mantiene l'avviso e resta com'era.
  - Larghezza, altezza e DPI fuori intervallo vengono rifiutati prima di impaginare, invece di rischiare panico nei clamp.
  - La didascalia del percorso storico va a capo come i palloncini, invece di uscire dal bordo pagina.
- Prova OBSERVED: `cargo fmt`, `cargo clippy --all-targets -- -D warnings` e `cargo test` verdi con 15 test: 13 unitari, di cui quattro nuovi sugli helper puri, e 2 di integrazione sul binario vero che provano manifest senza font fermo senza PDF e percorso storico libero. Fixture vera fuori dal repository: manifest con font produce PDF con `pdffonts` che dichiara `emb yes`.

## AB-18 Difetti minori residui del builder writebook

- Priorità: P2. Stato: aperta.
- Evidenza OBSERVED dalla revisione:
  - I campi `tail` dei palloncini e `rotation` degli effetti sonori esistono nel modello dati TypeScript ma il builder Rust non li disegna. In stampa i palloncini sono rettangoli e gli effetti sono sempre orizzontali.
  - I pixel bersaglio 1838x2775 sono costanti e ignorano misura e DPI dichiarati nel manifest. Oggi il produttore TypeScript fissa sempre 155.575 x 234.95 mm a 300 DPI, quindi il difetto è latente.
  - I test di integrazione coprono font obbligatorio e percorso storico. Il conteggio pagine con frontespizio, retro bianco e riempimento non ha ancora un test che generi un PDF minimo e verifichi numero e ordine delle pagine.
  - Lo short flag `-d` di `--dialogues` esisteva nella PR storica ed è assente oggi.
- Accettazione: disegnare coda e rotazione oppure dichiarare la differenza nel README del builder, calcolare i pixel da specifica e DPI, aggiungere un test di integrazione sul conteggio pagine.

## AB-19 Console Aiuto automatico nella UI

- Priorità: P1 prodotto. Stato: completata e provata dal vivo il 2026-12-15, PR 11.
- Fatto: nuova scheda `Aiuto automatico` in alto su desktop e in basso su mobile. Controlli automatici sul libro da `getBookReadinessSummary`, schede strumento verso i pannelli esistenti, stato Drive e NotebookLM reale, sezione assistenti esterni con indirizzo `/api/mcp` copiabile e nomi dei 7 strumenti veri.
- Prova OBSERVED: accesso dal vivo con utente di prova usa-e-getta in Chrome senza finestre. Scheda aperta con checklist, strumenti e sezione assistenti presenti. Pulsante proposte con drawer aperto. Deep link a Racconta funzionante. Utente e libro di prova rimossi dopo la prova.
- Nota privacy nello stesso giro: il nome proprio usato come esempio è stato rimosso da chiavi di memoria, segnaposto ed esempi nei test, con migrazione automatica delle vecchie chiavi nei browser esistenti. Zero occorrenze nell'albero tracciato dopo il cambio.

## AB-20 Passaggio accessibilità AAA sui colori, focus, bersagli e struttura

- Priorità: P1. Stato: completata il 2026-12-15 con prova di build e bundle dal vivo.
- Misure adottate, con rapporti calcolati sulla formula WCAG:
  - Testi secondari da `#6C6A64` (5,13:1) e segnaposto da `#8E8B82` (3,23:1) a `#4E4B45`, sopra 8:1 su fondo pagina e bianco.
  - Accento da `#CC785C` (3,11:1) a `#7E3A1B` (7,95:1), con variante chiara `#E8A37C` solo per i testi sui pannelli scuri, hover primario `#8A431F` e attivo `#6E3418`, tutti sopra 7:1 col testo bianco o scuro previsto.
  - Bordi essenziali da `#E6DFD8`, `#D6CEBE`, `#E5DEC9`, `#E2DACB` e `#EBE6DF` a `#767066`, sopra 4,5:1 su bianco e su fondo pagina. Restano chiari solo il binario decorativo della barra di progresso in onboarding e lo sfondo del pulsante disabilitato, esente dai requisiti di contrasto.
  - Verdi e rossi di stato scuriti a `#365314`, `#1F5130`, `#8F2D2D`, tutti sopra 7:1 sui fondi dove compaiono.
  - Focus visibile globale a 3 px con colore sopra 7:1, cursore pointer sui controlli attivi dalla base CSS, blocco globale del movimento con `prefers-reduced-motion`.
  - Bersagli: altezze minime 40, 42, 38, 36 e 34 px portate a 44 px in tutto il sorgente, quadrati 36 e 40 px portati a 44, navigazione principale con altezza minima 44 px.
  - Skip link «Salta al contenuto» come primo elemento focussabile e `main` con `id="contenuto"` e `tabIndex={-1}`. Landmark `header`, `nav` con nomi distinti e un solo `main` erano già presenti.
- Residui dichiarati, voce AB-21: trascinamento palloncini in redattore fumetto da verificare con sola tastiera, riflusso a 320 px e spaziatura testo non provati col browser in questo giro, inventario completo dei bersagli residui sotto 44 px dentro i pannelli densi. Nessuna conformità AAA dichiarata senza audit completo con tecnologie assistive.
