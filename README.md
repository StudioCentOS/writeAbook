# writeAbook

writeAbook è un laboratorio editoriale assistito che accompagna l'autore dall'idea al manoscritto e alla preparazione dei file per Amazon Kindle Direct Publishing (KDP). L'autore può raccontare a voce, importare documenti e fotografie, rivedere le proposte e approvare i contenuti. La parte tecnica resta nel back office.

## Stack applicativo

- Next.js App Router, React e TypeScript.
- Firebase Authentication e Cloud Firestore per identità, permessi e dati canonici.
- Gemini per intervista, trascrizione, analisi e proposte editoriali.
- Gemini Notebook tramite OAuth Google per ricerca e studio su copie delle fonti.
- Export editoriale e pipeline KDP con revisione umana.

## Registrazione e primo accesso

La via consigliata è **Crea account o continua con Google**. Al primo accesso Firebase Authentication crea automaticamente l'account e apre uno spazio libro personale. Non serve impostare una password separata. La registrazione con email e password resta disponibile come alternativa.

Dopo il primo accesso, il proprietario del libro vede un percorso guidato in tre passaggi:
1. racconta a voce o scrive l'idea iniziale;
2. indica cosa desidera lasciare ai lettori;
3. controlla il nome autore, sceglie un titolo facoltativo e indica il tipo di libro.

Il back office prepara una prima scaletta con Gemini. Se Gemini non è disponibile, viene salvata una struttura iniziale deterministica e il libro resta utilizzabile. Il wizard non modifica capitoli già approvati e l'autore può riaprire la configurazione dalle impostazioni.

## Configurazione Firebase e Google Cloud

La configurazione del progetto cloud è necessaria prima di invitare utenti esterni:

1. In **Firebase Console → Authentication → Sign-in method**, abilita il provider Google. Aggiungi il dominio di produzione e i domini Preview effettivamente usati a **Authorized domains**.
2. Verifica che il progetto Firebase abbia Cloud Firestore inizializzato e che le regole del repository siano distribuite.
3. In Google Cloud abilita **Google Drive API** e **Gemini Notebook API** (servizio `notebook.googleapis.com`) nel progetto collegato.
4. Configura la schermata di consenso OAuth e gli utenti di test o la pubblicazione dell'app. Completa gli eventuali passaggi di verifica richiesti da Google per gli scope utilizzati. Registra gli scope richiesti dal client:
   - `https://www.googleapis.com/auth/drive.file`
   - `https://www.googleapis.com/auth/notebook`
5. Verifica il flusso con un account Google personale autorizzato. La Gemini Notebook API in Public Preview non supporta gli account Google Workspace; l'utente deve avere aperto almeno una volta NotebookLM con lo stesso account.

Il client Firebase richiede questi scope durante l'accesso Google. Google mostra il consenso e ogni utente può rifiutare i permessi opzionali. L'app non può concederli al posto dell'utente. `drive.file` limita l'accesso ai file creati dall'app o scelti/condivisi con essa, non concede accesso indiscriminato a tutto Drive.

Il login Firebase e i permessi Google sono due autorizzazioni distinte. Se l'utente accede a Firebase ma rifiuta i permessi Google, può iniziare il libro; Drive e NotebookLM restano disattivati finché non autorizza il collegamento.

Dopo il primo onboarding, se gli scope Google sono stati concessi, il back office prepara automaticamente una cartella privata su Drive e un taccuino vuoto su Gemini Notebook. Questa preparazione non trasferisce il manoscritto, i ricordi o le fotografie. L'invio dei contenuti avviene solo dopo una conferma esplicita nella sezione di salvataggio.

Il collegamento a Gemini Notebook usa il server MCP `https://notebook.googleapis.com/mcp` con protocollo `2026-07-28`. Le chiamate inviano `MCP-Protocol-Version`, `Mcp-Method` e, per `tools/call`, `Mcp-Name` e i metadati di versione richiesti dal server. Con il token OAuth dell'utente non viene inviato `x-goog-user-project`, che Google richiede per il flusso ADC.

## Identità, dati e autorizzazioni

Firestore è la fonte canonica del libro. Le route server verificano il Firebase ID token, controllano il proprietario o il collaboratore e leggono lo stato aggiornato da Firestore tramite `bookId`. Il browser non può sostituire i capitoli e i ricordi canonici inviando un `projectState` contraffatto.

I token hanno ruoli separati:
- `X-Firebase-ID-Token`: identifica l'utente WriteAbook.
- `Authorization: Bearer <google-oauth-token>`: autorizza l'accesso a Drive o Gemini Notebook dove richiesto.

Il token Google OAuth viene mantenuto in memoria nel browser. Dopo un ricaricamento o la scadenza, l'utente potrebbe dover rinnovare il collegamento Google prima di usare Drive o NotebookLM. La sincronizzazione esterna parte solo quando l'autore avvia l'azione di salvataggio.

## Sviluppo locale

Prerequisiti: Node.js 22 e Bun.

```bash
bun install --frozen-lockfile
cp .env.example .env.local
bun run dev
```

Configurare `GEMINI_API_KEY` in `.env.local`. Firebase usa la configurazione del progetto presente nel repository; il server verifica i token tramite Firebase Authentication e le regole Firestore restano attive sulle letture.

## Verifiche

```bash
bun install --frozen-lockfile
bun run typecheck
bun run lint
bun run test
bun run build
```

La CI fissa Node 22 e usa `bunx tsc --noEmit`. In locale `bun run typecheck` chiama lo stesso `tsc` del lockfile tramite `node_modules/.bin`, anche dove il binario `bunx` non esiste come comando separato.

Il workflow di verifica definisce typecheck, lint, test e build. Prima di ogni merge va controllato un run riuscito sul commit esatto della PR. Le regole Firestore vengono distribuite solo sul branch principale e quando è configurato `FIREBASE_SERVICE_ACCOUNT`.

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

Per abilitare la beta, configura la variabile nel progetto Vercel per Preview e Production e imposta Performance memory (4 GB) nelle impostazioni Functions. Verifica prima su Preview. Senza entrambe le configurazioni, lascia la variabile disattivata. In modalità standard il singolo payload binario è limitato a 2,5 MB per lasciare margine alla codifica Base64 e ai campi JSON; un'immagine originale può essere più grande se la compressione client la riduce sotto il limite. Con la beta attiva, il payload di un singolo file può arrivare a 14 MiB. Il limite complessivo della richiesta resta distinto dal limite massimo di 14 MiB per il file sorgente prima della compressione.

Riferimento: [Vercel Functions, richiesta fino a 20 MiB in public beta](https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib).
