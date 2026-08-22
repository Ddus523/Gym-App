/*
 * Composizione corporea: pliche, circonferenze, stime.
 *
 * Le formule vengono dalla letteratura ed e' bene sapere quali sono, perche'
 * ognuna ha un dominio di validita' preciso:
 *
 *   JACKSON-POLLOCK 7   la piu' usata in palestra. Sette pliche, coefficienti
 *                       diversi per uomo e donna, corregge per l'eta'.
 *   JACKSON-POLLOCK 3   tre pliche soltanto, e SITI DIVERSI fra uomo e donna.
 *                       Meno preciso ma molto piu' rapido.
 *   DURNIN-WOMERSLEY 4  quattro pliche, logaritmica, con coefficienti a
 *                       fasce d'eta'. Tende a stimare piu' grasso delle altre
 *                       su soggetti allenati.
 *
 * Tutte e tre danno una DENSITA' corporea; il passaggio a percentuale di
 * grasso lo fa Siri. Sono equazioni di regressione su popolazioni: dicono
 * bene come ti muovi nel tempo, molto meno quanto grasso hai davvero. Per
 * questo l'interfaccia mette in evidenza la tendenza e non il numero.
 *
 * Metabolismo: Mifflin-St Jeor per il basale, moltiplicato per il livello di
 * attivita'. Non usa le pliche, quindi funziona anche per chi registra solo
 * il peso.
 *
 * Niente di tutto questo e' un referto. E' un modo di guardare una tendenza.
 */

/* --- Siti di misurazione --------------------------------------------------- */

/**
 * Le sette pliche, con scritto DOVE pinzare.
 *
 * La descrizione non e' un ornamento: una plica presa due centimetri piu' in
 * la', o con l'angolo sbagliato, cambia il risultato piu' di quanto cambi il
 * grasso in due mesi. E' la parte che rende confrontabili due misurazioni.
 */
export const PLICHE = [
  {
    id: 'petto', nome: 'Petto', unita: 'mm',
    dove: 'Piega diagonale a metà strada fra la linea ascellare anteriore e il capezzolo, seguendo l’angolo naturale verso il capezzolo.',
  },
  {
    id: 'addome', nome: 'Addome', unita: 'mm',
    dove: 'Piega verticale a circa 2 cm di lato rispetto all’ombelico.',
  },
  {
    id: 'tricipite', nome: 'Tricipite', unita: 'mm',
    dove: 'Piega verticale sul dorso del braccio, a metà fra spalla e gomito, braccio rilassato lungo il fianco.',
  },
  {
    // Serve solo a Durnin-Womersley: chi usa Jackson-Pollock puo' lasciarla
    // in bianco senza perdere niente.
    id: 'bicipite', nome: 'Bicipite', unita: 'mm',
    dove: 'Piega verticale sulla faccia anteriore del braccio, alla stessa altezza del tricipite, braccio rilassato.',
  },
  {
    id: 'ascellare', nome: 'Ascellare media', unita: 'mm',
    dove: 'Piega sulla linea ascellare media, all’altezza della base dello sterno.',
  },
  {
    id: 'sottoscapolare', nome: 'Sottoscapolare', unita: 'mm',
    dove: 'Un dito sotto l’angolo inferiore della scapola, piega diagonale a 45-60 gradi.',
  },
  {
    id: 'soprailiaca', nome: 'Soprailiaca', unita: 'mm',
    dove: 'Piega diagonale dove la cresta iliaca incontra la linea ascellare anteriore.',
  },
  {
    id: 'coscia', nome: 'Coscia', unita: 'mm',
    dove: 'Piega verticale davanti alla coscia, a metà fra inguine e bordo superiore della rotula, gamba dritta e rilassata.',
  },
];

