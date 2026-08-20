/*
 * Novita' delle versioni, scritte per essere lette da chiunque.
 *
 * Niente gergo tecnico: chi legge vuole sapere cosa cambia per lui quando
 * si allena, non quale funzione e' stata riscritta. La prima voce della
 * lista e' la versione corrente ed e' quella che viene mostrata nel riquadro
 * dopo un aggiornamento.
 */

export const VERSIONE = '1.7.1';

export const NOVITA = [
  {
    versione: '1.7.1',
    data: '2026-08-19',
    titolo: 'Correzioni nelle impostazioni',
    voci: [
      'Risolto il blocco su telefono: toccando «Cancella tutti i dati» la richiesta di conferma poteva finire sotto la barra del browser, lasciando la schermata ferma e i dati intatti.',
      'Nelle impostazioni c\'è il tasto Indietro: prima si poteva uscire solo toccando una delle sezioni in basso.',
      'Tutte le finestre di conferma ora si adattano allo spazio davvero visibile dello schermo.',
    ],
  },
  {
    versione: '1.7.0',
    data: '2026-08-19',
    titolo: 'Guida iniziale e riordino col dito',
    voci: [
      'Chi apre l\'app per la prima volta trova una guida che spiega le sezioni, come creare una scheda, i gruppi, il timer e i backup. Si può saltare, e si rivede quando vuoi dalle impostazioni.',
      'Puoi riordinare trascinando: tieni premuto su una riga oppure usa la maniglia a sinistra. Funziona con gli allenamenti dentro un gruppo, con gli esercizi di una scheda e con quelli dentro una superserie.',
      'Le frecce su e giù restano dove erano, per chi le preferisce.',
    ],
  },
  {
    versione: '1.6.1',
    data: '2026-08-19',
    titolo: 'Le schede importate non spariscono più',
    voci: [
      'Importando un backup su un altro dispositivo, le schede dentro un gruppo ora si vedono anche nella sezione Schede e non solo in Allena.',
      'Se una scheda punta a un gruppo che non esiste più, viene rimessa fra quelle senza gruppo invece di diventare invisibile.',
    ],
  },
  {
    versione: '1.6.0',
    data: '2026-08-18',
    titolo: 'Meno cose da scrivere in palestra',
    voci: [
      'Le serie partono già compilate con i pesi e le ripetizioni dell\'ultima volta: correggi solo quello che cambia.',
      'Scrivendo il peso nella prima serie, le altre si riempiono da sole. Restano modificabili una per una.',
      'Le ripetizioni si scelgono da un elenco che parte dal tuo obiettivo, senza aprire la tastiera.',
      'Due tempi di recupero per ogni esercizio: uno tra le serie e uno prima di passare al successivo.',
      'La settimana del ciclo si vede anche aprendo la scheda e durante l\'allenamento.',
      'Nelle impostazioni trovi il numero di versione e questo riepilogo.',
    ],
  },
  {
    versione: '1.5.0',
    data: '2026-08-18',
    titolo: 'Esercizi tuoi e filtri più liberi',
    voci: [
      'Puoi creare esercizi che nel catalogo non ci sono, dal catalogo stesso o mentre componi una scheda.',
      'I filtri accettano più scelte insieme: per esempio manubri e cavi contemporaneamente.',
      'Dentro un gruppo puoi spostare gli allenamenti su e giù, e l\'ordine decide quale ti viene proposto.',
    ],
  },
  {
    versione: '1.4.0',
    data: '2026-08-18',
    titolo: 'Periodizzazione',
    voci: [
      'I gruppi raccolgono gli allenamenti di un periodo e ti dicono a che settimana sei.',
      'Il carico sale da solo secondo la progressione che scegli, arrotondato ai dischi che esistono davvero.',
      'La settimana di scarico riduce serie e carichi di quanto decidi tu.',
      'Il timer avvisa con un bip negli ultimi secondi, e scegli tu da quanti.',
    ],
  },
  {
    versione: '1.3.0',
    data: '2026-08-17',
    titolo: 'Tecniche di intensità',
    voci: [
      'Superserie, triset e circuiti: gli esercizi si legano e si registrano giro per giro.',
      'Drop set, rest-pause e cluster aprono le righe per i cali e le riprese.',
      'I nomi degli esercizi sono in italiano, ma la ricerca funziona anche in inglese.',
    ],
  },
];

export const novitaDi = (v) => NOVITA.find((n) => n.versione === v) || NOVITA[0];
