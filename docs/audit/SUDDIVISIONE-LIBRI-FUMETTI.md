# Suddivisione libri e fumetti - mappa della revisione

Data della misura: 2026-12-15, pomeriggio.
Fonti lette in sola lettura:

- `writeAbook` in questo repository, revisione `fc2de3e`.
- `/home/autcir/Projects/flow-runner/flow-runner`
- `/home/autcir/Projects/flow-runner/kdp-comic-builder`
- `/home/autcir/Projects/flow-runner/onde-granata-mcp`
- `/home/autcir/Projects/flow-runner/writeabook-pr-files(1)`

I quattro percorsi esterni sono estratti dagli zip del 2026-12-13. Nessuno dei quattro è una repository git. Nessuno ha cronologia, rami o firme. Sono copie di lavoro sciolte su disco.

## Risposta breve

La divisione libri e fumetti vive dentro writeAbook. Fuori da writeAbook esistono tre copie diverse del builder fumetto, con tre formati di ingresso incompatibili. Nessuno dei quattro progetti esterni sa impaginare un libro di testo. `flow-runner` non cita mai libri, fumetti o KDP nel codice.

La tabella seguente usa quattro righe di progetti esterni e una riga per writeAbook.

| Progetto | Libri | Fumetti e album da colorare | Altro |
| --- | --- | --- | --- |
| writeAbook | EPUB, DOCX, Markdown ZIP e stampa HTML in TypeScript | Tavole in IndexedDB, ZIP con manifest, PDF Rust a 300 DPI | Intervista, memoria, Drive, NotebookLM, MCP autenticato |
| flow-runner | niente | niente nel codice | Pipeline contenuti giornaliera, lead, SEO |
| kdp-comic-builder | niente | volume fumetto e album da colorare in Rust | riempimento a 24 pagine con bonus e richiamo al club |
| onde-granata-mcp | niente | volume fumetto e album da colorare via MCP | continuità di serie e metadati KDP scritti nel sorgente |
| writeabook-pr-files(1) | niente di nuovo | antenato del builder già fuso in writeAbook | quattro skill editoriali |

## Come writeAbook divide libri e fumetti

### La scelta nasce all'avvio del libro

`components/FirstBookOnboarding.tsx` chiede «Che cosa stai creando?» con due pulsanti, libro o fumetto. Il valore entra in `registry.workType` con tipo `WorkType` in `lib/editorial.ts`. Il valore predefinito per un libro nuovo è `libro`. La specifica fumetto predefinita sta in `DEFAULT_COMIC_SPEC` e viene normalizzata da `normalizeComicSpec` in `lib/comicModel.ts`.

La specifica fumetto contiene formato pagina 6x9, bleed in millimetri, DPI, direzione di lettura, modo colore, numero di volume e tavole per episodio. Per un libro questi campi restano nel documento ma non guidano nessun percorso.

### Le schede sullo schermo

`components/EditorialWorkspace.tsx` monta la scheda fumetto solo quando `workType` vale `fumetto`. La scheda mostra `ComicStudioView`. La scheda libro mostra `BookPreviewView` per entrambi i tipi. La scelta tipo si può cambiare dalle impostazioni del libro e il pulsante nella barra compare solo per i fumetti.

### I dati salvati

Il libro in sé usa i documenti `books/{bookId}` con capitoli, fonti e messaggi per entrambi i tipi. Le tavole fumetto aggiungono la sottoraccolta `books/{bookId}/pages/{pageId}`. Le regole in `firestore.rules` validano `workType` e `comicSpec` sul documento libro e validano ogni tavola con `isValidComicPage`. Le immagini delle tavole non entrano in Firestore. Stanno in IndexedDB tramite `lib/comicAssetStorage.ts` ed entrano nello ZIP di stampa.

Dal lato server `lib/server/firestoreBookReader.ts` legge `workType` e `comicSpec` dal documento canonico. Le risorse MCP in `lib/server/bookMcpResources.ts` scrivono «Tipo opera: Fumetto» oppure «Tipo opera: Libro» e espongono le tavole come risorse in sola lettura.

### Il percorso libro

Il percorso libro è tutto in TypeScript. `lib/bookExportFormats.ts` costruisce EPUB, DOCX e archivio Markdown. `lib/printBook.ts` apre la stampa HTML del manoscritto. `components/ExportModal.tsx` e `components/SaveAndSyncView.tsx` sono i punti di uscita. Nessun binario Rust partecipa al libro di testo.

### Il percorso fumetto

Il percorso fumetto ha tre strati:

