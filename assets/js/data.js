/*
 * Accesso al dataset esercizi.
 *
 * Due file separati apposta:
 *   index.json   (~140 KB) tutto cio' che serve per griglia, ricerca e filtri.
 *                Caricato all'avvio, blocca il primo render.
 *   details.json (~730 KB) istruzioni passo-passo e muscoli coinvolti.
 *                Caricato solo quando serve, o in anticipo quando il browser
 *                e' inattivo.
 */

let index = null;      // { version, count, attribution, taxonomy, exercises }
let byId = new Map();
let details = null;
let detailsPromise = null;

export async function loadIndex() {
  if (index) return index;
  const res = await fetch('data/index.json');
  if (!res.ok) throw new Error(`Impossibile caricare il catalogo (HTTP ${res.status})`);
  index = await res.json();

  // Precalcolo il testo su cui cerchiamo: farlo una volta sola su 1324 record
  // costa pochi ms e rende la ricerca istantanea a ogni tasto premuto.
  for (const e of index.exercises) {
    // La ricerca copre entrambe le lingue: le schede e i video in giro sono
    // quasi tutti in inglese, e perdere quell'aggancio sarebbe un passo
    // indietro. "panca" e "bench" devono trovare le stesse cose.
    e._s = [
      e.it || '',
      e.n,
      index.taxonomy.bodyPart[e.b] || e.b,
      index.taxonomy.equipment[e.e] || e.e,
      index.taxonomy.target[e.t] || e.t,
    ].join(' ').toLowerCase();
    byId.set(e.i, e);
  }
  return index;
}

export async function loadDetails() {
  if (details) return details;
  if (!detailsPromise) {
    detailsPromise = fetch('data/details.json')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => {
        details = json.details;
        return details;
      })
      .catch((err) => {
        detailsPromise = null;
        throw err;
      });
  }
  return detailsPromise;
}

/** Scarica i dettagli quando il browser non ha altro da fare. */
export function prefetchDetails() {
  const go = () => loadDetails().catch(() => {});
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 4000 });
  else setTimeout(go, 2500);
}

export const getIndex = () => index;
export const all = () => index.exercises;
export const getExercise = (id) => byId.get(id) || null;
export const getDetail = (id) => details?.[id] || null;
export const taxonomy = () => index.taxonomy;
export const attribution = () => index.attribution;

/* --- Nomi ----------------------------------------------------------------- */

/**
 * Nome da mostrare: italiano quando c'e'.
 *
 * Una piccola parte del catalogo resta in inglese, e va bene: sono nomi
 * propri della ginnastica (planche, maltese, skin the cat) che in italiano
 * si chiamano allo stesso modo.
 */
export const nome = (ex) => (ex ? ex.it || ex.n : '');

/** Nome originale inglese, mostrato come sottotitolo nel dettaglio. */
export const nomeOriginale = (ex) => (ex && ex.it ? ex.n : '');

/**
 * Nome di un esercizio salvato in una scheda o in un allenamento.
 *
 * Le schede memorizzano il nome al momento dell'inserimento: senza questa
 * rilettura, gli esercizi aggiunti prima della traduzione resterebbero in
 * inglese per sempre.
 */
export const nomeDi = (exId, fallback = '') => {
  const ex = byId.get(exId);
  return ex ? nome(ex) : fallback;
};

/* --- Etichette ------------------------------------------------------------ */

export const labelBodyPart = (k) => index.taxonomy.bodyPart[k] || k;
export const labelEquipment = (k) => index.taxonomy.equipment[k] || k;
export const labelTarget = (k) => index.taxonomy.target[k] || k;
export const labelMuscle = (k) => index.taxonomy.muscle[k] || k;

/* --- Media ---------------------------------------------------------------- */
/* I nomi file seguono "<id>-<mediaId>.<ext>", quindi li ricostruiamo invece
   di trascinare due path per record dentro l'indice. */

export const thumbUrl = (ex) => `images/${ex.i}-${ex.m}.jpg`;
export const gifUrl = (ex) => `videos/${ex.i}-${ex.m}.gif`;

/** Variante che accetta id + mediaId salvati dentro schede e sessioni. */
export const thumbUrlFor = (exId, mediaId) =>
  mediaId ? `images/${exId}-${mediaId}.jpg` : '';

/* --- Ricerca e filtri ----------------------------------------------------- */

/** Rimuove accenti e normalizza, così "glutei" trova anche "Glutei". */
const norm = (s) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

export function search({ query = '', bodyPart = '', equipment = '', target = '' } = {}) {
  let out = index.exercises;

  if (bodyPart) out = out.filter((e) => e.b === bodyPart);
  if (equipment) out = out.filter((e) => e.e === equipment);
  if (target) out = out.filter((e) => e.t === target);

  const q = norm(query);
  if (q) {
    const terms = q.split(/\s+/).filter(Boolean);
    out = out.filter((e) => {
      const hay = norm(e._s);
      return terms.every((t) => hay.includes(t));
    });
    // Chi ha il termine all'inizio del nome e' quasi sempre cio' che si
    // cerca. Il confronto guarda entrambe le lingue: cercando "panca" deve
    // salire "Panca piana", cercando "bench" lo stesso esercizio.
    const first = terms[0];
    const rango = (e) => (
      norm(nome(e)).startsWith(first) || norm(e.n).startsWith(first) ? 0 : 1
    );
    out = [...out].sort(
      (a, b) => rango(a) - rango(b) || nome(a).localeCompare(nome(b), 'it'),
    );
  }

  return out;
}

/** Valori disponibili per un filtro, ordinati per frequenza decrescente. */
export function facet(field) {
  const counts = new Map();
  for (const e of index.exercises) {
    counts.set(e[field], (counts.get(e[field]) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}
