# Design di writebook

## Design Read

Reading this as: app dell'autore per autori non tecnici, in linguaggio editoriale cartaceo caldo, dial ENERGY 1 / RHYTHM 1 / MOTION 1.

La direzione esiste già nel codice e in questo file la si registra. Pannelli avorio, serif da libro, un solo accento terracotta scuro. L'energia è calma di proposito: chi usa l'app racconta ricordi al microfono, spesso con il telefono, e non deve sentirsi davanti a uno strumento tecnico.

## Palette e ragioni

- Fondo pagina `#FAF9F5`, ragione: carta calda, meno abbagliante del bianco puro per letture lunghe.
- Inchiostro `#141413`, ragione: testo principale quasi nero per contrasto massimo AAA.
- Testo secondario `#4E4B45`, ragione: il vecchio grigio chiaro stava a 5,13:1, sotto AAA. Ora supera 8:1 su fondo pagina e bianco.
- Accento `#7E3A1B`, ragione: terracotta di marca scurita finché il rapporto non supera 7:1. Vale per stati selezionati, pulsanti primari e indicatori. La variante chiara `#E8A37C` si usa solo come testo sui pannelli scuri, dove la versione scura non si leggerebbe.
- Bordi essenziali `#767066`, ragione: i vecchi bordi color sabbia stavano a 1,3:1 e i controlli erano quasi invisibili senza mouse. Ora i confini che identificano un controllo superano 4,5:1. Restano chiari solo il binario decorativo della barra di avanzamento e lo sfondo del pulsante disabilitato.
- Verdi e rossi di stato `#365314`, `#1F5130`, `#8F2D2D`, ragione: successo ed errore leggibili oltre 7:1 anche col solo testo, mai solo col colore.

## Tipografia e ragioni

- Cormorant Garamond per titoli e testi di lettura, ragione: è il carattere di un libro stampato, non di un pannello tecnico, ed è auto-ospitato in pesi statici distinti perché la build non dipenda da Google Fonts.
- Plus Jakarta Sans per l'interfaccia, ragione: forme aperte e leggibili a corpo piccolo su telefono.
- JetBrains Mono solo per indirizzi, nomi strumento ed etichette tecniche minuscole, ragione: distingue il dato copiabile dal testo dell'autore senza trasformare la pagina in un terminale.

## Movimento e ritmo

- Dials dichiarati: ENERGY 1, RHYTHM 1, MOTION 1. Transizioni brevi di stato dei pannelli, nessun effetto decorativo continuo.
- Con `prefers-reduced-motion: reduce` animazioni e scorrimento morbido si spengono in globale.
- La griglia uniforme delle schede strumento ha una ragione: ogni strumento sta allo stesso livello e porta allo stesso tipo di azione, aprire il pannello giusto. La variazione è data dalla checklist in testa (una riga sola, formato diverso) e dalla sezione assistenti a tutta larghezza in fondo.
- La freccia sui pulsanti che cambiano scheda ha una ragione: segnala «vai a un altro pannello», mentre i pulsanti senza freccia eseguono l'azione sul posto.
- La scintilla (icona Sparkles) è riservata alle funzioni automatiche e all'assistente, ragione: è il segno ripetuto di «il programma lavora per te», non decorazione generale.
- Il capolettera decorativo e il segno a spiga restano il motivo identitario editoriale: richiamano la pagina stampata.

## Regole operative già in codice

- Nessuna schermata mostra sigle tecniche senza spiegarle in parole semplici prima.
- Nessuno strumento pubblica o cambia capitoli approvati senza conferma dell'autore.
- Le pagine del fumetto vivono in IndexedDB e mai in Firestore, come impone `.teamswarm/progetto.md`.
