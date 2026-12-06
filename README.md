# writeAbook

writeAbook è un laboratorio editoriale assistito che accompagna l'autore dall'idea al manoscritto e alla preparazione dei file per Amazon Kindle Direct Publishing (KDP). L'autore può raccontare a voce, importare documenti e fotografie, rivedere le proposte e approvare i contenuti. La parte tecnica resta nel back office.

## Stack applicativo

- Next.js App Router, React e TypeScript.
- Firebase Authentication e Cloud Firestore per identità, permessi e dati canonici.
- Gemini per intervista, trascrizione, analisi e proposte editoriali.
- Gemini Notebook tramite OAuth Google per ricerca e studio su copie delle fonti.
- Export editoriale e pipeline KDP con revisione umana.

## Regola sui dati e sull'identità

Firestore è la fonte canonica del libro. Le route server verificano il Firebase ID token, controllano il proprietario o il collaboratore e leggono lo stato aggiornato da Firestore tramite `bookId`. Il browser non può sostituire i capitoli e i ricordi canonici inviando un `projectState` contraffatto.

I token hanno ruoli separati:
- `X-Firebase-ID-Token`: identifica l'utente WriteAbook.
- `Authorization: Bearer <google-oauth-token>`: autorizza l'accesso a Drive o Gemini Notebook dove richiesto.

Un token Google non sostituisce l'identità Firebase.

## Sviluppo locale

Prerequisiti: Node.js 22 e Bun.

```bash
bun install --frozen-lockfile
cp .env.example .env.local
npm run dev
```

Configurare `GEMINI_API_KEY` in `.env.local`. Firebase usa la configurazione del progetto presente nel repository; il server verifica i token tramite Firebase Authentication e le regole Firestore restano attive sulle letture.

## Verifiche

```bash
bun install --frozen-lockfile
npx tsc --noEmit
npm run lint
npm test
npm run build
```

La CI esegue typecheck, lint, test e build prima di ogni merge. Le regole Firestore vengono distribuite solo sul branch principale e quando è configurato `FIREBASE_SERVICE_ACCOUNT`.

## Skill editoriali

Le skill applicative vengono selezionate in modo deterministico in base alla richiesta dell'autore e inserite nel contesto dell'agente. Il server MCP espone `list_editorial_skills` per ispezionare il registro disponibile.

Le procedure operative e le policy sono versionate in `.agents/skills/`:
- `author-interview-loop`: intervista iniziale per definire il libro, il pubblico e la voce dell'autore.
- `editorial-evidence-guard`: provenienza delle informazioni e protezione dai fatti inventati.
- `gemini-notebook-sync`: sincronizzazione controllata e riconciliazione delle fonti.
- `kdp-production-preflight`: controlli sui file e metadati prima della pubblicazione.
- `mcpfs-resource-operator`: accesso sperimentale alle risorse MCP.
- `obscura-browser-operator`: QA browser isolato e navigazione autorizzata.

I file skill documentano procedure e limiti. Non installano da soli plugin o servizi esterni.

## Architettura runtime

Vedi [docs/architecture/agent-runtime-integration.md](docs/architecture/agent-runtime-integration.md) per i confini di fiducia e il piano di adozione di Rust Agent Runtime, MCPFS, Obscura, Gemini Notebook e KDP.

MCPFS upstream si dichiara un developer demo non production-ready. Obscura è un motore browser alternativo, non una sostituzione automatica di Chromium. Entrambi restano fuori dalle route Next.js e non vengono dichiarati disponibili finché worker isolati e test di accettazione non esistono.

## Pubblicazione

writeAbook prepara il manoscritto, i metadati e i file per il controllo editoriale. La pubblicazione finale su Amazon KDP resta un'azione esplicita dell'autore o di un operatore autorizzato nel portale KDP. Il sistema non deve dichiarare un caricamento o una pubblicazione completati senza una conferma verificabile.

## Risorse MCP


Il server MCP autenticato espone anche risorse Markdown per la scheda libro, gli indici, i capitoli, i ricordi e le skill. Usa `/api/mcp?bookId=<book-id>`; le chiamate POST richiedono un Firebase ID token nell'header `Authorization`. Il catalogo delle skill e le skill aggiunte al prompt provengono dallo stesso registro applicativo.


## Caricamento di foto e documenti su Vercel

L'endpoint di analisi controlla dimensione e struttura dei file prima di inviarli a Gemini. Il browser legge il limite attivo da `GET /api/analyze-files` e blocca una richiesta troppo grande prima dell'invio.

La configurazione standard usa un limite conservativo di 4.000.000 byte per richiesta, inferiore al limite standard di Vercel Functions di 4,5 MB per lasciare spazio all'overhead JSON. Per richieste più grandi, Vercel offre una beta fino a 20 MiB: richiede `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1` e Performance memory da 4 GB con Fluid Compute. In questo repository l'applicazione si ferma a 19 MiB per mantenere un margine.

Per abilitare la beta, configura la variabile nel progetto Vercel per Preview e Production e imposta Performance memory (4 GB) nelle impostazioni Functions. Verifica prima su Preview. Senza entrambe le configurazioni, lascia la variabile disattivata. Il limite complessivo della richiesta resta distinto dal limite massimo di 14 MB per singolo file.

Riferimento: [Vercel Functions, richiesta fino a 20 MiB in public beta](https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib).
