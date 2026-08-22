/*
 * Progressione dei carichi e settimane di scarico.
 *
 * REGOLA DI FONDO: qui dentro non si memorizza niente. Il carico da proporre
 * viene sempre RICALCOLATO dallo storico, mai letto da un contatore salvato.
 * Costa qualche ciclo in piu' e ripaga subito: correggere una serie sbagliata
 * di ieri sistema da se' anche i suggerimenti di domani, e non esiste nessuno
 * stato che possa andare fuori sincrono con i fatti.
 *
 * Quattro modelli, scelti per esercizio:
 *
 *   PERCENTUALE   ogni N settimane il carico sale di una percentuale. E' la
 *                 programmazione a calendario: prevedibile, adatta ai
 *                 fondamentali. Il riferimento comune e' +2-3% a settimana,
 *                 e non si supera mai il +10%.
 *
 *   DOPPIA        niente calendario: si sale di un incremento solo quando
 *                 l'ultima volta si e' arrivati in cima al range di
 *                 ripetizioni su TUTTE le serie. Si adatta da solo, ed e'
 *                 piu' adatto ai complementari, dove un salto di peso pesa
 *                 molto in proporzione.
 *
 *   GREYSKULL     l'ultima serie si porta a esaurimento (AMRAP). Se arriva
 *                 all'obiettivo si sale di un incremento; se lo doppia, di
 *                 due. E' pensato per i fondamentali, dove un'ultima serie
 *                 spinta dice piu' di qualsiasi calendario.
 *
 *   RIPETIZIONI   per il corpo libero, dove non c'e' un carico da aggiungere:
 *                 salgono le ripetizioni, e oltre una soglia conviene
 *                 aggiungere una serie invece di continuare a salire.
 *
 * Il punto delicato e' l'arrotondamento. Una percentuale produce numeri che
 * in palestra non esistono: +2,5% su 60 kg fa 61,5 kg, e non c'e' modo di
 * caricarli. Il disco piu' piccolo standard e' 1,25 kg, quindi sul bilanciere
 * il salto minimo reale e' 2,5 kg. Ogni peso calcolato viene percio' portato
 * all'incremento vero dell'attrezzo.
 */

import { modo } from './modes.js';

/* --- Obiettivo di ripetizioni --------------------------------------------- */

/**
 * Legge l'obiettivo scritto in scheda: "8-12", "10", oppure niente.
 *
 * Vive qui e non nello store perche' e' il motore a doverne ragionare, ed e'
 * una funzione pura senza nessuna dipendenza. Lo store la riesporta per
 * comodita' di chi la usava da li'.
 */
export function rangeRipetizioni(target) {
  const m = String(target || '').match(/(\d+)\s*[-\u2013]\s*(\d+)/);
  if (m) return { min: Number(m[1]), max: Number(m[2]) };
  const secco = String(target || '').match(/^\s*(\d+)\s*$/);
  if (secco) return { min: Number(secco[1]), max: Number(secco[1]) };
  return null;
}

/* --- Incrementi reali per tipo di attrezzo -------------------------------- */

const INCREMENTI = {
  barbell: 2.5,
  'olympic barbell': 2.5,
  'ez barbell': 2.5,
  'trap bar': 2.5,
  'smith machine': 2.5,
  'cambered bar': 2.5,
  dumbbell: 2,          // i manubri salgono a coppie di 1 kg per lato
  kettlebell: 4,        // i kettlebell vanno di 4 kg in 4 kg
  cable: 2.5,
  'leverage machine': 5,
  'sled machine': 5,
  hammer: 5,
  'stationary bike': 5,
  weighted: 1.25,
  assisted: 5,
  band: 1,
  'resistance band': 1,
  'medicine ball': 1,
  plate: 1.25,
};

const INCREMENTO_DEFAULT = 2.5;

/**
 * Massimale stimato con la formula di Epley: peso × (1 + rip/30).
 *
 * Oltre le dodici ripetizioni ritorna null invece di un numero. Non e' un
 * limite tecnico: e' che a quel punto la formula misura la resistenza, non la
 * forza massima, e restituirebbe un valore ottimistico che qualcuno
 * proverebbe a caricare davvero.
 */
export const LIMITE_STIMA = 12;

export function stima1RM(peso, reps) {
  const w = Number(peso) || 0;
  const r = Number(reps) || 0;
  if (w <= 0 || r <= 0 || r > LIMITE_STIMA) return null;
  return w * (1 + r / 30);
}

export const incrementoPer = (equipment) =>
  INCREMENTI[(equipment || '').toLowerCase()] ?? INCREMENTO_DEFAULT;