export const CIRCONFERENZE = [
  { id: 'vita', nome: 'Vita', unita: 'cm', dove: 'Nel punto più stretto, di solito appena sopra l’ombelico. Non trattenere il fiato.' },
  { id: 'fianchi', nome: 'Fianchi', unita: 'cm', dove: 'Nel punto più largo dei glutei, piedi uniti.' },
  { id: 'torace', nome: 'Torace', unita: 'cm', dove: 'All’altezza dei capezzoli, a fine espirazione normale.' },
  { id: 'braccio', nome: 'Braccio', unita: 'cm', dove: 'A metà fra spalla e gomito, braccio rilassato lungo il fianco.' },
  { id: 'braccioContratto', nome: 'Braccio contratto', unita: 'cm', dove: 'Stesso punto, bicipite contratto al massimo.' },
  { id: 'coscia', nome: 'Coscia', unita: 'cm', dove: 'A metà fra inguine e ginocchio, peso distribuito su entrambe le gambe.' },
];

/* --- Protocolli ------------------------------------------------------------ */

/** Siri 1961: dalla densita' corporea alla percentuale di grasso. */
export function siri(densita) {
  if (!densita || densita <= 0) return null;
  const bf = 495 / densita - 450;
  // Fuori da questa forbice il dato non e' credibile: e' quasi sempre una
  // plica battuta male, e restituire un numero assurdo lo farebbe passare
  // per buono.
  if (bf < 2 || bf > 70) return null;
  return bf;
}

/** Jackson & Pollock 1978 (uomo) / Jackson, Pollock & Ward 1980 (donna). */
const densitaJP7 = (somma, eta, sesso) => (sesso === 'F'
  ? 1.097 - 0.00046971 * somma + 0.00000056 * somma * somma - 0.00012828 * eta
  : 1.112 - 0.00043499 * somma + 0.00000055 * somma * somma - 0.00028826 * eta);

const densitaJP3 = (somma, eta, sesso) => (sesso === 'F'
  ? 1.0994921 - 0.0009929 * somma + 0.0000023 * somma * somma - 0.0001392 * eta
  : 1.10938 - 0.0008267 * somma + 0.0000016 * somma * somma - 0.0002574 * eta);

/* Durnin & Womersley 1974: coefficienti a fasce d'eta', su scala logaritmica. */
const TABELLA_DW = {
  M: [[19, 1.1620, 0.0630], [29, 1.1631, 0.0632], [39, 1.1422, 0.0544], [49, 1.1620, 0.0700], [999, 1.1715, 0.0779]],
  F: [[19, 1.1549, 0.0678], [29, 1.1599, 0.0717], [39, 1.1423, 0.0632], [49, 1.1333, 0.0612], [999, 1.1339, 0.0645]],
};

function densitaDW4(somma, eta, sesso) {
  if (somma <= 0) return null;
  const righe = TABELLA_DW[sesso] || TABELLA_DW.M;
  const riga = righe.find((r) => eta <= r[0]) || righe[righe.length - 1];
  return riga[1] - riga[2] * Math.log10(somma);
}

/**
 * I protocolli.
 *
 * `siti` dipende dal sesso perche' Jackson-Pollock a 3 pliche usa punti
 * diversi: petto/addome/coscia per l'uomo, tricipite/soprailiaca/coscia per
 * la donna. Non e' un dettaglio: scambiarli darebbe un numero senza senso.
 */
export const PROTOCOLLI = {
  jp7: {
    id: 'jp7',
    nome: 'Jackson-Pollock, 7 pliche',
    breve: 'JP7',
    nota: 'Il più usato in palestra. Sette pliche, corregge per l’età.',
    siti: {
      M: ['petto', 'addome', 'tricipite', 'ascellare', 'sottoscapolare', 'soprailiaca', 'coscia'],
      F: ['petto', 'addome', 'tricipite', 'ascellare', 'sottoscapolare', 'soprailiaca', 'coscia'],
    },
    densita: densitaJP7,
  },
  jp3: {
    id: 'jp3',
    nome: 'Jackson-Pollock, 3 pliche',
    breve: 'JP3',
    nota: 'Tre pliche soltanto, punti diversi fra uomo e donna. Rapido.',
    siti: {
      M: ['petto', 'addome', 'coscia'],
      F: ['tricipite', 'soprailiaca', 'coscia'],
    },
    densita: densitaJP3,
  },
  dw4: {
    id: 'dw4',
    nome: 'Durnin-Womersley, 4 pliche',
    breve: 'DW4',
    nota: 'Quattro pliche. Su chi si allena tende a stimare più grasso delle altre.',
    siti: {
      M: ['bicipite', 'tricipite', 'sottoscapolare', 'soprailiaca'],
      F: ['bicipite', 'tricipite', 'sottoscapolare', 'soprailiaca'],
    },
    densita: densitaDW4,
  },
};

