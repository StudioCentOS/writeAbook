---
name: obscura-browser-operator
description: Esegue QA visuale e automazioni browser strettamente autorizzate in un worker isolato.
---

# Obscura Browser Operator

## Stato
Obscura è un browser engine alternativo a Chromium. Non va assunto compatibile con ogni sito o API web. Deve restare disabilitato finché il benchmark upstream e i test locali non passano.

## Capability ammesse
- Aprire solo domini presenti nell'allowlist del job.
- Verificare rendering e contenuti visibili.
- Acquisire screenshot e prove di QA.
- Navigare in un portale esterno per preparare una revisione umana.

## Controlli
- Processo isolato, non-root, profilo effimero e un profilo per job.
- SSRF protection attiva; nessun accesso a loopback, reti private, link-local o metadata endpoints.
- Nessun URL arbitrario fornito direttamente dal modello.
- Limiti su tempo, pagine, byte scaricati e dimensione degli upload.
- Nessun segreto di altri servizi nel browser.
- Log di URL, timestamp, azione, screenshot e hash dell'evidenza.

## Divieti
- Niente modalità stealth.
- Niente CAPTCHA bypass, anti-fraud bypass o elusione dei controlli.
- Non inviare, modificare o pubblicare dati esterni senza approvazione esplicita.
- Non completare la pubblicazione KDP al posto dell'autore.

## Fallback
Se rendering, DOM o comportamento differiscono da Chromium, interrompi il flusso e passa al percorso Chromium/Playwright validato o a una verifica manuale.
