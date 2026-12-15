# Decisioni del programma ablativo - writebook

## D-001, 2026-12-15 - Modalità ibrida con rimozioni sicure già autorizzate

- Decisione: KEEP per prodotto, dati, regole Firestore, sicurezza e capacità richieste. REMOVE solo per dettagli privati senza consumatori provati. CONSOLIDATE per l'immagine Docker. DEFER per spezzare i file enormi, centralizzare i modelli e aggiungere intestazioni di sicurezza.
- Motivo: la richiesta attiva la skill ablativa, che autorizza questa iterazione. Le rimozioni di AB-02 toccano codice senza chiamanti in nessun percorso del repository. Non tolgono funzioni di prodotto attive, non toccano dati persistiti e non cambiano contratti esterni.
- Rollback: ogni slice è un commit separato sul ramo. Un revert riporta il codice rimosso senza effetti sui dati.

## D-002, 2026-12-15 - Worktree manuale fuori dal worktree principale

- Decisione: ramo `lavoro/audit-2026-12-15` con worktree in `~/.cache/wt/audit-2026-12-15`, creato con `git worktree add`.
- Motivo: le regole di lavoro chiedono un ramo e un worktree per lavoro. Questo repository non contiene `scripts/lavoro.sh`, quindi lo strumento dei lavori er0s non si applica. La baseline è stata misurata nel worktree principale sulla stessa revisione `fc2de3e` da cui nasce il ramo.

## D-003, 2026-12-15 - `public/assets/aistudio` non si tocca senza conferma

- Decisione: DEFER della voce AB-04.
- Motivo: i due file sono serviti in pubblico e nessun codice del repository li cita. Il codice nel nome file suggerisce un possibile consumatore esterno non visibile dal repo. La rimozione è reversibile in git, ma un sistema esterno che legge l'URL si romperebbe in silenzio. Serve una conferma di Ciro.

## D-004, 2026-12-15 - Modelli Gemini non si centralizzano senza conferma degli ID

- Decisione: DEFER della voce AB-07.
- Motivo: gli ID compaiono in undici rotte e la validità in produzione non è provabile dal repo. Una mappa centrale che cambia un solo ID può rompere trascrizione o voce. La conferma degli ID validi e una prova dal vivo con chiave vera vengono prima del consolidamento.

## D-005, 2026-12-15 - Deploy Docker su soliso fuori da questa iterazione

- Decisione: AB-03 si ferma alla prova in locale. Nessun deploy su soliso, nessuna pubblicazione di regole Firestore, nessun merge senza CI verde.
- Motivo: distribuire è un atto operativo separato. La prova locale con contenitore vero chiude la parte di codice. Il rilascio lo decide Ciro come da regole del repository.
## D-006, 2026-12-15 - Progetti esterni in sola lettura

- Decisione: i quattro percorsi in `~/Projects/flow-runner/` si leggono e si descrivono. Questo ramo non li modifica.
- Motivo: sono copie sciolte senza git, fuori dal repository writebook. Ogni scelta su tenerli, fonderli o rimuoverli chiede Ciro e sta nelle voci AB-13, AB-14, AB-15 e AB-16.
- Dettaglio: la mappa completa è in `docs/audit/SUDDIVISIONE-LIBRI-FUMETTI.md`.

## D-007, 2026-12-15 - Builder writebook come riferimento per il consolidamento

- Decisione: il builder proposto come unico superstite è `tools/kdp-builder` dentro writebook, perché ha il manifest, il font incorporabile, il frontespizio e 8 test Rust verdi in CI.
- Motivo: gli altri due builder attivi non hanno test e usano formati incompatibili. La copia nella cartella della PR vecchia è già superata dalla storia del repository.
- Resta da decidere: se il server MCP ha un ruolo reale nel flusso quotidiano, va riscritto come involucro sottile sul manifest. Altrimenti esce insieme al builder standalone.


## D-008, 2026-12-15 - Approvazione totale di Ciro con agenti in parallelo

