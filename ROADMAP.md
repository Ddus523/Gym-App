# Roadmap

Stato del lavoro concordato. Le fasi sono ordinate perché ognuna poggia sulla
precedente: le tecniche di intensità hanno bisogno del modello dati nuovo, che
a sua volta ha bisogno che il salvataggio dei carichi sia corretto.

Legenda: ☐ da fare · ◐ in corso · ☑ fatto

**Fasi 1-6 completate.**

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

## Fase 5 — Periodizzazione  ☑ COMPLETATA

- ☑ **Conto alla rovescia regolabile.** Cursore 0-30 s nelle impostazioni: un
  bip al secondo negli ultimi N secondi, poi il segnale di fine.
- ☑ **Gruppi di schede** (mesocicli). Un gruppo raccoglie gli allenamenti di
  un periodo, mostra a che settimana sei, quando hai fatto ciascuna scheda
  l'ultima volta e quale tocca adesso.
- ☑ **Lavoro precedente come suggerimento.** Il carico dell'ultima volta
  compare in grigio nel campo: confermando la serie viene preso, digitando lo
  si sostituisce. Cerca prima nella stessa scheda, poi in tutto lo storico.
- ☑ **Progressione**, scegliendo per esercizio fra percentuale a tempo e
  doppia progressione. Il default sta sul gruppo.
- ☑ **Settimana di scarico** con due tagli regolabili a cursore, uno sulle
  serie e uno sul carico.
- ☑ **Arrotondamento per attrezzo**: bilanciere 2,5 kg, manubri 2 kg,
  macchine 5 kg, kettlebell 4 kg. Senza, la percentuale produrrebbe pesi che
  in palestra non si possono caricare.

### Riferimenti consultati

Frequenza e entita' dello scarico, e i due modelli di progressione, vengono
da queste fonti:

- Deloading: [PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10809978/) ·
  [survey](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10948666/) ·
  [Legion](https://legionathletics.com/deload-week/)
- Progressive overload: [BarBend](https://barbend.com/progressive-overload/) ·
  [doppia progressione](https://legionathletics.com/double-progression/)
- Incrementi reali dei dischi:
  [microloading](https://www.tworepcave.com/17105/barbell-micro-weight-plate-solutions/)

## Fase 6 — Esercizi personalizzati, filtri multipli, ordine  ☑ COMPLETATA

- ☑ **Esercizi personalizzati** per quello che il catalogo non ha: nome, zona,
  attrezzo, muscolo e note. Vivono insieme agli allenamenti, quindi finiscono
  nel backup, e compaiono nel catalogo insieme agli altri. Si creano dalla
  schermata Esercizi e dall'editor della scheda.
- ☑ **Filtri a selezione multipla** su zona, attrezzo e muscolo: OR dentro lo
  stesso filtro, AND fra filtri diversi. Pannello a spunte con i conteggi che
  tengono conto degli altri filtri gia' attivi.
- ☑ **Ordine delle schede nel gruppo** con le frecce, e la rotazione lo segue:
  dopo B tocca C.

### Bug corretti strada facendo

- Il backup **non salvava i gruppi**: erano stati aggiunti nella fase 5 senza
  aggiornare l'esportazione. Un backup fatto dopo quella pubblicazione avrebbe
  perso i mesocicli con le loro impostazioni di progressione. Ora esporta e
  reimporta gruppi ed esercizi personalizzati, e i backup vecchi restano
  leggibili.
- `Node.append(null)` non ignora il valore: stampa la stringa "null" in
  pagina. Comparve sotto il titolo degli esercizi personalizzati. Aggiunto un
  helper che salta i figli vuoti.
