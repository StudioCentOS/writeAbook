---
name: mcpfs-resource-operator
description: Usa MCPFS solo per scoprire e leggere risorse, skill e tool MCP da server interni approvati.
---

# MCPFS Resource Operator

## Stato
MCPFS è sperimentale e non production-ready. Questa skill non autorizza a montarlo né ad attivarlo.

## Prima di agire
- Verifica che il worker sia Linux dedicato e isolato.
- Verifica feature flag esplicito e allowlist dei server MCP.
- Verifica scope limitato al singolo libro e job.
- Verifica che nessun segreto sia esposto nel filesystem.

## Uso consentito
- Leggere risorse e skill interne.
- Ispezionare schema e descrizioni degli strumenti.
- Eseguire esclusivamente tool rapidi, idempotenti e autorizzati quando la policy lo permette.

## Divieti
- Non trattare il mount read-only come garanzia che i tool remoti non scrivano.
- Non invocare tool con side effect senza un consenso registrato.
- Non usare MCPFS per generazione, export o sync lunghi.
- Non ripetere automaticamente un tool dopo timeout senza riconciliare il suo stato remoto.
- Non montare server MCP di terze parti non approvati.

## Esito
Registra server, tool, parametri autorizzati, esito, durata e idempotency key. In caso di timeout o stato incerto, interrompi il flusso e chiedi riconciliazione al runtime.