- Decisione: Ciro ha detto «sì a tutto» e ha chiesto l'uso di più agenti. La frase è registrata qui come approvazione delle raccomandazioni aperte in quel momento: slice Docker AB-03, consolidamento builder AB-13, sorte del server esterno AB-14, ponte flow-runner AB-15, archivio della PR vecchia AB-16 e allineamento README AB-11.
- Limite registrato: «sì a tutto» non crea credenziali. AB-05 chiede il segreto `FIREBASE_SERVICE_ACCOUNT` e AB-06 chiede un accesso Google vero di Ciro. Restano ferme su azione di Ciro. Nessun segreto passa in chat, commit o log.
- Esecuzione: tre agenti in sola lettura in parallelo su parità dei builder, sicurezza del server esterno e ponte flow-runner. Il coordinatore ha tenuto le scritture nel worktree. Il merge su `main` resta condizionato alla CI verde della pull request.

## D-009, 2026-12-15 - Niente ritiro immediato dei builder esterni

- Decisione: la direzione approvata è un solo builder, quello dentro writebook. Il ritiro di `kdp-comic-builder` e di `onde-granata-mcp` NON è immediato.
- Motivo: la revisione ha trovato capacità esclusive assenti in writebook, copertina immagine vera, bonus da colorare Sobel fino a 24 pagine e pagina finale di richiamo. Toglierli prima della migrazione in AB-13 perderebbe output reali.
- Conseguenza: il server resta dov'è è finché la migrazione non chiude. La sua configurazione aperta è un rischio solo se risulta davvero distribuito. Il 2026-12-15 l'API Cloud Run risulta mai abilitata nei due progetti Google probabili. Se un deploy esistesse altrove, Ciro lo spegne e revoca il token.
- Ponte flow-runner: non si attiva. Attivarlo chiederebbe configurazione nuova e un passo dedicato in un progetto generico, per chiamare un server destinato a uscire. Le dichiarazioni del ponte cadono con la cartella del server al ritiro.

## D-010, 2026-12-15 - Segreto CI per le regole con account dedicato a minimo privilegio

- Decisione: il segreto `FIREBASE_SERVICE_ACCOUNT` contiene la chiave dell'account dedicato `writebook-ci` sul progetto `studiocentos-holding`. Ruoli concessi: `roles/firebaserules.admin` per pubblicare le regole e `roles/serviceusage.serviceUsageViewer` in sola lettura, aggiunto dopo che il primo deploy CI si è fermato al controllo API con 403. Niente chiave Owner, niente chiave dell'account personale.
- Motivo: il job di deploy deve solo pubblicare le regole. Un ruolo stretto limita il danno se il segreto esce. La chiave vive solo in GitHub Secrets. In locale è stata distrutta dopo l'impostazione.
- Revoca futura: chiave `b41c55ef3f0a5431847cd7afbb4fd7a9b6fe41b8`. Si cancella con `gcloud iam service-accounts keys delete` sull'account `writebook-ci`, poi si ruota il segreto.
- Verifica: il job `deploy-firestore-rules` sul primo push su `main` dopo il merge deve pubblicare davvero, senza il messaggio di salto. Il probe `scripts/prova-regole-sdk.mjs` resta la prova SDK con 28 controlli richiesta dopo ogni pubblicazione vera sul database.

## D-011, 2026-12-15 - Rinomina totale in writebook, con tre eccezioni persistite

- Decisione: il nome tecnico unico è `writebook` minuscolo. Repository GitHub, cartelle di lavoro, nome pacchetto, progetto Compose, directory ambiente su soliso, immagine e contenitore seguono lo stesso nome.
- Eccezioni volute, perché cambiarle perderebbe dati già salvati presso gli utenti:
  - Il nome del database IndexedDB delle tavole fumetto resta `writeAbook_comic_assets_v1`. Rinominarlo creerebbe un archivio vuoto e perderebbe le immagini locali già caricate.
  - La chiave di proprietà delle cartelle Drive resta `writeAbookIdentity`. Rinominarla farebbe perdere il riconoscimento delle cartelle già create.
  - Lo schema delle URI risorse MCP resta `writeabook://`. È un contratto verso clienti esterni che conservano quegli indirizzi.
- Titoli a schermo: il nome visibile dell'app resta "Laboratorio Editoriale" in layout, manifest PWA e `metadata.json`. Cambiarlo è una scelta di prodotto separata, non un identificatore tecnico.
- Documenti storici delle squadre restano com'erano scritti. Gli zip e le cartelle di archivio fuori dal repository sono stati rinominati in `writebook`.