/** Porta un peso all'incremento caricabile piu' vicino, mai sotto zero. */
export function arrotonda(peso, equipment) {
  const passo = incrementoPer(equipment);
  if (!peso || peso <= 0) return 0;
  return Math.max(passo, Math.round(peso / passo) * passo);
}

/* --- Impostazioni di progressione ----------------------------------------- */

export const PROGRESSIONE_DEFAULT = {
  model: 'percent',      // 'percent' | 'double' | 'greyskull' | 'reps' | 'none'
  everyWeeks: 2,         // ogni quante settimane sale
  percent: 2.5,          // di quanto sale
  deloadEveryWeeks: 5,   // 0 = mai
  deloadVolumePct: 50,   // quanto taglia le serie
  deloadLoadPct: 0,      // quanto taglia il carico
  startedAt: null,       // inizio del ciclo, per contare le settimane

  // Scarico automatico: convive con quello a calendario invece di
  // sostituirlo. Il calendario pianifica il mesociclo; questo e' il freno
  // d'emergenza sul singolo esercizio, che non aspetta la quinta settimana.
  autoDeload: true,
  stalloDopo: 2,         // quanti allenamenti di fila sotto l'obiettivo
  stalloTaglioPct: 10,   // di quanto scende il carico quando ti blocchi

  // Progressione a ripetizioni, per il corpo libero.
  repsMax: 15,           // oltre questo si aggiunge una serie, non una rip.
  serieMax: 5,           // oltre questo il consiglio onesto e' mettersi un peso
};

export const MODELLI = {
  percent: {
    id: 'percent', nome: 'Percentuale a tempo',
    descrizione: 'Ogni N settimane il carico sale di una percentuale.',
  },
  double: {
    id: 'double', nome: 'Doppia progressione',
    descrizione: 'Sali di peso quando arrivi in cima al range su tutte le serie.',
  },
  greyskull: {
    id: 'greyskull', nome: 'Greyskull LP',
    descrizione: 'Ultima serie a esaurimento: se chiudi l\'obiettivo sali, se lo doppi sali il doppio.',
  },
  reps: {
    id: 'reps', nome: 'A ripetizioni (corpo libero)',
    descrizione: 'Senza carico da aggiungere salgono le ripetizioni, poi le serie.',
  },
  none: {
    id: 'none', nome: 'Nessuna',
    descrizione: 'Nessun suggerimento automatico: decidi tu ogni volta.',
  },
};

/** Impostazioni valide, con i buchi riempiti dai valori di default. */
export const normalizza = (p) => ({ ...PROGRESSIONE_DEFAULT, ...(p || {}) });

/* --- Calendario del ciclo -------------------------------------------------- */

const GIORNO = 86400000;

/**
 * In che settimana del ciclo siamo (0 = prima settimana).
 *
 * Si conta dall'inizio del ciclo, non dall'ultimo allenamento: e' il
 * calendario a scandire la progressione, e saltare una settimana in palestra
 * non deve far ripartire il conteggio da capo.
 */
export function settimanaCorrente(prog, adesso = new Date()) {
  const p = normalizza(prog);
  if (!p.startedAt) return 0;
  const inizio = new Date(p.startedAt);
  const giorni = Math.floor((adesso - inizio) / GIORNO);
  return Math.max(0, Math.floor(giorni / 7));
}

/** Vero se la settimana indicata e' di scarico. */
export function eScarico(prog, settimana) {
  const p = normalizza(prog);
  if (!p.deloadEveryWeeks || p.deloadEveryWeeks < 1) return false;
  // La settimana di scarico e' l'ultima di ogni blocco: con blocchi da 5,
  // scaricano la 5a, la 10a, la 15a.
  return (settimana + 1) % p.deloadEveryWeeks === 0;
}

/**
 * Quanti scatti di percentuale sono maturati alla settimana indicata.
 * Le settimane di scarico non fanno maturare aumenti.
 */
export function scattiMaturati(prog, settimana) {
  const p = normalizza(prog);
  if (p.model !== 'percent' || !p.everyWeeks || p.everyWeeks < 1) return 0;
  let scatti = 0;
  for (let w = 1; w <= settimana; w++) {
    if (eScarico(p, w)) continue;
    if (w % p.everyWeeks === 0) scatti += 1;
  }
  return scatti;
}

/* --- Letture derivate dallo storico ---------------------------------------- */
/* Niente di quello che sta qui sotto viene salvato: si ricava ogni volta dai
   fatti registrati. E' il punto di tutta la tappa. */

/** Le serie di un'esecuzione che contano davvero: quelle con ripetizioni. */
const serieValide = (esec) => (esec?.sets || []).filter((s) => Number(s.reps) > 0);

