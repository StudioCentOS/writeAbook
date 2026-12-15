# Registro delle iterazioni - writebook

## Iterazione 1, 2026-12-15

Richiesta: programma ablativo completo con la skill `ablative-codebase-engineering`.

Fatti raccolti in sola lettura prima di ogni modifica:

- Repository in `~/Work/writebook`, ramo `main` allineato a `origin/main`, HEAD `fc2de3e`, albero pulito, nessuna pull request aperta, nessun altro ramo remoto.
- Istruzioni del repository: nessuna `AGENTS.md` o `CLAUDE.md` locale. Le regole per gli agenti stanno in `.teamswarm/progetto.md` e nelle regole globali caricate dalla sessione. La documentazione di prodotto è `README.md`, gli handoff in `docs/HANDOFF-2026-12-14*.md` e i documenti di architettura in `docs/architecture/`.
- Inventario tracciato: 162 file, 33.504 righe di codice, test e script. Esclusi dall'inventario perché ignorati e generati: `.next/`, `node_modules/`, `.aistudio/`, `tools/kdp-builder/target/`, `tsconfig.tsbuildinfo`.
- Baseline eseguita con i comandi documentati: `tsc` verde, `lint` verde con due avvisi su `<img>`, test verdi su 18 file, build verde, `cargo fmt`, `cargo clippy -D warnings` e `cargo test` verdi, `gitleaks` senza ritrovamenti.
- La CI remota su `fc2de3e` risulta verde su `verify`, `rust-builder` e `deploy-firestore-rules`. Il job di deploy esce verde anche quando salta per segreto mancante.

Tracce verificate nel codice:

- Confine di autenticazione server in `lib/server/requestAuth.ts` e `lib/server/firebaseIdentity.ts`. Le rotte che leggono un libro caricano lo stato canonico da Firestore, il client non può imporre uno stato contraffatto.
- Regole Firestore con difesa in profondità e tetto delle 1000 espressioni gestito da `hasAll` più `hasOnly`, come racconta l'handoff serale del 14/12.
- Percorso fumetto completo nel repo: modello, manifest, export ZIP e builder Rust, con test verdi su tutti i moduli della catena tranne il rendering canvas della copertina, che non ha test diretto.

Scelte di questa iterazione:

- Creato il ramo `lavoro/audit-2026-12-15` con worktree in `~/.cache/wt/audit-2026-12-15`. Il repository non ha lo script `lavoro.sh` dei lavori er0s, quindi il worktree è stato creato con `git worktree add` e il worktree principale non è stato toccato dopo la baseline.
- Stato persistente creato in `docs/audit/`. Nessuna seconda fonte di verità: roadmap e handoff esistenti restano dove sono e vengono citati.
- Slice AB-02 approvata in autonomia perché rimuove solo codice con zero chiamanti provate in ogni percorso statico del repository. Nessuna funzione pubblica consumata da fuori, nessun dato persistito, nessuna migrazione.
- Slice AB-03 sull'immagine Docker viene dopo, con prova di avvio vera, perché cambia il comando di avvio del contenitore.

Esito atteso a fine iterazione: diff limitato a `docs/audit/`, alla rimozione del codice morto di AB-02 e al Dockerfile di AB-03. Ogni passo chiude con cancello verde o torna indietro. Il merge su `main` chiede CI verde sulla pull request.

## Addendum del 2026-12-15, pomeriggio - suddivisione libri e fumetti

Su richiesta esplicita sono stati letti in sola lettura i quattro percorsi in `~/Projects/flow-runner/`. Sono estratti dagli zip del 2026-12-13, senza repository git.

Misure:

- `flow-runner`: 95 righe di CLI, passi trends, video in tre parti, leads e seo. Zero occorrenze di libro, fumetto, KDP o Onde Granata in `src/`, `.mcp.json` e `config/`. Il `.mcp.json` registra TrendRadar, Google Maps e Advanced GSC.
- `kdp-comic-builder`: 392 righe, modalità comic e coloring, ingresso con sceneggiatura propria, zero test, dipendenza `image` 0.24.
- `onde-granata-mcp`: 498 righe, quattro strumenti MCP, zero test, token assente che spegne il controllo alle righe 327 e 481, CORS `Any` alla riga 485, due `.unwrap()` alle righe 386 e 402.
- `writebook-pr-files-1`: contiene la PR 3 già fusa nel commit `ee9faa5`. Skill identiche, una riga di differenza in `editorialSkills.ts`, builder cresciuto da 173 a 782 righe nel repository attuale.

Esito: mappa scritta in `docs/audit/SUDDIVISIONE-LIBRI-FUMETTI.md`. Nel backlog entrano AB-13 sul builder unico, AB-14 sul server senza protezione obbligatoria, AB-15 sul ponte assente in flow-runner e AB-16 sull'archivio della PR vecchia. Nessun file dei quattro progetti esterni è stato modificato.

AB-02 è stata chiusa nello stesso pomeriggio con commit `39a99cb` e push del ramo, dopo cancello completo verde nel worktree: tipi, lint con i due avvisi preesistenti, 133 test eseguiti verdi e build verde.

## Iterazione 1, continuazione con agenti

Ciro ha approvato tutto e ha chiesto più agenti. Tre revisioni in sola lettura sono partite in parallelo: parità dei quattro builder Rust, sicurezza di onde-granata-mcp, ponte flow-runner. Esiti registrati in AB-13, AB-14, AB-15 e D-009.

Il coordinatore ha chiuso in parallelo:

