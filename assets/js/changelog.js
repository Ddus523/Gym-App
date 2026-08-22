/*
 * Novita' delle versioni, scritte per essere lette da chiunque.
 *
 * Niente gergo tecnico: chi legge vuole sapere cosa cambia per lui quando
 * si allena, non quale funzione e' stata riscritta. La prima voce della
 * lista e' la versione corrente ed e' quella che viene mostrata nel riquadro
 * dopo un aggiornamento.
 */

export const VERSIONE = '2.4.0';

export const NOVITA = [
  {
    versione: '2.4.0',
    data: '2026-08-22',
    titolo: 'Modalità allenatore: i tuoi atleti',
    voci: [
      'Se alleni altre persone, nelle impostazioni c\'è un interruttore che aggiunge la sezione «Atleti» in alto. Se non alleni nessuno lasciala spenta: non cambia niente e non ti perdi niente.',
      'L\'elenco è ordinato per bisogno e non per nome: in cima chi non ti ha ancora mandato i dati, poi chi non si allena da troppo, poi chi sta finendo il blocco e va riprogrammato.',
      'Un atleta si aggiunge importando il backup che ti ha mandato, oppure creandolo da zero se è un cliente nuovo. In entrambi i casi puoi dargli un alias, che serve quando due persone si chiamano uguale.',
      'I loro dati stanno in un archivio separato dal tuo, su questo dispositivo, e non toccano le tue schede. Un atleta con due mesi di storico occupa quasi cento kilobyte: con venti atleti lo spazio normale del browser non sarebbe bastato.',
    ],
  },
  {
    versione: '2.3.0',
    data: '2026-08-22',
    titolo: 'Ricevere la programmazione dal tuo allenatore',
    voci: [
      'Se ti alleni con un allenatore che usa Palestra, può prepararti un mesociclo intero e mandartelo come file. Lo importi dalle impostazioni, dallo stesso pulsante del backup: l\'app capisce da sola di che file si tratta.',
      'Prima di confermare vedi esattamente cosa succede: quali schede ricevi, quali misurazioni si aggiungono, e quali delle tue schede attuali finiscono in archivio. Restano consultabili e riattivabili quando vuoi.',
      'I tuoi allenamenti registrati non vengono toccati da niente: il file dell\'allenatore non li contiene nemmeno, quindi non può sovrascriverli.',
      'Le settimane del blocco nuovo ripartono dal giorno in cui lo ricevi.',
      'Se hai cambiato idea puoi annullare l\'importazione e tornare a com\'era: le schede archiviate tornano attive e quelle nuove spariscono. Si può fare finché non registri il primo allenamento con la programmazione nuova.',
    ],
  },
  {
    versione: '2.2.0',
    data: '2026-08-22',
    titolo: 'La schermata di oggi',
    voci: [
      'L\'app si apre su Allena e non più sul catalogo: la prima cosa che vedi è quale allenamento tocca adesso, col nome della tua scheda e il tasto per iniziarlo.',
      'Sotto, i prossimi in rotazione: sai dove stai andando, non solo cosa fai oggi.',
      'Una barra ti dice a che punto sei del blocco — settimana 3 di 5 — e quando arriva lo scarico, con la settimana di scarico segnata a parte.',
      'Il peso si registra da lì, in due tocchi, con la data di oggi. Se ti pesi due volte nello stesso giorno corregge invece di aggiungere una riga.',
      'E ti dice come si è mosso il peso da quando è iniziato il mesociclo in corso, non da sempre: quando la programmazione cambia obiettivo ogni due mesi, è quello il confronto che conta.',
      'Un riquadro con gli allenamenti della settimana, il volume e il grafico delle ultime otto.',
    ],
  },
  {
    versione: '2.1.0',
    data: '2026-08-22',
    titolo: 'Come leggere i numeri, e come installare l\'app',
    voci: [
      'Ogni dato della sezione Corpo si porta dietro la sua avvertenza. Peso e pliche sono misure vere, ma con margini noti: il peso oscilla di un chilo o due nella giornata, le pliche dipendono da chi le prende. Massa grassa, massa magra e fabbisogno sono invece stime da equazioni: vanno lette come tendenza, non come valore assoluto.',
      'I valori stimati sono contrassegnati, così si distinguono a colpo d\'occhio da quelli misurati.',
      'Chiarito che la massa magra non è la massa muscolare: comprende anche ossa, organi e acqua corporea.',
      'Nelle impostazioni c\'è la guida per installare Palestra sul telefono o sul computer, con le istruzioni per Safari, Chrome, Brave, Edge, Opera e Firefox. Dove il browser lo permette c\'è direttamente il pulsante.',
      'Installarla non serve solo alla comodità: i browser cancellano molto più volentieri i dati di una scheda che quelli di un\'app installata.',
    ],
  },
  {
    versione: '2.0.0',
    data: '2026-08-22',
    titolo: 'La sezione del corpo',
    voci: [
      'Dentro Statistiche c\'è una seconda linguetta, Corpo: peso, pliche e circonferenze nel tempo.',
      'Tre metodi per stimare la massa grassa dalle pliche (Jackson-Pollock a 7 e a 3, Durnin-Womersley a 4), con il confronto fra i tre sulla stessa misurazione. Ogni sito di misurazione si porta dietro la spiegazione di dove pinzare e come.',
      'Metabolismo basale e fabbisogno giornaliero, calcolati anche solo dal peso, senza bisogno delle pliche.',
      'In primo piano non c\'è la percentuale ma quanto è cambiata nel tempo: la differenza fra due misure fatte con lo stesso metodo è molto più affidabile di ciascuna presa da sola.',
      'Se un valore si discosta troppo dalla volta precedente, l\'app te lo segnala mentre lo scrivi: una plica battuta male non si vede, ma sballa la stima per mesi.',
      'Un promemoria ogni tanto per pesarti, con scritto quando conviene farlo — la mattina, dopo la prima minzione. Ogni quanto lo decidi tu nelle impostazioni, e si può spegnere.',
      'Nelle impostazioni c\'è il tuo profilo (sesso, data di nascita, altezza, quanto ti muovi): serve alle formule e resta su questo dispositivo come tutto il resto.',
    ],
  },
  {
    versione: '1.9.0',
    data: '2026-08-22',
    titolo: 'La progressione impara dai tuoi allenamenti',
    voci: [
      'Se manchi l\'obiettivo due volte di fila sullo stesso carico, quell\'esercizio scende del 10% da solo, senza aspettare la settimana di scarico. Appena il carico cambia il conto riparte. Si regola nelle impostazioni del gruppo, e la settimana di scarico programmata resta com\'era.',
      'Nuovo metodo Greyskull LP: porti l\'ultima serie a esaurimento e, se arrivi all\'obiettivo, il carico sale; se lo doppi, sale il doppio.',
      'Nuova progressione a ripetizioni per il corpo libero, dove non c\'è un peso da aggiungere: salgono le ripetizioni, poi le serie, e quando non ha più senso te lo dice.',
      'Puoi registrare lo sforzo percepito (RPE da 6 a 10) sull\'ultima serie di ogni esercizio. È spento finché non lo accendi dalle impostazioni, e non influenza né i carichi proposti né i massimali.',
      'Il carico che ti viene proposto adesso viene ricalcolato ogni volta dai tuoi allenamenti, invece di essere tenuto da parte. In pratica: se correggi una serie sbagliata di ieri, anche il suggerimento di domani si sistema da solo.',
    ],
  },
  {
    versione: '1.8.1',
    data: '2026-08-22',
    titolo: 'L\'avviso di aggiornamento ricompare',
    voci: [
      'L\'avviso «Nuova versione disponibile» non compariva più da qualche versione, soprattutto sull\'app aggiunta alla schermata Home: il sito si aggiornava lo stesso, ma senza dirtelo e senza proporti il backup. Ora torna a comparire.',
      'L\'app controlla se c\'è una versione nuova anche quando la riapri dopo giorni, invece di accorgersene solo per caso.',
    ],
  },
  {
    versione: '1.8.0',
    data: '2026-08-22',
    titolo: 'Otto migliorie per quando sei in palestra',
    voci: [
      'Lo schermo non si blocca più mentre ti alleni: niente più sblocca-e-ritrova-il-segno fra una serie e l\'altra. Si spegne da solo appena finisci, e si disattiva dalle impostazioni.',
      'Accanto al carico proposto c\'è scritto perché è quel numero: hai chiuso il range, è settimana di scarico, hai mancato l\'obiettivo. Il calcolo c\'era già, mancava solo dirtelo.',
      'Quando batti il tuo carico record su un esercizio te lo dice subito, invece di fartelo scoprire dopo nelle statistiche.',
      'Per gli esercizi che si fanno un braccio o una gamba per volta, l\'app scrive anche quante ripetizioni sono per lato, e le fa salire di due in due così i due lati restano pari.',
      'Gli esercizi a corpo libero non chiedono più il peso: adesso l\'app li riconosce da sola, anche nelle schede che avevi già. Se su un esercizio avevi registrato un peso, resta com\'era.',
      'Sugli esercizi a tempo il timer va in conto alla rovescia dall\'obiettivo, con i bip verso la fine, invece di limitarsi a contare in avanti.',
      'Nel dettaglio di un esercizio c\'è la curva del massimale stimato nel tempo, con scritto da quale serie viene, e un calcolatore per una serie che non hai ancora fatto.',
      'Nei filtri non puoi più scegliere un attrezzo che non ha esercizi dietro: portava solo a una schermata vuota.',
    ],
  },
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