/**
 * L'obiettivo con cui QUELLA esecuzione era stata svolta.
 *
 * Si usa quello scritto allora, non quello di oggi: se ieri l'obiettivo era
 * 5 e stamattina l'hai portato a 8, le sedute passate non diventano
 * retroattivamente dei fallimenti.
 */
const rangeDi = (esec, corrente) => rangeRipetizioni(esec?.targetReps) || corrente || null;

/** Vero se tutte le serie valide hanno toccato il massimo del range. */
export function chiuseInCima(esec, rangeCorrente) {
  const r = rangeDi(esec, rangeCorrente);
  const fatte = serieValide(esec);
  if (!r || !fatte.length) return esec?.tutteInCima === true;
  return fatte.every((s) => Number(s.reps) >= r.max);
}

/** Vero se almeno una serie valida e' rimasta sotto il minimo del range. */
export function mancato(esec, rangeCorrente) {
  const r = rangeDi(esec, rangeCorrente);
  const fatte = serieValide(esec);
  if (!r || !fatte.length) return false;
  return !fatte.every((s) => Number(s.reps) >= r.min);
}

/**
 * Quante volte di fila hai mancato l'obiettivo allo stesso carico.
 *
 * Il conteggio si ferma appena il carico cambia, e questa e' la parte
 * furba: un carico diverso apre un capitolo nuovo, quindi dopo uno scarico
 * il conto riparte da solo. Senza questo servirebbe un contatore salvato —
 * cioe' esattamente la cosa che stiamo togliendo di mezzo.
 *
 * `storico` arriva dal piu' recente al piu' vecchio.
 */
export function fallimentiConsecutivi(storico, rangeCorrente) {
  if (!storico?.length) return 0;
  const riferimento = Number(storico[0].weight) || 0;
  let n = 0;
  for (const esec of storico) {
    if ((Number(esec.weight) || 0) !== riferimento) break;
    if (!mancato(esec, rangeCorrente)) break;
    n += 1;
  }
  return n;
}

/** L'ultima serie di un'esecuzione: per Greyskull e' quella a esaurimento. */
const serieAEsaurimento = (esec) => {
  const fatte = serieValide(esec);
  return fatte.length ? fatte[fatte.length - 1] : null;
};

/* --- Suggerimento per la prossima serie ------------------------------------ */

/**
 * Cosa proporre per un esercizio, ricalcolato ogni volta dallo storico.
 *
 * `storico` e' l'elenco delle esecuzioni passate, DAL PIU' RECENTE al piu'
 * vecchio, ognuna { date, weight, reps, seconds, sets, targetReps }.
 * Prima qui arrivava solo l'ultima esecuzione piu' un contatore salvato
 * sulla voce; adesso il contatore non esiste piu' e tutto si ricava da
 * questi fatti.
 *
 * Ritorna { weight, reps, seconds, motivo }, dove `motivo` spiega in una riga
 * perche' quel numero.
 */
