/*
 * Modalita' di misurazione di una serie.
 *
 * Non tutti gli esercizi si misurano in chili per ripetizioni: un plank si
 * misura in secondi, le trazioni in ripetizioni e basta, un plank zavorrato
 * in secondi piu' il disco che ti sei messo addosso. Tenere una sola
 * modalita' costringerebbe a scrivere numeri finti (peso 0) e sporcherebbe
 * le statistiche.
 */

export const MODI = {
  weight_reps: {
    id: 'weight_reps',
    nome: 'Peso × ripetizioni',
    breve: 'kg × rip',
    campi: ['weight', 'reps'],
    descrizione: 'Sala pesi classica: bilancieri, manubri, macchine.',
  },
  reps: {
    id: 'reps',
    nome: 'Solo ripetizioni',
    breve: 'ripetizioni',
    campi: ['reps'],
    descrizione: 'Corpo libero senza sovraccarico: trazioni, piegamenti, addominali.',
  },
  time: {
    id: 'time',
    nome: 'Durata',
    breve: 'secondi',
    campi: ['seconds'],
    descrizione: 'Plank, isometrie, stretching, cardio. Con cronometro.',
  },
  time_weight: {
    id: 'time_weight',
    nome: 'Durata + peso',
    breve: 'sec + kg',
    campi: ['seconds', 'weight'],
    descrizione: 'Isometrie zavorrate: plank con disco, farmer\'s walk.',
  },
};

export const MODO_DEFAULT = 'weight_reps';

export const modo = (id) => MODI[id] || MODI[MODO_DEFAULT];
export const haCampo = (id, campo) => modo(id).campi.includes(campo);

/**
 * Modalita' suggerita per un esercizio del catalogo.
 *
 * E' solo un punto di partenza modificabile: indovinare bene nella maggior
 * parte dei casi evita di dover correggere a mano 1324 esercizi, ma il
 * dataset non dice come si misura un esercizio, quindi si va di euristica.
 */
export function modoSuggerito(ex) {
  if (!ex) return MODO_DEFAULT;

  const nome = (ex.n || '').toLowerCase();
  const attrezzo = (ex.e || '').toLowerCase();
  const zona = (ex.b || '').toLowerCase();

  // Tenute e allunghi si misurano in secondi, qualunque sia l'attrezzo.
  if (/\b(stretch|plank|hold|isometric|wall sit|hang|bridge)\b/.test(nome)) return 'time';

  // Il cardio a macchina e' sempre a tempo.
  if (zona === 'cardio') return 'time';
  if (/(elliptical|stationary bike|skierg|stepmill|upper body ergometer|sled)/.test(attrezzo)) {
    return 'time';
  }

  // Corpo libero e assistito: contano le ripetizioni, non il carico.
  if (attrezzo === 'body weight' || attrezzo === 'assisted') return 'reps';

  return MODO_DEFAULT;
}

/* --- Calcoli ------------------------------------------------------------- */

/** Volume in kg di una serie. Solo peso × ripetizioni produce volume. */
export function volumeSerie(set, modoId) {
  if (modo(modoId).id !== 'weight_reps') return 0;
  return (Number(set.weight) || 0) * (Number(set.reps) || 0);
}

/** Secondi di una serie, per il totale di tempo sotto tensione. */
export const secondiSerie = (set, modoId) =>
  (haCampo(modoId, 'seconds') ? Number(set.seconds) || 0 : 0);

/** Ripetizioni di una serie. */
export const ripetizioniSerie = (set, modoId) =>
  (haCampo(modoId, 'reps') ? Number(set.reps) || 0 : 0);

/**
 * Testo compatto di una serie registrata, per diario e storico.
 * Esempi: "62,5×10", "×12", "45s", "45s · 20 kg".
 */
export function descriviSerie(set, modoId, fmtPeso) {
  const m = modo(modoId);
  const peso = () => `${fmtPeso(set.weight)} kg`;
  switch (m.id) {
    case 'reps':
      return `×${set.reps}`;
    case 'time':
      return `${set.seconds}s`;
    case 'time_weight':
      return set.weight ? `${set.seconds}s · ${peso()}` : `${set.seconds}s`;
    default:
      return `${fmtPeso(set.weight)}×${set.reps}`;
  }
}

/** Etichette delle colonne nella schermata di allenamento. */
export function intestazioni(modoId) {
  switch (modo(modoId).id) {
    case 'reps': return ['Ripetizioni'];
    case 'time': return ['Secondi'];
    case 'time_weight': return ['Secondi', 'Peso (kg)'];
    default: return ['Peso (kg)', 'Ripetizioni'];
  }
}
