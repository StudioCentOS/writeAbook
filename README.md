# writeAbook

writeAbook è un laboratorio editoriale assistito: accompagna l'autore dall'intervista iniziale alla preparazione del manoscritto e del pacchetto editoriale per Amazon KDP. Il lavoro tecnico resta nel back office, mentre l'autore usa domande semplici, voce e conferme leggibili.

## Stack applicativo

- Next.js App Router, React e TypeScript.
- Firebase Authentication e Cloud Firestore per identità, permessi e dati canonici.
- Gemini per assistenza editoriale, trascrizione, analisi e preparazione delle proposte.
- Gemini Notebook tramite OAuth Google come ambiente di ricerca e studio su copie delle fonti.
- Export DOCX / EPUB e pipeline di impaginazione per la preparazione KDP.

## Regola sui dati

Firestore è la fonte canonica del libro. Le route server non devono fidarsi di uno stato libro completo inviato dal browser. Il client invia un `bookId`; il server verifica il Firebase ID token, controlla proprietario o collaboratore e ricarica capitoli, ricordi e messaggi da Firestore.

Il token Firebase va nell'header:

```http
Authorization: Bearer <firebase-id-token>
```

Il token OAuth Google è separato e va nell'header:

```http
X-Google-Access-Token: <google-oauth-access-token>
```

Il token Google non identifica l'utente writeAbook e non può sostituire l'autenticazione Firebase. La sincronizzazione verso Google richiede autorizzazione Google esplicita e consenso dell'autore.

## Sviluppo locale

Prerequisiti: Node.js 22+ e Bun.

```bash
bun install --frozen-lockfile
cp .env.example .env.local
bun run dev
```

Configurare `GEMINI_API_KEY` e, se necessario, i parametri Firebase. La configurazione client Firebase presente nel repository contiene dati pubblici di configurazione; le credenziali server non devono essere committate.

## Verifiche

```bash
bunx tsc --noEmit
bun run lint
bun run test
bun run build
```

La CI esegue le stesse verifiche usando il lockfile Bun. Le regole Firestore vengono distribuite solo sul branch principale e solo quando il secret `FIREBASE_SERVICE_ACCOUNT` è configurato.

## Competenze operative

Le skill del back office sono versionate in `.agents/skills/`:

- `author-interview-loop`: intervista guidata in micro-passi, adatta anche a chi preferisce raccontare a voce.
- `editorial-evidence-guard`: provenienza dei fatti e protezione contro dettagli inventati.
- `gemini-notebook-sync`: sincronizzazione controllata e riconciliazione delle fonti.
- `kdp-production-preflight`: controlli prima della produzione e pubblicazione.
- `mcpfs-resource-operator`: uso sperimentale di risorse e tool MCP.
- `obscura-browser-operator`: navigazione browser isolata per QA e verifiche autorizzate.

Le skill descrivono policy e procedure. Non installano da sole servizi esterni e non dichiarano disponibili strumenti non configurati.

## Architettura runtime

Vedi [docs/architecture/agent-runtime.md](docs/architecture/agent-runtime.md) per confini di fiducia e piano operativo di Rust Agent Runtime, MCPFS, Obscura, Gemini Notebook e KDP.

**MCPFS e Obscura restano opzionali e disabilitati finché i worker isolati, i controlli di sicurezza e i test di compatibilità non sono attivi.** MCPFS upstream si dichiara un developer demo non production-ready. Obscura è un motore browser alternativo, non una sostituzione automatica di Chromium.

## Pubblicazione

writeAbook prepara il pacchetto editoriale, i file e i controlli. La pubblicazione definitiva su Amazon KDP deve essere approvata dall'autore o da un operatore autorizzato nel portale KDP. Il sistema non deve dichiarare un caricamento o una pubblicazione completati senza una conferma verificabile.
