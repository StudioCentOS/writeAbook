# Stato del programma ablativo - writeAbook

Ultimo aggiornamento: 2026-12-15 (prima iterazione)
Revisione di partenza: `fc2de3e` su `main`, aggiornata con `origin/main`
Ramo di lavoro: `lavoro/audit-2026-12-15`, worktree `~/.cache/wt/audit-2026-12-15`

## Fase corrente

Fase 1 completata (baseline e inventario). Fase 2 in corso: slice ablative sicure con verifica a ogni passo. Le slice grandi restano nel backlog con criteri di accettazione, in attesa dei test che le rendono sicure.

## Fatti del repository alla partenza

- Albero pulito, nessuna modifica locale, nessun file non tracciato fuori dagli ignorati (`.next/`, `node_modules/`, `.aistudio/`, `tsconfig.tsbuildinfo`, `tools/kdp-builder/target/`).
- Nessuna pull request aperta. Nessun altro ramo remoto oltre `main`. Nessun tag.
- File tracciati: 162. Righe di codice, test e script tracciati: 33.504.
- Stack: Next.js 15.5.29 in build, React 19.2.1, TypeScript 5.9.3 strict, Bun 1.4.5 come da CI, Tailwind CSS 4.1.11, Firebase 13.4, Rust `tools/kdp-builder` con `printpdf 0.7` e `image 0.25`.
- La CI remota su `fc2de3e` è verde su tutti e tre i job (`verify`, `rust-builder`, `deploy-firestore-rules`). Il terzo job esce verde anche senza il segreto e non pubblica niente: vedi `docs/HANDOFF-2026-12-14-sera.md`.
- Il Node locale è 26, la CI usa Node 22. La baseline locale è Bun con i binari già presenti in `node_modules`. `bunx` non esiste su questo PC, quindi `tsc` è stato lanciato come `./node_modules/.bin/tsc`, stessa versione del lockfile.

## Baseline misurata il 2026-12-15 su `fc2de3e`

| Controllo | Comando | Esito |
| --- | --- | --- |
| Tipi | `./node_modules/.bin/tsc --noEmit` | verde, exit 0 |
| Lint | `bun run lint` | verde, exit 0, con 2 avvisi `@next/next/no-img-element` in `BookCoverStudio.tsx:194` e `ComicPageEditor.tsx:238` |
| Test | `bun run test` | verde, 18 file concatenati con `&&`, exit 0 |
| Build | `bun run build` | verde, exit 0, home 363 kB con First Load JS 466 kB |
| Rust formato | `cargo fmt --check` in `tools/kdp-builder` | verde |
| Rust clippy | `cargo clippy --all-targets -- -D warnings` | verde |
| Rust test | `cargo test` | verde, 8 test |
| Segreti | `gitleaks detect --config .gitleaks.toml --redact=100` | nessun ritrovamento su 18 commit |

Nessun fallimento preesistente. Il conteggio dei test nel documento `docs/architecture/anime-kdp-dual-pipeline.md` dice 136, il giro misurato entra nei 18 file del comando `test` e chiude con exit 0. Il numero esatto per file non è riportato qui perché non è stato contato riga per riga.

## Percorso runtime osservato

La home monta `EditorialWorkspace` dentro `FirestoreErrorBoundary`. Il componente crea o trova il libro dell'utente con `findOrCreateBookForUser`, poi sottoscrive in tempo reale documento libro, capitoli, fonti, messaggi e pagine fumetto. Le schede principali sono Parla, Idee, Libro, Fumetto e Salva. Firestore resta la fonte canonica. Il browser tiene copie di lavoro in `localStorage` con chiavi per account. Le rotte server verificano il token Firebase e caricano lo stato del libro da Firestore tramite `bookId`, come dichiarato in `README.md` e confermato in `lib/server/requestAuth.ts`. Le immagini delle tavole fumetto stanno in IndexedDB, mai in Firestore, come impone `.teamswarm/progetto.md`.