1. Lo studio delle tavole in `components/ComicStudioView.tsx` e `components/ComicPageEditor.tsx` raccoglie immagine, palloncini, didascalie ed effetti sonori per pagina.
2. `lib/comicManifest.ts` costruisce il manifest `kdp-manifest.v1` con specifiche di stampa e controlli sul numero di pagine. `lib/comicExport.ts` scrive lo ZIP con manifest, immagini e istruzioni. `lib/comicScript.ts` ricava la sceneggiatura testuale dalle tavole.
3. Il binario Rust `tools/kdp-builder` legge lo ZIP o la cartella e disegna il PDF. La modalità `comic` impagina a colori con lettering. La modalità `coloring` deriva le pagine in bianco e nero ad alto contrasto dalla stessa base.

### Le competenze dell'agente

`lib/server/editorialSkills.ts` dichiara due competenze sempre attive e dieci facoltative. Due scattano solo sulle parole dei fumetti. `anime-comic-episode-studio` scatta su fumetto, manga, cartone, anime, episodio, storyboard e nomi propri della serie. `kdp-publishing-and-growth` scatta su tankobon, album da colorare, parole chiave KDP e crescita organica. La competenza di preflight KDP vale per entrambi i tipi.

## flow-runner, il progetto senza libri e fumetti

`flow-runner` è un orchestratore Rust con tre sottocomandi: `daily`, `leads` e `seo` in `src/main.rs`. I passi vivono in `src/steps/`:

- `trends.rs` raccoglie tendenze da TrendRadar e temi SEO.
- `video.rs` contiene tre passi, `ReaVideoStep`, `HyperFramesStep` e `FlowKitStep`.
- `leads.rs` cerca attività su Google Maps ed esporta contatti.
- `seo.rs` contiene raccolta dati, opportunità e controllo tecnico.

Una ricerca testuale su tutto `src/`, su `.mcp.json` e su `config/` non trova le parole libro, fumetto, KDP o Onde Granata. Il file `.mcp.json` registra tre server, TrendRadar, Google Maps e Advanced GSC. Il server delle tavole non è registrato.

Il meccanismo per chiamarlo esiste. `src/core.rs` espone `call_mcp_tool`, un client JSON-RPC generico. Il documento `onde-granata-mcp` dice di incollare lo snippet `.mcp.json.snippet` nel `.mcp.json` di flow-runner. Lo snippet esiste nella cartella del server. Nel `.mcp.json` di flow-runner il blocco non c'è. Il ponte dichiarato nei documenti non è attivo nei file letti.

Giudizio ablativo: KEEP come orchestratore generico. Nessuna voce libri o fumetti da dividere al suo interno. La voce sul ponte mancante è AB-15 nel backlog.

## kdp-comic-builder standalone, solo fumetti

Il builder standalone è un binario Rust da 392 righe in `src/main.rs`. Le modalità sono due, `comic` e `coloring`. Non esiste una modalità libro.

L'ingresso fumetto è una cartella di immagini pulite senza testo più un file dialoghi con struttura propria:

- `issue`, `series`, `title` e `cover_clean` a radice,
- pagine con numero, immagine, didascalia iniziale, didascalia finale, effetti sonori,
- battute con nome del personaggio e testo.

Il file `dialogues_vol1.json` nella stessa cartella è un esempio reale della serie Lollo e Andy, episodio «La Sfida del Lungomare». Il builder riempie i libri sotto le 24 pagine con pagine bonus da colorare e richiama il club dei fan nell'ultima pagina. Le costanti di formato sono copiate nel sorgente. La dipendenza `image` è 0.24. Il progetto non ha test.

Giudizio ablativo: duplicato del percorso fumetto di writeAbook, con formato diverso e serie fissata nei dati di esempio. Candidato REMOVE dopo conferma, voce AB-13.

## onde-granata-mcp, solo fumetti via rete

Il server MCP è un binario Rust da 498 righe con `axum`, `printpdf` e dipendenza `image` 0.24. Espone quattro strumenti:

- `build_kdp_comic` costruisce il PDF fumetto a colori da immagini in base64 con una didascalia per immagine.
- `build_kdp_coloring` costruisce l'album da colorare con retro bianco.
- `sync_continuity` scrive `continuity.json` con canon dei personaggi fissato nel sorgente, Lorenzo Ferraro numero 10 e Davide Esposito numero 1.
- `generate_kdp_metadata` risponde con sette parole chiave e tre categorie dritte nel sorgente, più il segnale di divulgazione contenuti generati.

Nessuno strumento accetta palloncini con posizione, battute con autore o manifest. Il riempimento a 24 pagine e il richiamo al club sono scritti nel sorgente. Il carattere è Helvetica integrato nel formato, senza incorporamento di un font esterno.

Due punti di sicurezza misurati nel sorgente:

- Il token è facoltativo. Se la variabile `MCP_AUTH_TOKEN` manca o è vuota, il controllo in `mcp_handler` si spegne perché il valore è `None`. Il server resta raggiungibile senza protezione.
- Il livello CORS accetta ogni origine, metodo e intestazione alla riga 485. Il servizio ascolta su `0.0.0.0`.

