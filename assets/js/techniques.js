/*
 * Tecniche di intensita'.
 *
 * Si dividono in due famiglie, e la distinzione decide il modello dati:
 *
 *   STRUTTURALI  legano piu' esercizi fra loro (superserie, triset, serie
 *                giganti, circuiti). Vivono sul blocco, non sull'esercizio,
 *                e cambiano il modo di registrare: a giri invece che a serie.
 *
 *   INTRA-ESERCIZIO  cambiano come si esegue un singolo esercizio (drop set,
 *                rest-pause, cluster, piramidale, back-off). Vivono sulla
 *                voce e aggiungono sotto-righe alla serie.
 *
 *   ANNOTAZIONI  non hanno struttura propria (tempo, isometria, AMRAP,
 *                riscaldamento): sono etichette con qualche parametro.
 */

/* --- Tipi di blocco -------------------------------------------------------- */

export const BLOCCHI = {
  single: {
    id: 'single', nome: 'Esercizio singolo', min: 1, max: 1,
    descrizione: 'Un esercizio per conto suo, con le sue serie.',
  },
  superset: {
    id: 'superset', nome: 'Superserie', min: 2, max: 2, giri: true,
    descrizione: 'Due esercizi di fila senza recupero in mezzo.',
  },
  triset: {
    id: 'triset', nome: 'Triset', min: 3, max: 3, giri: true,
    descrizione: 'Tre esercizi di fila senza recupero in mezzo.',
  },
  giant: {
    id: 'giant', nome: 'Serie gigante', min: 4, max: 8, giri: true,
    descrizione: 'Quattro o più esercizi di fila sullo stesso distretto.',
  },
  circuit: {
    id: 'circuit', nome: 'Circuito', min: 2, max: 12, giri: true,
    descrizione: 'Più esercizi a rotazione, ripetuti per più giri.',
  },
};

export const blocco = (id) => BLOCCHI[id] || BLOCCHI.single;
export const aGiri = (id) => !!blocco(id).giri;

/** Tipo di blocco adatto al numero di esercizi che contiene. */
export function tipoPerQuantita(n, preferito = 'circuit') {
  if (n <= 1) return 'single';
  if (preferito === 'circuit') return 'circuit';
  if (n === 2) return 'superset';
  if (n === 3) return 'triset';
  return 'giant';
}

/* --- Tecniche sul singolo esercizio ---------------------------------------- */

/**
 * `sottoRighe` dice quante righe aggiuntive genera la tecnica sotto ogni
 * serie, e `campiSotto` quali grandezze si registrano in quelle righe.
 * Le tecniche di sola annotazione hanno `sottoRighe: 0`.
 */