- AB-03: immagine Docker dallo standalone, 373 MB misurati contro 1,6 GB, sei risposte 200 dal vivo su contenitore locale.
- AB-17: cinque difetti del builder Rust corretti, da 8 a 11 test verdi, prova su fixture con font incorporato dichiarato `emb yes` da pdffonts.
- AB-11: script `typecheck` e README allineato alla CI.
- AB-16: cartella e patch della PR 3 spostate in `archivio-2026-12-15` fuori dal repository.

Nessun agente ha scritto fuori dal worktree assegnato. I progetti esterni restano dov'è sono, tranne lo spostamento di archivio AB-16.

## Addendum del 2026-12-15, sera - AB-05 chiusura operativa

Su richiesta di Ciro, controllo completo in sola lettura più impostazione del segreto mancante:

- Account gcloud attivo `autcir@gmail.com`, ruolo Owner su `studiocentos-holding`. Lista segreti GitHub vuota prima del lavoro.
- Database Firestore della holding: piano gratuito `freeTier: true`, fatturazione disattivata, località `europe-west8`.
- Regole vive sulla holding byte identiche al repo, hash `6780fdea4438c043` su 18.359 byte.
- Creato l'account `writebook-ci` con solo `roles/firebaserules.admin`. Chiave impostata come segreto GitHub e distrutta in locale. Credenziale provata con ruleset creato via API con hash identico, poi revocata dal PC.
- Resta da vedere il job CI sul push di `main` dopo il merge: deve pubblicare senza saltare.

## Addendum sera - prima corsa del job deploy

Il primo push su `main` con il segreto presente ha fatto fallire il job `deploy-firestore-rules` con `could not determine executable to run for package firebase`. Il comando nel workflow puntava al pacchetto SDK `firebase`, che non ha eseguibili. La correzione in questa pull request usa `firebase-tools`. Verify e rust-builder erano verdi sulla stessa corsa, quindi il difetto era solo nel comando nuovo.

## Addendum sera - AB-05 provata dal vivo

- Run CI `49561265143` su `main`: tentativo 1 fallito per il comando `bunx firebase` del job deploy, corretto in `firebase-tools` con la PR 6. Tentativo 2 riuscito dopo l'aggiunta del ruolo di sola lettura sui servizi all'account CI. Log con `Deploy complete!`.
- Il ruleset resta `ff90c17d` perché il contenuto non cambia: il deploy è idempotente e non crea una versione nuova per niente.
- Prova SDK: 28 controlli su 28 superati il 2026-12-15. Un utente di prova rimasto da un giro interrotto veniva prima rimosso via API amministrativa, perché lo script non può più entrare con una password casuale vecchia. Dopo la rimozione il giro è partito pulito e si è ripulito da solo.
- Costo confermato dal pannello progetto: database holding `freeTier: true`, fatturazione disattivata. Piano gratuito Spark.

## Addendum sera - rinomina writebook

Su ordine diretto di Ciro, `writeAbook` diventa `writebook` ovunque negli identificatori tecnici. Repository, cartelle locali e su soliso, pacchetto, Compose e directory ambiente seguono. Tre identificatori persistiti restano invariati per non perdere dati, decisione D-011.

## Addendum sera - login Google in produzione sistemato dal vivo

Errore segnalato da Ciro in console: dominio non autorizzato, con iframe del progetto vecchio `gen-lang-client-0085047180`. Causa provata: il contenitore su soliso era del 14/12 alle 04:20, prima del passaggio dell'app alla holding delle 09:27. Il bundle vivo conteneva il progetto vecchio e nessun riferimento alla holding.

Sistemato ridistribuendo `main` su soliso con il suo script. Il primo giro si è fermato alla validazione del nome progetto Compose con maiuscola, corretto in minuscolo con la PR 8. Bundle nuovo verificato dal vivo: holding presente, progetto vecchio assente. Lista domini autorizzati della holding verificata via API: `writebook.studiocentos.com` presente.

Prova col browser: clic vero sul pulsante di accesso in Chrome senza finestre, con controllo che l'elemento fosse in cima. Risultato: pagina `accounts.google.com` aperta con client della holding, nessun errore di dominio in console. Il giro completo con l'account vero resta di Ciro.

## Addendum sera - console automatica e nome proprio rimosso dal codice

Su rilievo di Ciro, due lavori nello stesso giro:

- Scheda `Aiuto automatico` costruita e provata dal vivo in produzione con utente di prova usa-e-getta, poi rimosso con i suoi documenti. La console non aggiunge backend: apre le schede e i pannelli già esistenti e legge lo stato reale del workspace.
- Il nome e cognome di una persona reale, usato come esempio, era finito in sei chiavi `localStorage`, in due segnaposto dei form e negli esempi di test. Sostituito ovunque con nomi neutri. Le chiavi vecchie nei browser migrano da sole alla prima apertura, senza perdere preferenze e collegamenti salvati. Dettaglio in D-011 e nel modulo `lib/legacyStorageMigration.ts`.

## Addendum sera - passaggio AAA su colori, focus e bersagli

Su ordine di Ciro («rendi tutto AAA»), con libreria di accessibilità antislop-human e guida modern-web-guidance consultate all'inizio del lavoro: rapporti di contrasto calcolati e corretti come in AB-20, focus globale rafforzato, movimento ridotto rispettato ovunque, skip link e bersagli minimi 44 px. Vecchi colori di testo e bordi azzerati nel sorgente, verificato con grep. Dettaglio e residui in AB-20 e AB-21.
