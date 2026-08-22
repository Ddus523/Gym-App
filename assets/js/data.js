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
let personalizzati = [];   // creati dall'utente, iniettati nel catalogo
let tutti = [];            // catalogo + personalizzati, la lista che si cerca
let byId = new Map();
let details = null;
let detailsPromise = null;

export async function loadIndex() {
  if (index) return index;
  const res = await fetch('data/index.json');
  if (!res.ok) throw new Error(`Impossibile caricare il catalogo (HTTP ${res.status})`);
  index = await res.json();

  ricostruisci();
  return index;
}

/**
 * Rimette insieme catalogo ed esercizi personalizzati.
 *
 * Va richiamata quando l'utente ne crea, modifica o elimina uno: la lista
 * cercabile e' una sola, altrimenti i personalizzati resterebbero fuori da
 * ricerca, filtri e statistiche.
 */
export function impostaPersonalizzati(lista) {
  personalizzati = (lista || []).map((e) => ({ ...e, custom: true }));
  if (index) ricostruisci();
}

function ricostruisci() {
  tutti = [...personalizzati, ...index.exercises];
  byId = new Map();

  // Precalcolo il testo su cui cerchiamo: farlo una volta sola su 1324 record
  // costa pochi ms e rende la ricerca istantanea a ogni tasto premuto.
  for (const e of tutti) {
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
export const all = () => tutti;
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

/* --- Come si esegue e come si misura -------------------------------------- */

/**
 * Vero se l'esercizio si fa un lato per volta.
 *
 * Il riconoscimento gira sul nome INGLESE e non su quello italiano: l'inglese
 * arriva dal dataset ed e' stabile, la traduzione e' roba nostra e potrebbe
 * cambiare domani.
 *
 * Volutamente stretto: "alternating" NON conta. Nei curl alternati le
 * ripetizioni si contano sul totale e nessuno direbbe mai "8 per lato",
 * mentre in un rematore a un braccio e' esattamente cosi' che si parla.
 */
const UNILATERALE = /\b(one arm|single arm|one leg|single leg|one hand|unilateral)\b/i;

export const eUnilaterale = (ex) => !!(ex && !ex.custom && UNILATERALE.test(ex.n || ''));

/** Vero se l'esercizio non ha un carico esterno da caricare. */
export const eCorpoLibero = (ex) => {
  const attrezzo = (ex?.e || '').toLowerCase();
  return attrezzo === 'body weight' || attrezzo === 'assisted';
};

/* --- Etichette ------------------------------------------------------------ */

export const labelBodyPart = (k) => index.taxonomy.bodyPart[k] || k;
export const labelEquipment = (k) => index.taxonomy.equipment[k] || k;
export const labelTarget = (k) => index.taxonomy.target[k] || k;
export const labelMuscle = (k) => index.taxonomy.muscle[k] || k;

/* --- Media ---------------------------------------------------------------- */
/* I nomi file seguono "<id>-<mediaId>.<ext>", quindi li ricostruiamo invece
   di trascinare due path per record dentro l'indice. */

export const haMedia = (ex) => !!(ex && ex.m && !ex.custom);

export const thumbUrl = (ex) => `images/${ex.i}-${ex.m}.jpg`;

/**
 * Contenuto di una miniatura: l'immagine se l'esercizio ce l'ha, altrimenti
 * un segnaposto con l'iniziale.
 *
 * Gli esercizi creati dall'utente non hanno una figura — il catalogo ne ha
 * una per ognuno, i suoi no — e lasciare un riquadro bianco vuoto li
 * farebbe sembrare rotti.
 */
export function miniatura(exId, mediaId, nomeVisibile = '') {
  const ex = byId.get(exId);
  const testo = nomeVisibile || nome(ex) || '?';

  if (ex ? haMedia(ex) : mediaId) {
    const img = document.createElement('img');
    img.src = `images/${exId}-${ex ? ex.m : mediaId}.jpg`;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    return img;
  }

  const ph = document.createElement('span');
  ph.className = 'segnaposto';
  ph.textContent = testo.trim().charAt(0).toUpperCase() || '?';
  // Colore stabile derivato dal nome: due esercizi diversi restano
  // distinguibili a colpo d'occhio senza dover scegliere niente a mano.
  let h = 0;
  for (let k = 0; k < testo.length; k++) h = (h * 31 + testo.charCodeAt(k)) % 360;
  ph.style.setProperty('--tinta', String(h));
  return ph;
}
export const gifUrl = (ex) => `videos/${ex.i}-${ex.m}.gif`;

/** Variante che accetta id + mediaId salvati dentro schede e sessioni. */
export const thumbUrlFor = (exId, mediaId) =>
  mediaId ? `images/${exId}-${mediaId}.jpg` : '';

/* --- Ricerca e filtri ----------------------------------------------------- */

/** Rimuove accenti e normalizza, così "glutei" trova anche "Glutei". */
const norm = (s) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

/** Accetta sia un valore singolo sia una lista, per non rompere i richiami. */
const comeLista = (v) => (Array.isArray(v) ? v.filter(Boolean) : (v ? [v] : []));

/**
 * Ricerca con filtri a selezione multipla.
 *
 * Dentro lo stesso filtro vale OR, fra filtri diversi vale AND: "manubri
 * oppure cavi" e allo stesso tempo "petto". E' il comportamento che ci si
 * aspetta e l'unico che dia risultati utili.
 */
export function search({ query = '', bodyPart = [], equipment = [], target = [] } = {}) {
  let out = tutti;

  const bp = comeLista(bodyPart);
  const eq = comeLista(equipment);
  const tg = comeLista(target);

  if (bp.length) out = out.filter((e) => bp.includes(e.b));
  if (eq.length) out = out.filter((e) => eq.includes(e.e));
  if (tg.length) out = out.filter((e) => tg.includes(e.t));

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

/**
 * Valori disponibili per un filtro, con quanti esercizi ciascuno.
 *
 * I conteggi tengono conto degli ALTRI filtri attivi ma non di se stessi:
 * scegliendo "petto" i numeri accanto agli attrezzi dicono quanti esercizi
 * per il petto ha ciascun attrezzo, che e' l'informazione utile. Contare se
 * stesso azzererebbe tutte le voci non selezionate.
 */
export function facet(field, filtri = {}) {
  const chiave = { b: 'bodyPart', e: 'equipment', t: 'target' }[field];
  const altri = { ...filtri, query: '', [chiave]: [] };
  const base = search(altri);

  const counts = new Map();
  for (const e of base) counts.set(e[field], (counts.get(e[field]) || 0) + 1);

  // Tengo anche i valori a zero, altrimenti una voce gia' selezionata
  // potrebbe sparire dal pannello mentre la stai usando.
  for (const e of tutti) if (!counts.has(e[field])) counts.set(e[field], 0);

  return [...counts.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
}