export const TECNICHE = {
  dropset: {
    id: 'dropset', nome: 'Drop set', breve: 'drop',
    descrizione: 'A cedimento cali il carico e continui, senza recupero.',
    parametri: [
      { chiave: 'drops', etichetta: 'Cali', def: 2, min: 1, max: 5 },
      { chiave: 'dropPct', etichetta: 'Calo %', def: 20, min: 5, max: 60 },
    ],
    sottoRighe: (t) => Number(t.drops) || 2,
    campiSotto: ['weight', 'reps'],
    etichettaSotto: (i) => `calo ${i + 1}`,
  },
  restpause: {
    id: 'restpause', nome: 'Rest-pause', breve: 'rest-pause',
    descrizione: 'A cedimento riposi pochi secondi e strappi altre ripetizioni.',
    parametri: [
      { chiave: 'pauses', etichetta: 'Riprese', def: 2, min: 1, max: 5 },
      { chiave: 'pauseSec', etichetta: 'Pausa (s)', def: 15, min: 5, max: 60 },
    ],
    sottoRighe: (t) => Number(t.pauses) || 2,
    campiSotto: ['reps'],
    etichettaSotto: (i) => `ripresa ${i + 1}`,
    // Le riprese usano lo stesso carico della serie principale.
    ereditaPeso: true,
  },
  cluster: {
    id: 'cluster', nome: 'Cluster set', breve: 'cluster',
    descrizione: 'La serie è spezzata in mini-blocchi con micro-pause.',
    parametri: [
      { chiave: 'blocchi', etichetta: 'Mini-blocchi', def: 3, min: 2, max: 6 },
      { chiave: 'blockRest', etichetta: 'Micro-pausa (s)', def: 15, min: 5, max: 45 },
    ],
    sottoRighe: (t) => Math.max(0, (Number(t.blocchi) || 3) - 1),
    campiSotto: ['reps'],
    etichettaSotto: (i) => `blocco ${i + 2}`,
    ereditaPeso: true,
  },
  pyramid: {
    id: 'pyramid', nome: 'Piramidale', breve: 'piramidale',
    descrizione: 'Il carico sale e le ripetizioni scendono, o il contrario.',
    parametri: [
      {
        chiave: 'direction', etichetta: 'Direzione', def: 'up', tipo: 'scelta',
        opzioni: [['up', 'Crescente'], ['down', 'Decrescente']],
      },
    ],
    sottoRighe: () => 0,
  },
  backoff: {
    id: 'backoff', nome: 'Back-off set', breve: 'back-off',
    descrizione: 'Dopo la serie pesante, una più leggera per accumulare volume.',
    parametri: [
      { chiave: 'backoffPct', etichetta: 'Scarico %', def: 20, min: 5, max: 50 },
    ],
    sottoRighe: () => 0,
  },
  tempo: {
    id: 'tempo', nome: 'Tempo di esecuzione', breve: 'tempo',
    descrizione: 'Cadenza in secondi: eccentrica, fermo, concentrica, fermo.',
    parametri: [
      { chiave: 'tempo', etichetta: 'Cadenza', def: '3-0-1-0', tipo: 'testo' },
    ],
    sottoRighe: () => 0,
  },
  iso: {
    id: 'iso', nome: 'Isometria / fermo', breve: 'fermo',
    descrizione: 'Fermo in posizione a ogni ripetizione.',
    parametri: [
      { chiave: 'holdSec', etichetta: 'Fermo (s)', def: 2, min: 1, max: 30 },
    ],
    sottoRighe: () => 0,
  },
  amrap: {
    id: 'amrap', nome: 'AMRAP', breve: 'AMRAP',
    descrizione: 'Massime ripetizioni possibili sull\'ultima serie.',
    parametri: [],
    sottoRighe: () => 0,
  },
  warmup: {
    id: 'warmup', nome: 'Riscaldamento', breve: 'riscaldamento',
    descrizione: 'Serie di avvicinamento, escluse dal volume nelle statistiche.',
    parametri: [],
    sottoRighe: () => 0,
    escludiDalVolume: true,
  },
};

export const tecnica = (id) => (id ? TECNICHE[id] || null : null);

/** Parametri di default di una tecnica, pronti da salvare. */
export function parametriDefault(id) {
  const t = tecnica(id);
  if (!t) return null;
  const out = { kind: id };
  for (const p of t.parametri) out[p.chiave] = p.def;
  return out;
}

/** Quante sotto-righe servono per una serie con questa tecnica. */
export function quanteSottoRighe(tec) {
  const t = tecnica(tec?.kind);
  return t ? t.sottoRighe(tec) : 0;
}

export const campiSotto = (tec) => tecnica(tec?.kind)?.campiSotto || [];
export const ereditaPeso = (tec) => !!tecnica(tec?.kind)?.ereditaPeso;
export const escludiDalVolume = (tec) => !!tecnica(tec?.kind)?.escludiDalVolume;

/** Testo compatto per schede e diario: "drop ×2 −20%", "rest-pause ×3". */
export function descriviTecnica(tec) {
  const t = tecnica(tec?.kind);
  if (!t) return '';
  switch (t.id) {
    case 'dropset': return `${t.breve} ×${tec.drops} −${tec.dropPct}%`;
    case 'restpause': return `${t.breve} ×${tec.pauses}`;
    case 'cluster': return `${t.breve} ${tec.blocchi}×`;
    case 'pyramid': return `${t.breve} ${tec.direction === 'up' ? '↑' : '↓'}`;
    case 'backoff': return `${t.breve} −${tec.backoffPct}%`;
    case 'tempo': return `${t.breve} ${tec.tempo}`;
    case 'iso': return `${t.breve} ${tec.holdSec}s`;
    default: return t.breve;
  }
}

/**
 * Peso suggerito per una sotto-riga di drop set: ogni calo toglie una
 * percentuale al carico precedente. Arrotondato a 0,5 kg, che e' il salto
 * piu' fine realistico in palestra.
 */
export function pesoDropSuggerito(pesoBase, tec, indice) {
  const pct = (Number(tec.dropPct) || 20) / 100;
  const v = Number(pesoBase) * (1 - pct) ** (indice + 1);
  return Math.max(0, Math.round(v * 2) / 2);
}