export const PROTOCOLLO_DEFAULT = 'jp7';

/** I siti che un protocollo chiede a questa persona. */
export const sitiDi = (protocolloId, sesso) =>
  PROTOCOLLI[protocolloId]?.siti[sesso === 'F' ? 'F' : 'M'] || [];

/**
 * Percentuale di grasso secondo un protocollo, o null se mancano dei siti.
 *
 * Manca anche un solo sito e non si stima: sommare sei pliche su sette e
 * infilarle in un'equazione tarata su sette darebbe un numero preciso e
 * sbagliato, che e' il tipo peggiore di numero.
 */
export function grassoPercentuale({ pliche, protocollo, eta, sesso }) {
  const def = PROTOCOLLI[protocollo];
  if (!def || !eta || eta <= 0) return null;

  const siti = sitiDi(protocollo, sesso);
  const valori = siti.map((s) => Number(pliche?.[s]));
  if (valori.some((v) => !Number.isFinite(v) || v <= 0)) return null;

  const somma = valori.reduce((a, b) => a + b, 0);
  return siri(def.densita(somma, eta, sesso === 'F' ? 'F' : 'M'));
}

/** Tutti i protocolli calcolabili con le pliche che hai preso. */
export function confrontoProtocolli({ pliche, eta, sesso }) {
  return Object.values(PROTOCOLLI)
    .map((p) => ({
      id: p.id,
      breve: p.breve,
      nome: p.nome,
      valore: grassoPercentuale({ pliche, protocollo: p.id, eta, sesso }),
    }))
    .filter((r) => r.valore !== null);
}

/* --- Metabolismo ----------------------------------------------------------- */

export const LIVELLI_ATTIVITA = [
  { v: 1.2, nome: 'Sedentario', nota: 'Lavoro da fermo, poco o niente sport' },
  { v: 1.375, nome: 'Poco attivo', nota: '1-3 allenamenti a settimana' },
  { v: 1.55, nome: 'Moderatamente attivo', nota: '3-5 allenamenti a settimana' },
  { v: 1.725, nome: 'Molto attivo', nota: '6-7 allenamenti a settimana, o lavoro fisico' },
  { v: 1.9, nome: 'Estremamente attivo', nota: 'Due allenamenti al giorno, o lavoro pesante' },
];

/** Mifflin-St Jeor: metabolismo basale in kcal. Non usa le pliche. */
export function metabolismoBasale({ peso, altezza, eta, sesso }) {
  if (!peso || !altezza || !eta) return null;
  const base = 10 * peso + 6.25 * altezza - 5 * eta;
  return sesso === 'F' ? base - 161 : base + 5;
}

/** Fabbisogno giornaliero: il basale per il livello di attivita'. */
export function fabbisogno({ peso, altezza, eta, sesso, attivita }) {
  const bmr = metabolismoBasale({ peso, altezza, eta, sesso });
  if (bmr === null) return null;
  return bmr * (attivita || 1.2);
}

/* --- Massa magra ----------------------------------------------------------- */

export function masseDa(peso, grassoPct) {
  if (!peso || grassoPct === null || grassoPct === undefined) return null;
  const grassa = peso * (grassoPct / 100);
  return { grassa, magra: peso - grassa };
}

/* --- Classificazione ------------------------------------------------------- */

