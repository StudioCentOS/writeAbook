<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/d23b7383-5d01-4e5d-8f9a-fbe6bca19ed8

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Agent runtime e sicurezza

Le route dell’agente, del server MCP e della sincronizzazione NotebookLM verificano l’identità Firebase e leggono il progetto canonico da Firestore tramite `bookId`. Il token Firebase identifica l’utente dell’app; il token Google autorizza separatamente l’accesso ai servizi Google.

Le skill editoriali attive vengono selezionate in base alla richiesta. L’MCP espone il registro con `list_editorial_skills`.

Architettura, controlli di sicurezza, confini di MCPFS e Obscura, e preflight di pubblicazione sono descritti in [docs/architecture/agent-runtime-integration.md](docs/architecture/agent-runtime-integration.md). MCPFS e Obscura non vengono avviati dall’applicazione web: richiedono worker Linux isolati e verifiche di accettazione prima dell’uso in produzione.
