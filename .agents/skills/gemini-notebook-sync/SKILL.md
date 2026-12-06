---
name: gemini-notebook-sync
description: Sincronizza copie selezionate del libro con Gemini Notebook mantenendo Firestore come fonte canonica.
---

# Gemini Notebook Sync

## Principio
Firestore è la fonte di verità. Gemini Notebook è una copia di lavoro per ricerca, sintesi e studio.

## Prima della sincronizzazione
- Conferma l'identità Firebase e l'accesso al libro.
- Verifica che il token Google appartenga all'account collegato dall'autore.
- Mostra all'autore notebook di destinazione e categorie di fonti da sincronizzare.
- Non includere contenuti esclusi, privati o non autorizzati.

## Requisiti di riconciliazione
Ogni fonte deve avere ID interno stabile, remote source ID, hash SHA-256, versione sorgente, stato di elaborazione e ultimo esito.
- Uguale ID e uguale hash: nessuna azione.
- ID esistente e hash diverso: aggiornamento solo se supportato e consentito, altrimenti nuova versione con audit.
- Nessun ID remoto: crea una fonte e salva immediatamente l'ID restituito.
- Fonte rimossa dal libro: non cancellare quella remota senza conferma.

## Retry
Usa idempotency key persistenti. Dopo timeout, controlla notebook e fonte remota prima di riprovare. Non basarti solo su `displayName`.

## Limite
Se l'implementazione attiva non dispone di mapping stabile e stato persistente, presenta la sync come importazione incrementale limitata. Non dichiararla riconciliazione completa.
