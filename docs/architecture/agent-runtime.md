# Architecture operativa: agent runtime, MCPFS, Obscura, Gemini Notebook e KDP

**Stato:** proposta implementativa con hardening API già applicato in questo branch. I worker MCPFS e Obscura restano componenti opzionali, disabilitati finché non vengono distribuiti e validati in un ambiente Linux isolato.

## 1. Regola di autorità dei dati

Firestore è la fonte canonica di libri, capitoli, ricordi e approvazioni.

- Il browser invia un Firebase ID token nell'header `Authorization: Bearer <id-token>`.
- Le route server verificano il token e leggono il libro da Firestore con lo stesso token. Le regole Firestore restano attive anche per le letture server-side.
- Ogni route che lavora su un libro richiede un `bookId`; non considera attendibile `projectState` ricevuto dal browser.
- Il token OAuth Google è separato e usa `X-Google-Access-Token`. Non sostituisce mai l'identità Firebase.
- Gemini Notebook riceve copie selezionate delle fonti. Una sincronizzazione non cambia la versione canonica del manoscritto.
- Le proposte editoriali diventano contenuto del libro dopo la conferma dell'autore. I capitoli approvati devono restare protetti anche dalle regole Firestore.

## 2. Componenti e confini di fiducia

```text
Autore / familiare / redazione
          |
          v
Next.js UI e API
          |
          +---- Firebase Auth ---- verifica identità
          |
          +---- Firestore -------- libro canonico e ACL
          |
          +---- Gemini ---------- bozze, analisi, trascrizione
          |
          +---- Gemini Notebook - ricerca e studio su copie delle fonti
          |
          +---- Job API ---------- job persistenti, stati e approvazioni
                                     |
                                     v
                              Rust Agent Runtime
                                     |
                +--------------------+--------------------+
                |                                         |
                v                                         v
          MCP resource worker                    Browser worker
          MCPFS (opzionale)                       Obscura (opzionale)
                |                                         |
                v                                         v
          MCP server allowlist                    domini consentiti
                |
                v
          strumenti editoriali interni

          KDP Production Pipeline
          DOCX / EPUB / PDF / cover / preflight
                     |
                     v
          revisione e approvazione umana
                     |
                     v
          portale Amazon KDP
```

I worker non devono ricevere credenziali Firebase Admin globali o accesso indiscriminato a tutti i libri. Ogni job deve avere un'identità di servizio limitata, un solo `bookId`, un insieme esplicito di capability e una scadenza.

## 3. Rust Agent Runtime

Il runtime Rust deve essere un servizio separato dal processo Next.js. Non avviare FUSE o browser headless nelle route serverless.

Responsabilità richieste:
1. Accettare job persistenti con `jobId`, `bookId`, `actorUid`, `operation`, `idempotencyKey`, `requestedCapabilities` e `deadline`.
2. Validare il job e ricaricare il libro dal backend prima di eseguire qualsiasi operazione.
3. Applicare una macchina a stati: `queued`, `running`, `waiting_for_author`, `succeeded`, `failed`, `cancelled`.
4. Registrare input, output, tool, durata, errori, fonti, hash e versione delle skill.
5. Fermarsi davanti a un'azione esterna che richiede consenso.
6. Rendere ogni operazione ripetibile tramite idempotency key e riconciliazione dopo timeout.
7. Non eseguire codice o comandi generati dal modello.

**Non attivare il runtime in produzione finché queue persistente, lease, retry, audit log e isolamento del processo non sono implementati e coperti da test d'integrazione.** Un ciclo di tool call in memoria con timeout HTTP non sostituisce un job runner.

## 4. MCPFS: uso ammesso e limiti

Repository: https://github.com/openai/mcpfs

MCPFS espone risorse, skill e tool MCP in una vista filesystem read-only su Linux. Il progetto dichiara di essere un developer demo e di non essere production-ready.

Regole operative:
- Disabilitato per default e solo in worker Linux dedicati.
- Mount separato per job e per libro, con namespace non condiviso fra autori.
- Collegare esclusivamente MCP server interni o esplicitamente approvati.
- Non trattare il mount read-only come garanzia che i tool remoti siano read-only: i wrapper dei tool possono eseguire azioni remote con effetti collaterali.
- Il timeout MCP documentato è breve (5 secondi): usare solo tool rapidi. Generazione, sync o export lunghi devono diventare job asincroni.
- Dopo timeout, riconciliare lo stato remoto prima di riprovare. Un timeout non prova che l'operazione non sia stata eseguita.
- Nessun segreto deve essere scritto nei file del mount o nelle risposte del modello.
- Non montare in Vercel o dentro il processo Next.js.

MCPFS non è il workspace scrivibile del libro. Gli artefatti editoriali vanno salvati tramite API backend autorizzate e versionate.