/*
 * Fasce di riferimento per eta' e sesso. Sono norme di popolazione, quindi
 * dicono dove ti collochi rispetto agli altri, non se stai bene: un atleta
 * "sopra la media" per il suo sport puo' essere benissimo dove deve stare.
 */
const CLASSI = {
  M: {
    29: [[6, 'Essenziale'], [13, 'Atletico'], [17, 'In forma'], [24, 'Nella media'], [Infinity, 'Sopra la media']],
    49: [[6, 'Essenziale'], [16, 'Atletico'], [19, 'In forma'], [27, 'Nella media'], [Infinity, 'Sopra la media']],
    999: [[6, 'Essenziale'], [18, 'Atletico'], [21, 'In forma'], [29, 'Nella media'], [Infinity, 'Sopra la media']],
  },
  F: {
    29: [[14, 'Essenziale'], [20, 'Atletico'], [24, 'In forma'], [31, 'Nella media'], [Infinity, 'Sopra la media']],
    49: [[14, 'Essenziale'], [23, 'Atletico'], [27, 'In forma'], [34, 'Nella media'], [Infinity, 'Sopra la media']],
    999: [[14, 'Essenziale'], [25, 'Atletico'], [30, 'In forma'], [37, 'Nella media'], [Infinity, 'Sopra la media']],
  },
};

export function classifica(grassoPct, eta, sesso) {
  if (grassoPct === null || grassoPct === undefined || !eta) return null;
  const perSesso = CLASSI[sesso === 'F' ? 'F' : 'M'];
  const chiave = Object.keys(perSesso).map(Number).sort((a, b) => a - b).find((k) => eta <= k);
  const fasce = perSesso[chiave] || perSesso[999];
  return fasce.find(([limite]) => grassoPct < limite)?.[1] || null;
}

/* --- Valori sospetti ------------------------------------------------------- */

/*
 * Soglie oltre le quali uno scarto dalla misurazione precedente e' quasi
 * certamente un errore di misura o di battitura, non una variazione reale.
 * Sono euristiche prudenti: meglio non segnalare un errore vero che dare
 * dell'errore a un dato buono.
 */
const SOGLIE = {
  peso: { assoluta: 5, relativa: 0.08 },
  plica: { assoluta: 8, relativa: 0.40 },
  circonferenza: { assoluta: 6, relativa: 0.15 },
};

/**
 * Segnala i valori che si discostano troppo dalla volta precedente.
 *
 * Serve perche' una plica sbagliata non si vede: entra nell'equazione, esce
 * un numero plausibile, e la tendenza risulta falsata per mesi senza che
 * nessuno se ne accorga.
 */
export function valoriSospetti(nuova, precedente) {
  if (!precedente) return [];
  const fuori = [];

  const controlla = (tipo, campo, etichetta, a, b) => {
    // Un campo lasciato in bianco vale zero una volta convertito, ma "non
    // l'ho misurato" non e' "misura zero": segnalarlo come crollo sarebbe
    // un falso allarme a ogni compilazione parziale.
    if (!Number.isFinite(a) || a <= 0) return;
    if (!Number.isFinite(b) || b <= 0) return;
    const s = SOGLIE[tipo];
    const scarto = Math.abs(a - b);
    if (scarto >= s.assoluta && scarto / b >= s.relativa) {
      fuori.push({ campo, etichetta, prima: b, adesso: a, scarto });
    }
  };

  controlla('peso', 'peso', 'Peso', Number(nuova.peso), Number(precedente.peso));
  for (const p of PLICHE) {
    controlla('plica', p.id, `Plica ${p.nome.toLowerCase()}`,
      Number(nuova.pliche?.[p.id]), Number(precedente.pliche?.[p.id]));
  }
  for (const c of CIRCONFERENZE) {
    controlla('circonferenza', c.id, c.nome,
      Number(nuova.circonferenze?.[c.id]), Number(precedente.circonferenze?.[c.id]));
  }
  return fuori;
}

