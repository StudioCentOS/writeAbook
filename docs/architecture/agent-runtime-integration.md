# WriteAbook Agent Runtime Integration

Status date: 6 December 2026

## Decision

The target architecture is:

- Rust Agent Runtime: durable orchestration and policy enforcement.
- MCPFS: optional, isolated filesystem projection for trusted MCP resources and tool discovery.
- Obscura Browser Worker: isolated browser automation for tasks that do not have a supported API.
- Gemini Notebook: research and synthesis workspace, never the canonical manuscript database.
- KDP Production Pipeline: deterministic manuscript validation, rendering, metadata review and human-controlled release.

The current application remains the Next.js application. This document distinguishes code in this repository from services that still require separate deployment. A diagram or interface contract is not evidence that a worker is running.

## Implemented in this change

### Firebase identity at server boundaries

The following routes require an authenticated Firebase user:

- \`POST /api/mcp\`: tool calls require a Firebase ID token in \`Authorization: Bearer <id-token>\`.
- \`POST /api/book-agent\`: requires \`X-Firebase-ID-Token\`.
- \`POST /api/notebooklm-mcp\`: requires \`X-Firebase-ID-Token\` as well as a Google OAuth access token in \`Authorization\`.

The two credentials have separate purposes:

- Firebase ID token identifies the application user.
- Google OAuth access token authorizes that user to access the selected Google service.

A Google OAuth token is not proof of identity inside WriteAbook.

### Canonical project state

The agent and NotebookLM sync endpoints accept a \`bookId\`, not a client-supplied \`ProjectState\`. The server loads the book and its \`chapters\`, \`sources\`, and \`messages\` from Firestore using the Firebase ID token. Firestore Security Rules therefore remain in the authorization path.

Access is checked against the book owner UID or a verified collaborator email. Unknown and unauthorized book IDs deliberately return the same not-found response to reduce resource enumeration.

The client still renders the working copy and submits the book ID. It cannot replace the server's canonical project snapshot by changing a request body.

The same book-scoped authentication boundary is applied to `/api/editorial-engine`, `/api/notebook-studio`, `/api/audio-overview`, `/api/generate-cover`, `/api/tone-check`, `/api/analyze-files` and `/api/google-drive`. These handlers accept a book ID and load canonical book data server-side. The Google Drive route requires both the Firebase identity header and the Google OAuth bearer token. User-level Gemini routes for TTS, transcription, photo/file tools and onboarding require a valid Firebase session even when they do not need a book ID.

The Firebase client helper `fetchWithFirebaseIdToken` attaches `X-Firebase-ID-Token` while preserving other request headers. NotebookLM and Drive continue to carry the Google OAuth bearer token separately in `Authorization`.

### MCP write policy

The \`add_voice_note\` MCP tool returns a validated proposal. It does not write a source document to Firestore. A durable write must be a separate, authenticated operation with an explicit user approval record, ownership check, optimistic revision check and audit event.

### Dynamic editorial skills

The in-process editorial agent now selects a bounded set of versioned skill instructions from the request intent. The baseline skills enforce author-first interaction and source provenance; optional skills cover life-story interviewing, voice-preserving editing, historical verification, editorial quality review, Gemini Notebook operations and KDP preflight.

The resolver is deterministic and covered by unit tests. The selected skill instructions are injected into the agent system context for that request. The MCP server exposes the available skill registry through `list_editorial_skills`. These are application-owned skills, not remote third-party plugins and not claims that an external worker has been deployed.


The server also implements the MCP resource methods `resources/list` and `resources/read`. For a mount, specify `?bookId=<id>` on the endpoint; each request loads the canonical Firestore state after checking the Firebase identity and membership. Resources include the book summary, chapter and memory indexes, individual chapters, individual memories and runtime skill documents. A URI for another book is rejected. Skill resources are generated from the same registry used to build agent prompts.


## Not deployed by this change

The following are architectural targets, not active production integrations:

- No Rust Agent Runtime process is deployed by this repository.
- No MCPFS mount is created by Next.js or a serverless route.
- No Obscura browser process is started by the app.
- No automated KDP login, upload or publication is performed.
- No background job queue or worker service is provisioned here.

Do not enable UI switches or report these services as available until their deployment and end-to-end checks exist.

## Rust Agent Runtime

Deploy the runtime as a separate Linux service. Do not put long-running Rust processes inside Next.js request handlers or serverless functions.

Responsibilities:

1. Accept a signed job request with a user ID, book ID, requested capability and immutable request ID.
2. Revalidate the Firebase identity and book membership before reading any book data.
3. Load canonical state from the application API or Firestore under a narrowly scoped identity.
4. Persist job state before performing external side effects.
5. Execute bounded, typed steps with deadlines, cancellation and explicit retry policy.
6. Write proposals and evidence back through authenticated application APIs.
7. Require an approval record for manuscript changes, external sync, cover selection, KDP metadata changes and publication.

Required job states:

\`queued -> running -> awaiting_approval -> completed\`

Terminal or recoverable states:

\`rejected\`, \`cancelled\`, \`failed\`, \`needs_reconciliation\`.

A timed-out request must not be blindly repeated when its remote side effect may already have succeeded. Each external mutation needs a stable idempotency key and a reconciliation query.

## MCPFS boundary

Upstream: https://github.com/openai/mcpfs

MCPFS is a developer demo and is explicitly not production-ready upstream. Its filesystem mount is read-only, but executable tool wrappers can still invoke remote MCP tools that mutate external state. A read-only mount is not a read-only remote capability and is not a security sandbox.

Use MCPFS only in a dedicated Linux worker after a separate security review:

- Pin an exact upstream commit and build artifact digest.
- Use only allowlisted MCP servers controlled by WriteAbook or verified providers.
- Mount a per-job or per-book view. Never expose a shared mount across unrelated authors.
- Use short-lived, least-privilege tokens. Never place secrets in resource files or skill text.
- Disable mutating remote tools in the default agent profile. Any enabled mutation must pass through the approval and idempotency layer.
- Keep MCPFS away from public Next.js serverless routes and never mount it into the web application container.
- Bound server discovery, resource size, number of nodes and tool arguments.
- Do not use its short tool-request timeout for book generation, bulk sync or other long-running work. Persist those as worker jobs.
- Treat a timeout as an unknown outcome until the external provider has been queried for reconciliation.

Initial use case: expose trusted read-only MCP resources and skill documents to the isolated runtime, while the application's Firestore-backed artifact API remains authoritative for all manuscript changes.

## Obscura Browser Worker boundary

Upstream: https://github.com/h4ckf0r0day/obscura

Obscura is a headless browser engine with a V8 JavaScript runtime and an MCP interface. It is not a privacy or encryption product. It is not automatically equivalent to a full Chromium installation.

Candidate use cases:

- Capture page evidence for an operator reviewing a KDP production checklist.
- Verify that a public or authenticated page rendered expected content after a human-supervised workflow.
- Capture screenshots or PDFs for controlled test fixtures.
- Operate a site only when a supported API is unavailable and the provider permits browser automation.

Before production adoption:

1. Benchmark the pinned build against the upstream browser obstacle-course and a WriteAbook-specific test corpus.
2. Compare relevant KDP and Google page rendering with current Chromium automation. Do not assume CSS, fonts, accessibility tree or browser APIs are identical.
3. Run in a separate non-root container or VM with CPU, memory, process and wall-clock limits.
4. Block loopback, RFC1918, link-local, metadata-service and internal DNS targets at both browser and network egress layers.
5. Apply an explicit domain allowlist. Do not accept arbitrary URLs directly from model output.
6. Use ephemeral browser profiles and destroy them after each job.
7. Do not mount application secrets or the author's file store into the browser container.
8. Keep browser actions auditable: requested URL, final URL, navigation chain, tool name, action arguments, result, timestamp and evidence digest.
9. Do not enable stealth mode, CAPTCHA solving, bot-detection evasion or controls bypass. Do not automate actions prohibited by the target service's terms.

Fallback: use a currently supported Playwright/Chromium worker for production portal automation until Obscura passes the rendering and behavioral acceptance suite.

## Gemini Notebook

Google's Notebook service is a research workspace. The Firestore project remains the source of truth for:

- author identity and consent;
- original recordings, transcripts and imported material;
- source records and provenance;
- chapters and approved versions;
- revision history and release approvals.

A notebook sync is a derived copy. It must be repeatable and reconcilable using provider source IDs and content hashes, not display names alone. A successful response must record the notebook resource name, source resource names, hashes, sync run ID, timestamp and result. A failed or timed-out sync must remain visible as incomplete until reconciled.

No source is deleted from the notebook merely because it is absent from one client snapshot.

## KDP Production Pipeline

The production pipeline must be deterministic and independent of browser behavior:

1. Freeze an approved manuscript revision.
2. Normalize typography and front/back matter.
3. Render print interior and reflowable ebook from the same approved source snapshot.
4. Validate PDF page dimensions, margins, fonts, bleed, embedded assets and page count against the selected trim/print configuration.
5. Validate EPUB package structure, manifest, navigation, metadata, assets and archive integrity.
6. Validate cover dimensions against the exact page count, trim size, paper and bleed configuration returned by the current KDP calculator/specification.
7. Produce a machine-readable validation report and a human-readable checklist.
8. Present metadata, territories, rights declarations, pricing and final files for author/operator approval.
9. Record the approved file hashes before upload.
10. Keep final publication as an explicit human action in the KDP account.

Do not invent a public KDP publishing API. Use official supported workflows and the current KDP portal. A browser worker must not click the final publish action automatically.

## Data and provenance requirements

Every piece of generated prose must carry:

- book ID and source revision;
- chapter/version ID;
- source IDs and source excerpts used;
- fact classification: author-confirmed fact, personal recollection, opinion, reconstruction or verification-needed;
- model and prompt/skill version;
- generation job ID and timestamp;
- reviewer and approval event, when applicable.

Original uploads and original transcripts are immutable. Corrections produce new versions and retain the prior source, unless the author explicitly requests deletion under the retention policy.

## Production acceptance gates

A worker must not be advertised as available until all its gates pass.

### Identity and tenant isolation

- Unauthenticated tool call returns 401.
- Expired, wrong-project and revoked Firebase token are rejected.
- Owner can read their own book.
- Verified collaborator can read only a book where their email is explicitly listed.
- Unverified collaborator, unrelated user and invalid book ID cannot read any book.
- No tool accepts a caller-provided manuscript snapshot as authority.

### Agent and approval integrity

- Agent cannot alter an approved chapter.
- Tool proposals are persisted as proposals only after user approval.
- A stale revision cannot overwrite a newer manuscript.
- Every external mutation has an idempotency key and a reconciliation path.
- Repeating the same job does not duplicate sources or publication assets.

### Browser isolation

- Private, loopback and cloud metadata destinations are blocked at DNS resolution and egress.
- Unknown domains are rejected.
- Browser profile and downloaded files are destroyed after the job.
- User-facing publication steps remain human-supervised.

### KDP file validation

- Valid fixtures for each supported trim, bleed and page-count configuration pass.
- Invalid margins, embedded fonts, incorrect cover dimensions, broken EPUB navigation and missing metadata fail with actionable messages.
- File hashes in the approval record match the files uploaded.

## Current PR verification

The GitHub Actions workflow is the authoritative build/test gate for this branch. Do not infer success from commits being accepted by GitHub. Review the workflow result before merging.
