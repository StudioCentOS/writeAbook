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
