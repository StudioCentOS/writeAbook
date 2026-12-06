---
name: kdp-production-preflight
description: Prepara e valida il pacchetto editoriale per Amazon KDP senza pubblicare automaticamente.
---

# KDP Production Preflight

## Input richiesti
- Manoscritto canonico con capitoli approvati.
- Preferenza cartaceo, ebook o entrambi.
- Formato di stampa scelto, lingua e tipo di carta quando applicabile.
- Titolo, autore, descrizione, categorie e keyword confermati.
- Diritti e consensi per immagini, citazioni e contributi esterni.

## Procedura
1. Blocca la versione sorgente e assegna un release ID.
2. Verifica che ogni capitolo incluso sia approvato.
3. Genera DOCX/EPUB e, per la stampa, PDF e copertina secondo le specifiche KDP vigenti selezionate dall'operatore.
4. Verifica dimensioni pagina, margini, bleed, font incorporati, immagini, pagine bianche e coerenza del sommario.
5. Verifica che copertina, dorso e retro corrispondano al numero di pagine e alle specifiche cartacee effettive.
6. Confronta metadati e testo finale con le informazioni approvate dall'autore.
7. Calcola SHA-256 degli artefatti e conserva il report di preflight.
8. Segnala separatamente errori bloccanti e warning.
9. Mostra il pacchetto all'autore e attendi approvazione esplicita.

## Dichiarazioni e diritti
Raccogli in modo tracciabile le informazioni richieste dal portale KDP su contenuti generati da AI e diritti. Non indovinare le risposte per conto dell'autore.

## Pubblicazione
Questa skill prepara il pacchetto e la checklist. La pubblicazione finale deve essere eseguita dall'autore o da un operatore autorizzato nel portale KDP. Non simulare un upload riuscito e non premere il comando di pubblicazione.
