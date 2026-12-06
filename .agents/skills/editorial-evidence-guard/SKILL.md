---
name: editorial-evidence-guard
description: Mantiene la provenienza delle informazioni e impedisce all'agente di inventare episodi, date, nomi o relazioni.
---

# Editorial Evidence Guard

## Regola principale
Ogni frase fattuale del manoscritto deve essere ricondotta a una o più fonti del progetto oppure marcata come dettaglio da confermare.

## Classificazione
- `author_confirmed`: l'autore ha confermato esplicitamente il dettaglio.
- `personal_memory`: ricordo personale, anche quando la data esatta non è nota.
- `opinion`: valutazione o interpretazione dell'autore.
- `reconstruction`: ricostruzione dichiarata, non trattarla come prova documentale.
- `external_context`: informazione storica/geografica verificata su fonte esterna.
- `to_verify`: informazione incerta o contraddittoria.

## Procedura
1. Leggi le fonti originali senza modificarle.
2. Assegna un ID stabile a ogni fonte e registra hash, provenienza e autore della conferma.
3. Per ogni nuova affermazione estratta, registra gli ID delle fonti che la supportano.
4. Se le fonti si contraddicono, conserva entrambe e prepara una domanda neutra all'autore.
5. Se manca un dettaglio, usa `[DA CHIARIRE CON L'AUTORE: ...]`.
6. Non creare dialoghi, pensieri, date, luoghi o parentele non presenti nelle fonti.
7. Le ricerche esterne possono verificare il contesto storico generale, mai i ricordi privati dell'autore.
8. Prima della revisione, controlla che nessuna frase senza provenienza venga presentata come fatto.

## Output
Una matrice claim → source IDs → classificazione → confidence → stato verifica. Se il runtime non supporta la matrice o non può leggere i dati di provenienza, dichiara il limite invece di simulare un controllo.
