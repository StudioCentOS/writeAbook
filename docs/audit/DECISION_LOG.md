# Decisioni del programma ablativo - writeAbook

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

- Decisione: i quattro percorsi in `/home/autcir/Projects/flow-runner/` si leggono e si descrivono. Questo ramo non li modifica.
- Motivo: sono copie sciolte senza git, fuori dal repository writeAbook. Ogni scelta su tenerli, fonderli o rimuoverli chiede Ciro e sta nelle voci AB-13, AB-14, AB-15 e AB-16.
- Dettaglio: la mappa completa è in `docs/audit/SUDDIVISIONE-LIBRI-FUMETTI.md`.

## D-007, 2026-12-15 - Builder writeAbook come riferimento per il consolidamento

- Decisione: il builder proposto come unico superstite è `tools/kdp-builder` dentro writeAbook, perché ha il manifest, il font incorporabile, il frontespizio e 8 test Rust verdi in CI.
- Motivo: gli altri due builder attivi non hanno test e usano formati incompatibili. La copia nella cartella della PR vecchia è già superata dalla storia del repository.
- Resta da decidere: se il server MCP ha un ruolo reale nel flusso quotidiano, va riscritto come involucro sottile sul manifest. Altrimenti esce insieme al builder standalone.