Le 14 rotte API sono `analyze-files`, `audio-overview`, `book-agent`, `editorial-engine`, `free-tools`, `generate-cover`, `google-drive`, `mcp`, `notebook-studio`, `notebooklm-mcp`, `onboarding-blueprint`, `speak`, `tone-check` e `transcribe`. `GET /api/analyze-files` e `GET /api/mcp` rispondono senza autenticazione con soli limiti e catalogo strumenti. È una scoperta senza dati dell'utente. `POST /api/mcp` per `ping`, `initialize` e `tools/list` non chiede il token. Tutti i metodi che leggono dati del libro lo chiedono e verificano l'appartenenza.

## Punti aperti già noti, non toccati in questa iterazione

- Il segreto `FIREBASE_SERVICE_ACCOUNT` ora esiste, creato il 2026-12-15 con account dedicato a minimo privilegio. Vedi AB-05 e decisione D-010. La pubblicazione vera si prova con il job CI sul push di `main`, poi con `scripts/prova-regole-sdk.mjs`.
- La prova di accesso Google con un account vero in produzione resta da fare. Il dominio ora è autorizzato, la prova con credenziali vere non è eseguibile da un agente.
- MCPFS, Obscura e Rust Agent Runtime sono documenti di confine in `docs/architecture/agent-runtime-integration.md`. Nessun worker risulta distribuito dal repository. Restano fuori dalle rotte Next.js, come scritto nel documento.

## Suddivisione libri e fumetti, aggiunta su richiesta del 2026-12-15

La mappa completa sta in `docs/audit/SUDDIVISIONE-LIBRI-FUMETTI.md`. In sintesi:

- Dentro writeAbook la scelta nasce in `FirstBookOnboarding` e vive in `registry.workType`. Il libro si esporta con EPUB, DOCX e stampa HTML in TypeScript. Il fumetto aggiunge tavole in IndexedDB, sottoraccolta `pages` su Firestore, manifest di stampa ed export, e PDF dal binario Rust in modalità `comic` o `coloring`.
- `flow-runner` non contiene libri, fumetti o KDP nel codice. È una pipeline generica daily, leads e seo. Il blocco per registrare il server delle tavole nel suo `.mcp.json` manca, mentre il meccanismo `call_mcp_tool` esiste in `src/core.rs`.
- `kdp-comic-builder` e `onde-granata-mcp` sanno solo fumetti e album da colorare. Hanno formati di ingresso propri, incompatibili col manifest di writeAbook, e zero test. Il server MCP ha autenticazione facoltativa e CORS aperto.
- `writeabook-pr-files(1)` è la fotografia della PR 3 già fusa. Il builder è poi cresciuto da 173 a 782 righe nel repository.

Le voci nuove sono AB-13, AB-14, AB-15 e AB-16 nel backlog.

## Prossima azione esatta

AB-02 è chiusa e spinta nel commit `39a99cb`, con cancello verde nel worktree prima del commit. AB-03 è fatta e provata dal vivo, 373 MB contro 1,6 GB. AB-17 ha corretto i difetti del builder Rust con 15 test verdi, unitari e di integrazione, più prova su fixture vera.

Ciro ha approvato tutto il 2026-12-15, decisione D-008. Le revisioni degli agenti hanno però fermato il ritiro immediato dei builder esterni: prima serve la migrazione copertina, bonus Sobel e pagina di richiamo in AB-13. Il ponte flow-runner non si attiva, AB-15 è chiusa. L'archivio della PR vecchia è spostato, AB-16 è chiusa.

Prossima azione esatta: aprire la pull request del ramo, attendere la CI verde sul commit esatto, poi fondere. Dopo il merge, la prima slice nuova è la migrazione copertina di AB-13. AB-06 resta azione di Ciro: prova di accesso Google vero in produzione.