Il progetto non ha test e usa due `.unwrap()` nel percorso di risposta alle chiamate, alle righe 386 e 402. Il documento di avvio prescrive il deploy con `--allow-unauthenticated` più il token. Con il token dimenticato il servizio resta aperto.

Giudizio ablativo: o diventa un involucro sottile sul builder di writeAbook con autenticazione obbligatoria, oppure esce. Voce AB-14 nel backlog.

## writeabook-pr-files(1), fotografia vecchia della PR già fusa

La cartella contiene i file della pull request numero 3, fusa in writeAbook nel commit `ee9faa5`. La patch omonima nella cartella padre tocca gli stessi dodici file. Confronto riga per riga con writeAbook al 2026-12-15:

- Le quattro skill in `.agents/skills/` sono identiche byte per byte.
- `lib/server/editorialSkills.ts` conta 225 righe in entrambe le copie e differisce in una riga. La copia vecchia ha il confine di parola dopo `testo`, la copia attuale lo ha perso.
- `lib/server/editorialSkills.test.ts` è identico.
- `tools/kdp-builder/Cargo.toml` è identico, con `image` 0.25.
- `tools/kdp-builder/src/main.rs` è cresciuto da 173 righe a 782 righe nel repository. Sono entrate il manifest, il frontespizio a quattro pagine, la geometria di palloncini, didascalie ed effetti, l'incorporamento del font e otto test.
- Il documento di pipeline dual-format è cresciuto da 24 a 36 righe.

La cartella non aggiunge capacità nuove. È una fotografia storica del punto di partenza. Giudizio ablativo: archivio, non sorgente. Voce AB-16 nel backlog, fuori dal repository.

## I tre contratti fumetto a confronto

Lo stesso oggetto, un volume da impaginare, entra in tre modi diversi:

| Builder | Ingresso testi | Ingresso immagini | Geometria dei testi |
| --- | --- | --- | --- |
| writeAbook attuale | manifest `kdp-manifest.v1` oppure dialoghi storici con nome file e didascalia | cartella di tavole esportata dall'app | palloncini, didascalie ed effetti con coordinate |
| standalone | sceneggiatura con battute per personaggio | cartella di immagini pulite indicata nella sceneggiatura | pila di battute senza coordinate, disegnata dal builder |
| server MCP | una didascalia per immagine | immagini in base64 nella richiesta | una riga di testo in basso, senza palloncini |

Tre formati vuol dire tre punti di rottura. Un cambio nelle tavole di writeAbook non arriva mai agli altri due senza riscrittura a mano. Il builder dentro writeAbook è l'unico con test, 8 nel binario Rust più i test TypeScript su manifest ed export. Gli altri due builder non hanno test.

## Libri fuori da writeAbook

Nessuno dei quattro percorsi esterni impagina un libro di testo. `flow-runner` produce video e contatti. I tre builder producono solo fumetti e album da colorare. L'EPUB, il DOCX e la stampa del manoscritto esistono soltanto in writeAbook.

La divisione reale è questa:

- I libri sono una capacità di writeAbook, in TypeScript.
- I fumetti sono una capacità di writeAbook, con un piede in TypeScript e un piede in Rust.
- Fuori da writeAbook i fumetti hanno altre due implementazioni scollegate, legate alla serie Onde Granata.

## Voci aperte in questa mappa

- AB-13: un solo builder fumetto resta in vita, gli altri due escono dopo conferma.
- AB-14: il server MCP esterno chiede autenticazione obbligatoria e test, oppure esce.
- AB-15: flow-runner non registra il server delle tavole nel suo `.mcp.json`.
- AB-16: patch, zip e cartella della PR vecchia sono archivio fuori dal repository.

## Aggiornamento con gli agenti, stesso pomeriggio

Tre revisioni in sola lettura hanno chiuso i dubbi aperti qui sopra:

- Il confronto di parità conferma tre capacità esclusive delle copie esterne, copertina immagine, bonus Sobel e pagina di richiamo. Il ritiro immediato è stato bocciato. Prima serve la migrazione in AB-13.
- La revisione di sicurezza conferma token facoltativo, CORS aperto, font non incorporato e zero test sul server esterno, con zero consumatori in writeAbook e in flow-runner.
- Il ponte in flow-runner non è solo non registrato nel `.mcp.json`. Il binario Rust non legge quel file. URL e token arrivano da `AppConfig`. Attivare il ponte vorrebbe dire codice nuovo, configurazione nuova e un passo nuovo.

Stato delle voci: AB-15 chiusa con decisione di non attivare il ponte. AB-16 completata con lo spostamento in `archivio-2026-12-15`. AB-13 e AB-14 restano aperte sulla migrazione e sul ritiro.
