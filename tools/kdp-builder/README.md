# kdp-builder (Rust)

Utility CLI 100% Rust per generare PDF pronti per la stampa Amazon KDP (6" x 9" con bleed a 300 DPI reali) a partire dalle tavole degli episodi.

## Modalità supportate

- `comic`: impagina le tavole full-bleed 300 DPI (`1838 x 2775 px`) con didascalie opzionali da `dialogues.json` in zona sicura.
- `coloring`: converte le tavole in alto contrasto B/N e aggiunge automaticamente una pagina bianca sul retro per evitare sbavature di pennarelli.

## Utilizzo

```bash
cd tools/kdp-builder

# Fumetto KDP 6"x9" + Bleed 300 DPI
cargo run --release -- \
  --input-dir ./frames \
  --output ./onde_granata_vol1_kdp.pdf \
  --mode comic \
  --dialogues ./dialogues.example.json

# Album da Colorare KDP (B/N + retro bianco)
cargo run --release -- \
  --input-dir ./frames \
  --output ./onde_granata_coloring_kdp.pdf \
  --mode coloring
```
