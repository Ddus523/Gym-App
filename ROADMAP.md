# Roadmap

Stato del lavoro concordato. Le fasi sono ordinate perché ognuna poggia sulla
precedente: le tecniche di intensità hanno bisogno del modello dati nuovo, che
a sua volta ha bisogno che il salvataggio dei carichi sia corretto.

Legenda: ☐ da fare · ◐ in corso · ☑ fatto

**Tutte e quattro le fasi sono completate.**

---

## Fase 1 — Correzioni e statistiche  ☑ COMPLETATA

Indipendente dalle altre, valore immediato.

- ☑ **Bug della virgola decimale.** I campi peso sono `type="number"`: con la
  tastiera italiana `22,5` viene letto come stringa vuota, e digitato carattere
  per carattere diventa `5`. I decimali non arrivavano mai al salvataggio.
  Passaggio a `type="text"` + `inputmode="decimal"`, con parsing che accetta
  virgola e punto.
- ☑ **Progressione del carico.** Grafico della serie migliore nel tempo, nella
  scheda di ogni esercizio.
- ☑ **Record personali.** Sezione nelle statistiche con i massimali per
  esercizio.
- ☑ **Suono del timer.** Bip sintetizzati con Web Audio (nessun file audio),
  tre bip sugli ultimi secondi e uno lungo alla fine. Interruttore nelle
  impostazioni.

## Fase 2 — Modello dati  ☑ COMPLETATA

- ☑ **Modalità di misurazione per esercizio**, a scelta fra: peso × ripetizioni,
  solo ripetizioni, secondi, secondi + peso.
- ☑ **Cronometro** per gli esercizi a tempo.
- ☑ **Migrazione schema v1 → v2** senza perdere schede e allenamenti già
  inseriti.
- ☑ **Archiviazione schede** con ripristino, per la periodizzazione dei
  mesocicli.
- ☑ **Duplicazione schede**, per partire dal mesociclo precedente.
- ☑ **Statistiche riviste** per tenere conto di ripetizioni e secondi, non solo
  dei chili.

## Fase 3 — Tecniche di intensità  ☑ COMPLETATA

Guidate davvero durante l'allenamento, non solo etichette.

- ☑ **Strutturali** (legano più esercizi): superserie, triset, serie giganti,
  circuiti a più giri. Registrazione giro per giro.
- ☑ **Intra-esercizio**: drop set, rest-pause, cluster set, piramidale
  crescente e decrescente, back-off set. Sotto-righe dedicate durante la
  registrazione.
- ☑ **Annotazioni**: tempo di esecuzione (3-0-1-0), isometrie e fermi, AMRAP,
  serie di riscaldamento escluse dal volume.

## Fase 4 — Nomi in italiano  ☑ COMPLETATA

Registro «italiano da palestra»: si traduce tutto tranne gli anglicismi che in
sala si usano davvero (squat, curl, panca piana, lat machine, leg press).

- ☑ **Glossario** di circa 400 termini, sufficiente a coprire il 97% del testo
  dei nomi.
- ☑ **Regole di riordino.** In italiano l'attrezzo va in fondo: *distensioni su
  panca con bilanciere*, non *bilanciere panca distensioni*.
- ☑ **Revisione a campione** sui casi più frequenti.
- ☑ **Ricerca bilingue**: «panca» e «bench» devono trovare le stesse cose.

---

## Decisioni prese

- I nomi restano ricercabili anche in inglese: le schede e i video in giro sono
  quasi tutti in inglese, e perdere quell'aggancio sarebbe un passo indietro.
- Il suono usa Web Audio invece di file audio: zero peso aggiunto e funziona
  offline. Su iPhone l'audio va sbloccato al primo tocco (gestito), ma
  l'interruttore silenzioso del telefono lo zittisce comunque: è una
  limitazione di sistema, non aggirabile. La vibrazione non è disponibile su
  Safari iOS.
- Prima di ogni migrazione di schema conviene esportare un backup dalle
  impostazioni.
