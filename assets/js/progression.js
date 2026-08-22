/*
 * Progressione dei carichi e settimane di scarico.
 *
 * Due modelli, scelti per esercizio:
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
 * Il punto delicato e' l'arrotondamento. Una percentuale produce numeri che
 * in palestra non esistono: +2,5% su 60 kg fa 61,5 kg, e non c'e' modo di
 * caricarli. Il disco piu' piccolo standard e' 1,25 kg, quindi sul bilanciere
 * il salto minimo reale e' 2,5 kg. Ogni peso calcolato viene percio' portato
 * all'incremento vero dell'attrezzo.
 */

import { modo } from './modes.js';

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
  model: 'percent',      // 'percent' | 'double' | 'none'
  everyWeeks: 2,         // ogni quante settimane sale
  percent: 2.5,          // di quanto sale
  deloadEveryWeeks: 5,   // 0 = mai
  deloadVolumePct: 50,   // quanto taglia le serie
  deloadLoadPct: 0,      // quanto taglia il carico
  startedAt: null,       // inizio del ciclo, per contare le settimane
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

/* --- Suggerimento per la prossima serie ------------------------------------ */

/**
 * Calcola cosa proporre per un esercizio, partendo da com'e' andata l'ultima
 * volta.
 *
 * `precedente` e' il riepilogo dell'ultima esecuzione:
 *   { weight, reps, seconds, tutteInCima }
 * dove `tutteInCima` dice se tutte le serie avevano raggiunto il massimo del
 * range — l'informazione che serve alla doppia progressione.
 *
 * Ritorna { weight, reps, seconds, motivo } dove `motivo` spiega in una
 * parola perche' quel numero, cosi' l'interfaccia puo' dirlo all'utente.
 */
export function suggerisci({ precedente, prog, equipment, mode, repRange }) {
  const p = normalizza(prog);
  const campi = modo(mode).campi;
  const vuoto = { weight: null, reps: null, seconds: null, motivo: null };

  if (!precedente) return vuoto;

  const base = {
    weight: campi.includes('weight') ? Number(precedente.weight) || 0 : 0,
    reps: campi.includes('reps') ? Number(precedente.reps) || 0 : 0,
    seconds: campi.includes('seconds') ? Number(precedente.seconds) || 0 : 0,
    motivo: 'come la volta scorsa',
  };

  const settimana = settimanaCorrente(p);

  // Lo scarico ha la precedenza su tutto: e' una settimana in cui si toglie,
  // non si aggiunge.
  if (eScarico(p, settimana) && p.deloadLoadPct > 0 && base.weight > 0) {
    return {
      ...base,
      weight: arrotonda(base.weight * (1 - p.deloadLoadPct / 100), equipment),
      motivo: 'settimana di scarico',
    };
  }
  if (eScarico(p, settimana)) {
    return { ...base, motivo: 'settimana di scarico' };
  }

  if (p.model === 'double') {
    // Si sale solo se l'ultima volta si e' chiuso il range su tutte le serie.
    if (precedente.tutteInCima && base.weight > 0) {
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

  if (p.model === 'percent' && base.weight > 0) {
    const scatti = scattiMaturati(p, settimana);
    const scattiPrec = precedente.scatti ?? scatti;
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
