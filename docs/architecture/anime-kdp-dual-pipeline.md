# Dual-Format Anime/Comic & Organic KDP Pipeline

Architettura operativa per integrare in **writeAbook** la produzione seriale dual-format (Fumetto/Manga + Cartone Animato 10-12 min) e la monetizzazione organica su Amazon KDP con toolchain **100% Rust**.

## 1. Catena "Create Once, Monetize Everywhere"

Ogni episodio prodotto genera asset puliti (senza testo dentro le immagini) riutilizzati su 5 canali:
1. **Cartone Animato YouTube (10-12 min, 16:9)**: animazione/motion-comic + voiceover + SFX/OST.
2. **3 YouTube Shorts giornalieri (35-45s, 9:16)**: estratti dallo stesso episodio (slot 08:00 / 14:00 / 20:00) con CTA verso il video lungo.
3. **Volume Fumetto Amazon KDP (6"x9" + bleed, 300 DPI)**: 5 episodi raggruppati in un Tankobon da 100-120 pagine generato via `tools/kdp-builder --mode comic`.
4. **Kindle Unlimited (KENP)**: distribuzione digitale dello stesso volume.
5. **Album da Colorare KDP**: tavole B/N pulite con retro bianco generate via `tools/kdp-builder --mode coloring`.

## 2. Funnel di Crescita Organica

- **Traffico caldo**: Shorts -> Episodio completo 10-12 min -> Link in descrizione al volume Amazon KDP.
- **Loop inverso**: QR code nell'ultima pagina del libro KDP -> Canale YouTube + Community gratuita (Telegram/WhatsApp) per concentrare le vendite delle prime 48 ore al lancio di ogni nuovo volume.
- **Espansione multilingua**: separando il testo in `dialogues.json`, lo stesso set di tavole può essere localizzato in inglese, spagnolo e francese senza rigenerare le immagini.

## 3. Compliance & Revisione Umana

- Zero loghi reali, stemmi di club o marchi registrati nei prompt.
- Spunta obbligatoria Amazon KDP per contenuti generati con AI.
- La pubblicazione finale sul portale KDP resta sempre sotto approvazione ed esecuzione umana (coerente con `kdp-production-preflight`).

## 4. Stato verificato (14 dicembre 2026)

Catena completa dentro il repo: scelta del formato in `components/BookOnboardingWizard.tsx` (libro o fumetto, con `comicSpec` salvato in Firestore), editor delle tavole in `components/ComicPageEditor.tsx`, immagini in IndexedDB (`lib/comicAssetStorage.ts`), manifest condiviso `kdp-manifest.v1` (`lib/comicManifest.ts`), pacchetto ZIP di stampa (`lib/comicExport.ts`) e builder Rust `tools/kdp-builder`.

Verifiche eseguite in locale, tutte verdi:

- 136 test TypeScript (`bun run test`), `tsc --noEmit`, `bun run build`.
- Rust: `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test` (8 test).
- Prova vera end-to-end con manifest generato dall'app, tavole PNG a 1838x2775 e font TTF: 20 tavole danno un PDF di 24 pagine, 13 tavole danno 24 pagine con riempimento, pagina 441x666 punti, font incorporato (`pdffonts` con `emb yes`). Il numero di pagine del PDF coincide con `checks.printPageCount` del manifest nei due casi. Le quattro pagine di frontespizio e i balloon, didascalie ed effetti disegnati sulle tavole sono stati controllati a schermo sulle pagine renderizzate.

Regola che resta: il builder incorpora un font solo con `--font`, altrimenti il PDF usa Helvetica non incorporato e la stampa KDP definitiva rischia il carattere sostituito.
