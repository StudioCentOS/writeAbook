# kdp-builder (Rust)

Utility CLI 100% Rust per generare PDF pronti per la stampa Amazon KDP (6" x 9" con bleed a 300 DPI reali) a partire dalle tavole degli episodi.

## Modalità supportate

- `comic`: impagina le tavole full-bleed 300 DPI (`1838 x 2775 px`) con balloon, didascalie ed effetti del manifest.
- `coloring`: converte le tavole in alto contrasto B/N e aggiunge automaticamente una pagina bianca sul retro per evitare sbavature di pennarelli.

## Utilizzo con il manifest dell'app

L'app esporta `kdp-manifest.v1.json` insieme alle immagini nella cartella `pages/`. Il manifest è la fonte dell'ordine di stampa e dei testi.

```bash
cd tools/kdp-builder
cargo run --release -- \
  --input-dir ~/Scaricati/onde-granata-volume-1-stampa \
  --output ./onde_granata_vol1_kdp.pdf \
  --manifest ~/Scaricati/onde-granata-volume-1-stampa/kdp-manifest.v1.json \
  --font ./fonts/Inter-Bold.ttf
```

- `--input-dir` è la cartella che contiene `kdp-manifest.v1.json` e `pages/`.
- `--manifest` è il file esportato dall'app. Senza manifest il builder usa le immagini in ordine alfabetico.
- `--font` incorpora un TTF nel PDF. Con `--manifest` è obbligatorio: senza, il comando si ferma con errore e non scrive il PDF. Senza manifest, nel percorso storico, resta un avviso a video e il PDF usa Helvetica non incorporato, utile solo come bozza rapida.
- `--min-pages` porta il volume al minimo KDP (24) aggiungendo pagine bianche in fondo. Le pagine restano sempre pari.
- Con `--manifest` il builder disegna 4 pagine di frontespizio (titolo e sottotitolo, volume, autore e prima edizione, nome della serie) e poi le tavole del manifest. `printPageCount` nel manifest conta già queste 4 pagine.

## Utilizzo senza manifest (formato storico)

```bash
cargo run --release -- \
  --input-dir ./frames \
  --output ./onde_granata_vol1_kdp.pdf \
  --mode comic \
  --dialogues ./dialogues.example.json
```

## Controlli consigliati

```bash
pdfinfo ./onde_granata_vol1_kdp.pdf | grep -E "Pages|Page size"
pdffonts ./onde_granata_vol1_kdp.pdf
```

`Pages` deve essere pari e almeno 24, `Page size` vale `441 x 666 pts`, e ogni font in `pdffonts` deve avere `emb` uguale a `yes`.

## Test

```bash
cargo test
cargo clippy --all-targets -- -D warnings
cargo fmt --check
```
