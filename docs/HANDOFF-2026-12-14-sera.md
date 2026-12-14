# Handoff 14/12 sera — regole Firestore a cavallo del limite di 1000 espressioni

## Cosa è successo
Il commit dei fumetti (`d1e94f1`) ha regalato alle regole un payload di libro troppo
pesante: l'approvazione morale e il blocco dei tavole non passavano più. La causa è il
limite della piattaforma di 1000 espressioni valutate per richiesta. Sopra quel numero
Firestore risponde `PERMISSION_DENIED` anche ai dati buoni e non distingue un rifiuto vero
da un rifiuto per limite.

Le regole sono state rifatte: la forma del libro è difesa da `hasAll` più `hasOnly` (due
chiamate) e i valori controllati sono solo quelli che finiscono nella stampa (identità,
numeri, liste, `workType`, `comicSpec`). Le lunghezze dei testi restano al client, che le
tronca già.

## Prova delle regole (quella che conta)
`scripts/prova-regole-sdk.mjs` prova il percorso vero: usa le funzioni di scrittura
dell'app (`lib/firebase.ts`) contro il progetto `studiocentos-holding`, database
`(default)`.

```
PROVA_PASSWORD=<a caso> bun scripts/prova-regole-sdk.mjs
```

Ultimo giro: **28 controlli su 28 superati**: tavolo fumetto con tre palloncini,
didascalia, effetto sonoro, pagine, fonti, messaggi, isolamento fra utenti e i rifiuti
attesi (libro senza `comicSpec`, email altrui, chiave inventata, dpi impossibile, ordine
fuori limite, categoria inesistente). A fine giro i due firmatari di prova si cancellano
da soli, il progetto non accumula utenti vuoti. La password sta solo nell'ambiente.

## Prova ritirata (non rifarla)
`scripts/prova-regole.mjs` e `scripts/prova-regole-ruleset.mjs` sono tolti dal repository.
Usavano l'API `rulesets/:test` senza toccare il database, ma quella API aggiunge un campo
in più a `request.resource.data`. La prova lo dimostra: un documento con la sola chiave
consentita fallisce lo stesso. Con quel campo in più nessuna regola scritta per le
richieste vere può passare, quindi la prova dava risultati falsi. La strada è il probe
con l'SDK, che scrive e rilegge davvero.

## Stato della pubblicazione
Regole pubblicate a mano sul database che l'app usa (il deploy automatico è spento):

- `studiocentos-holding`, database `(default)`: release `cloud.firestore/(default)`,
  ruleset `ff90c17d` (byte identici a `firestore.rules` del repo), verificato con il
  probe SDK **dopo** la pubblicazione e di nuovo dopo il push: 28 controlli su 28.
- `gen-lang-client-0085047180`, database `(default)`: nessuna regola pubblicata e nessuna
  lettura o scrittura possibile. Se l'app ripartisse da quel database morirebbe sola.

In questo commit anche il redirezionamento dell'app verso la holding: `.firebaserc`,
`firebase.json`, `firebase-applet-config.json`, `lib/firebase.ts` (database `(default)`) e
il job `deploy-firestore-rules` della CI (progetto `studiocentos-holding`).

Il job della CI però **non pubblica niente**: manca il secret
`FIREBASE_SERVICE_ACCOUNT` e il job stampa «skipping automatic Firestore rules
deployment». Le regole su Firebase le pubblica `firebase deploy` a mano fino a quando
il secret non esiste.

## Prossimo giro
1. Dopo un push la CI **non** pubblica le regole: va rilanciato a mano
   `bunx firebase deploy --only firestore:rules --project studiocentos-holding`, e poi
   il probe `bun scripts/prova-regole-sdk.mjs` deve dare 28 su 28.
2. Il login Google in produzione: il dominio `writebook.studiocentos.com` ora è fra i
   domini autorizzati del progetto e la home risponde 200. Resta la prova con un accesso
   vero (handoff del mattino, `docs/HANDOFF-2026-12-14.md`).
3. Chi riparte dai fumetti: la prova delle regole è `scripts/prova-regole-sdk.mjs`, non il
   simulatore.