export function suggerisci({ storico = [], prog, equipment, mode, repRange }) {
  const p = normalizza(prog);
  const campi = modo(mode).campi;
  const vuoto = { weight: null, reps: null, seconds: null, motivo: null };

  const ultima = storico[0];
  if (!ultima) return vuoto;

  const base = {
    weight: campi.includes('weight') ? Number(ultima.weight) || 0 : 0,
    reps: campi.includes('reps') ? Number(ultima.reps) || 0 : 0,
    seconds: campi.includes('seconds') ? Number(ultima.seconds) || 0 : 0,
    motivo: 'come la volta scorsa',
  };

  const settimana = settimanaCorrente(p);

  // 1. Lo scarico a calendario ha la precedenza su tutto: e' una settimana in
  //    cui si toglie, non si aggiunge. Vale anche se ti sei bloccato, perche'
  //    scaricare due volte nella stessa settimana non aiuta nessuno.
  if (eScarico(p, settimana)) {
    if (p.deloadLoadPct > 0 && base.weight > 0) {
      return {
        ...base,
        weight: arrotonda(base.weight * (1 - p.deloadLoadPct / 100), equipment),
        motivo: 'settimana di scarico',
      };
    }
    return { ...base, motivo: 'settimana di scarico' };
  }

  // 2. Scarico automatico: il freno d'emergenza. Solo dove c'e' un carico da
  //    togliere — su un esercizio a corpo libero non avrebbe senso.
  if (p.autoDeload && base.weight > 0 && p.stalloDopo > 0) {
    const falliti = fallimentiConsecutivi(storico, repRange);
    if (falliti >= p.stalloDopo) {
      return {
        ...base,
        weight: arrotonda(base.weight * (1 - p.stalloTaglioPct / 100), equipment),
        reps: repRange?.min ?? base.reps,
        motivo: `${falliti} volte sotto l\u2019obiettivo: \u2212${p.stalloTaglioPct}%`,
      };
    }
  }

  // 3. Il modello scelto.
  if (p.model === 'double') {
    if (chiuseInCima(ultima, repRange) && base.weight > 0) {
      return {
        ...base,
        weight: arrotonda(base.weight + incrementoPer(equipment), equipment),
        // Alzando il carico si perdono un paio di ripetizioni: riparto dal
        // fondo del range invece di lasciare l'obiettivo vecchio.
        reps: repRange?.min ?? base.reps,
        motivo: 'range completato: si sale',
      };
    }
    return { ...base, motivo: 'chiudi il range per salire' };
  }

  if (p.model === 'greyskull') {
    const obiettivo = repRange?.max ?? repRange?.min ?? 5;
    const amrap = serieAEsaurimento(ultima);
    const fatte = Number(amrap?.reps) || 0;
    if (base.weight > 0 && fatte >= obiettivo) {
      // Il salto doppio e' il cuore del metodo: se l'ultima serie va molto
      // oltre l'obiettivo, quel carico era chiaramente troppo leggero.
      const passi = fatte >= obiettivo * 2 ? 2 : 1;
      return {
        ...base,
        weight: arrotonda(base.weight + incrementoPer(equipment) * passi, equipment),
        reps: repRange?.min ?? base.reps,
        motivo: passi === 2
          ? `${fatte} sull\u2019ultima serie: salto doppio`
          : 'obiettivo raggiunto: si sale',
      };
    }
    return { ...base, motivo: `arriva a ${obiettivo} sull\u2019ultima serie per salire` };
  }

  if (p.model === 'reps') {
    // Corpo libero: non c'e' niente da caricare, quindi si sale di
    // ripetizioni. Oltre la soglia aggiungere una ripetizione non allena
    // piu' la stessa cosa, e conviene aggiungere una serie.
    if (!chiuseInCima(ultima, repRange)) {
      return { ...base, motivo: 'chiudi il range per salire' };
    }
    const quanteSerie = serieValide(ultima).length;
    if (base.reps >= p.repsMax) {
      if (quanteSerie >= p.serieMax) {
        return {
          ...base,
          motivo: `${p.repsMax} ripetizioni per ${quanteSerie} serie: mettiti un peso, o passa a una variante pi\u00f9 dura`,
        };
      }
      return { ...base, motivo: `oltre ${p.repsMax}: aggiungi una serie invece di una ripetizione` };
    }
    return { ...base, reps: base.reps + 1, motivo: 'si sale di una ripetizione' };
  }

  if (p.model === 'percent' && base.weight > 0) {
    const scatti = scattiMaturati(p, settimana);
    // Gli scatti maturati ALLORA si ricavano dalla data di quell'allenamento:
    // prima erano un numero salvato sulla voce, che poteva restare indietro
    // rispetto ai fatti se si correggeva qualcosa.
    const scattiPrec = scattiMaturati(p, settimanaCorrente(p, new Date(ultima.date)));
    // Propongo l'aumento solo quando e' maturato uno scatto nuovo rispetto
    // all'ultima volta: senza questo controllo il peso salirebbe a ogni
    // allenamento della stessa settimana.
    if (scatti > scattiPrec) {
      const passi = scatti - scattiPrec;
      const nuovo = base.weight * (1 + p.percent / 100) ** passi;
      const arrotondato = arrotonda(nuovo, equipment);
      // Se la percentuale e' piu' piccola dell'incremento caricabile,
      // l'arrotondamento la annulla: meglio salire di un incremento pieno
      // che restare fermi per sempre.
      const finale = arrotondato > base.weight
        ? arrotondato
        : arrotonda(base.weight + incrementoPer(equipment), equipment);
      return { ...base, weight: finale, motivo: `progressione +${p.percent}%` };
    }
  }

  return base;
}

/* --- Descrizioni per l'interfaccia ----------------------------------------- */

export function descriviProgressione(prog) {
  const p = normalizza(prog);
  const parti = [];
  if (p.model === 'percent') parti.push(`+${p.percent}% ogni ${p.everyWeeks} sett.`);
  else if (p.model === 'double') parti.push('doppia progressione');
  if (p.deloadEveryWeeks > 0) {
    const tagli = [
      p.deloadVolumePct > 0 ? `−${p.deloadVolumePct}% serie` : null,
      p.deloadLoadPct > 0 ? `−${p.deloadLoadPct}% carico` : null,
    ].filter(Boolean).join(', ');
    parti.push(`scarico ogni ${p.deloadEveryWeeks} sett.${tagli ? ` (${tagli})` : ''}`);
  }
  return parti.join(' · ');
}