## 5. Obscura Browser Worker

Repository: https://github.com/h4ckf0r0day/obscura

Obscura è un motore browser headless Rust con runtime JavaScript, DOM, rendering e interfaccia MCP. Non è un sistema di cifratura e non sostituisce automaticamente Chromium.

Uso ammesso:
- QA visuale su pagine autorizzate.
- Acquisizione screenshot e PDF per evidenze.
- Navigazione assistita su portali quando non esiste un'API adatta.
- Verifica manuale-operatore di una sessione KDP.

Controlli obbligatori:
- Processo/container separato, non-root, filesystem effimero e profilo browser per job.
- Egress allowlist per dominio. Bloccare loopback, reti private, link-local e metadata endpoints.
- Non accettare URL arbitrarie direttamente dal modello.
- Limitare download, dimensioni, durata e numero di navigazioni.
- Non montare segreti o credenziali di altri servizi nel browser.
- Niente modalità stealth, CAPTCHA bypass, anti-fraud bypass o elusione dei controlli dei portali.
- Conservare screenshot, URL, timestamp e azioni nel log di audit.
- Prima della produzione, eseguire il benchmark Obscura upstream e un corpus locale di pagine reali usate da questo progetto. Per i flussi KDP critici, mantenere Chromium/Playwright come fallback finché Obscura non supera test di compatibilità.

## 6. Gemini Notebook

Notebook è un laboratorio di ricerca, non il database principale. Ogni sync deve:
1. Verificare che l'autore abbia collegato l'account Google.
2. Generare snapshot con ID immutabile e hash SHA-256 per ciascuna fonte.
3. Conservare mappa tra ID interno, ID sorgente remoto e versione del libro.
4. Distinguere create, update, delete e fonti ancora in elaborazione.
5. Evitare duplicati per nome visualizzato e non sovrascrivere una fonte con contenuto differente senza una decisione tracciata.
6. Limitare numero e dimensione fonti per job, con retry idempotenti.
7. Registrare esito e link al notebook.

Le route attuali conservano una sincronizzazione limitata per nome e quantità; non dichiarare completata la riconciliazione per hash finché la mappa persistente non esiste.

## 7. KDP Production Pipeline

Il pacchetto deve essere creato dal manoscritto canonico approvato. Ogni export ha un `releaseId` e contiene:
- sorgente editoriale e versioni dei capitoli;
- DOCX e EPUB validati;
- PDF interno per il formato cartaceo scelto;
- copertina front/spine/back con dimensioni calcolate usando le specifiche correnti KDP;
- metadati: titolo, autore, descrizione, lingua, categorie e keyword;
- report di preflight con errori, warning e asset mancanti;
- hash SHA-256 di tutti gli artefatti;
- registrazione della dichiarazione AI e dei diritti per testi, immagini e traduzioni.

La pubblicazione finale resta un'azione esplicita dell'autore o di un operatore autorizzato nel portale KDP. Il browser worker non deve premere il pulsante di pubblicazione senza approvazione esplicita registrata.

## 8. Feature flags e variabili

Non attivare automaticamente componenti esterni. Le future integrazioni devono essere opt-in e fail closed.

Variabili già usate per la lettura sicura:
- `FIREBASE_API_KEY` (fallback: configurazione Firebase client pubblica)
- `FIREBASE_PROJECT_ID` (fallback: configurazione Firebase)
- `FIRESTORE_DATABASE_ID` (fallback: configurazione Firebase)

Variabili da introdurre solo quando i worker esistono:
- `AGENT_RUNTIME_ENABLED=false`
- `MCPFS_ENABLED=false`
- `MCPFS_BIN`
- `OBSCURA_ENABLED=false`
- `OBSCURA_BIN`
- `AGENT_JOB_SIGNING_KEY` (secrets manager, mai repository)
- `AGENT_ALLOWED_DOMAINS`

L'assenza di un binario, di una chiave o di un worker deve produrre uno stato `unavailable`, mai un risultato fittizio di successo.

## 9. Criteri di rilascio

- Test di autenticazione con token assente, scaduto, malformato e valido.
- Test di accesso per proprietario, collaboratore verificato e utente estraneo.
- Test che dimostrano che un `projectState` contraffatto non influenza il contenuto letto dal modello.
- Test che un capitolo approvato non può essere modificato dall'API né da un tool MCP.
- Test di idempotenza e riconciliazione dopo timeout.
- Test di isolamento fra due libri e due utenti.
- Test di export EPUB/PDF e preflight contro fixture reali e versionate.
- Esecuzione CI di typecheck, lint, test e build prima di ogni merge.

La CI è il gate tecnico; non sostituisce i test contro Firebase Emulator, Google OAuth reale, Gemini Notebook e il portale KDP in ambiente controllato.