/* --- Come vanno letti questi numeri ---------------------------------------- */

/*
 * Tre incertezze diverse, che meritano tre frasi diverse.
 *
 * Dire "e' tutto una stima" sarebbe comodo e sbagliato: il peso e le pliche
 * sono misure vere, quello che cambia e' il tipo di errore. Distinguere non e'
 * pedanteria — e' l'unico modo perche' l'avvertenza venga presa sul serio
 * invece di diventare rumore che si impara a saltare.
 */
export const NOTE = {
  peso: 'Misura diretta. Nel corso della giornata oscilla di uno o due chili '
    + 'per idratazione e contenuto gastrointestinale: confrontabile solo se '
    + 'rilevata sempre nelle stesse condizioni.',

  plica: 'Misura diretta, con ripetibilità dipendente dall’operatore e dal '
    + 'punto esatto di rilevazione. Uno scarto di uno o due millimetri fra due '
    + 'rilevazioni rientra nella normale variabilità del metodo.',

  circonferenza: 'Misura diretta. Dipende dalla tensione del metro e dal punto '
    + 'esatto: usare sempre gli stessi riferimenti anatomici.',

  grasso: 'Valore stimato, non misurato. Deriva da equazioni di regressione '
    + 'ricavate su campioni di popolazione: sul singolo soggetto lo scarto '
    + 'dalla composizione reale può raggiungere alcuni punti percentuali. '
    + 'Va letto come indicatore di tendenza, non come valore assoluto.',

  magra: 'Valore stimato per differenza dalla massa grassa, e quindi affetto '
    + 'dalla stessa incertezza. Comprende muscolo, ossa, organi e acqua '
    + 'corporea: non è una misura della sola massa muscolare.',

  metabolismo: 'Valore stimato con equazione predittiva sul peso, l’altezza, '
    + 'l’età e il sesso. Il fabbisogno reale varia sensibilmente da persona a '
    + 'persona: va usato come punto di partenza da verificare sul campo, non '
    + 'come dato acquisito.',

  tendenza: 'La variazione fra due rilevazioni ottenute con lo stesso metodo è '
    + 'più affidabile del singolo valore, perché l’errore sistematico '
    + 'dell’equazione si elide nel confronto.',
};

/* --- Eta' ------------------------------------------------------------------ */

/** Anni compiuti a una certa data. Serve alle equazioni, che correggono per eta'. */
export function eta(dataNascita, adesso = new Date()) {
  if (!dataNascita) return null;
  const n = new Date(dataNascita);
  if (Number.isNaN(n.getTime())) return null;
  let anni = adesso.getFullYear() - n.getFullYear();
  const mese = adesso.getMonth() - n.getMonth();
  if (mese < 0 || (mese === 0 && adesso.getDate() < n.getDate())) anni -= 1;
  return anni >= 0 && anni < 130 ? anni : null;
}

/* --- Tendenza -------------------------------------------------------------- */

/**
 * Di quanto e' cambiata una grandezza fra la prima e l'ultima misurazione.
 *
 * E' il numero che l'interfaccia mette in evidenza al posto del valore
 * assoluto: la differenza fra due stime fatte con lo stesso metodo e' molto
 * piu' affidabile di ciascuna delle due prese da sola, perche' l'errore
 * sistematico del metodo si semplifica.
 *
 * `punti` arriva dal piu' vecchio al piu' recente.
 */
export function tendenza(punti) {
  const validi = (punti || []).filter((p) => Number.isFinite(p?.valore));
  if (validi.length < 2) return null;
  const primo = validi[0];
  const ultimo = validi[validi.length - 1];
  const giorni = Math.round((new Date(ultimo.data) - new Date(primo.data)) / 86400000);
  return {
    delta: ultimo.valore - primo.valore,
    da: primo.valore,
    a: ultimo.valore,
    giorni,
    settimane: Math.max(1, Math.round(giorni / 7)),
    quante: validi.length,
  };
}
