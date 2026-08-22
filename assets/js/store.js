/*
 * Stato dell'utente: schede, allenamenti registrati, sessione in corso.
 *
 * Tutto vive in localStorage — nessun account, nessun server. Il rovescio
 * della medaglia e' che svuotare i dati del browser cancella tutto: per
 * questo l'esportazione in `esporta()` non e' un accessorio ma la vera
 * rete di sicurezza, ed e' in evidenza nelle impostazioni.
 */

import { uid, parseNum } from './ui.js';
import { MODO_DEFAULT, modo, volumeSerie, secondiSerie } from './modes.js';
import { aGiri, quanteSottoRighe, ereditaPeso, escludiDalVolume } from './techniques.js';
import {
  PROGRESSIONE_DEFAULT, normalizza as normProg, settimanaCorrente, eScarico,
  suggerisci, stima1RM, rangeRipetizioni as parseRange,
} from './progression.js';
// data.js non importa nulla, quindi questa dipendenza non crea cicli: gli
// esercizi personalizzati ci arrivano da app.js, non da qui.
import { getExercise, eUnilaterale, eCorpoLibero } from './data.js';

// La chiave resta 'palestra.v1': identifica il deposito, non lo schema.
// La versione dello schema sta dentro, in `v`, cosi' i dati gia' salvati
// vengono migrati invece di risultare invisibili sotto una chiave nuova.
const KEY = 'palestra.v1';
const SCHEMA = 9;

const vuoto = () => ({
  v: SCHEMA,
  settings: {
    unit: 'kg', restDefault: 90, sound: true, countdown: 10,
    schermoAcceso: true,
    // 'off' | 'rpe'. Spento finche' non lo accende l'utente: chi non usa
    // l'RPE non deve trovarsi un campo in piu' sotto ogni esercizio.
    sforzo: 'off',

    // v8: quello che serve alle equazioni della composizione corporea.
    // Senza, nessuna stima puo' girare — ma il peso da solo si registra
    // lo stesso, quindi non e' un requisito per usare la sezione.
    profilo: { sesso: 'M', dataNascita: '', altezza: null, attivita: 1.375 },
    protocolloPliche: 'jp7',
    // Ogni quanti giorni ricordare di pesarsi. 0 = mai.
    ricordaPesoOgni: 7,
    ultimoPromemoriaPeso: null,
    // v9: la modalita' allenatore. Un interruttore e non un codice: su un
    // sito statico col sorgente pubblico un controllo di licenza non
    // protegge niente, e fingere il contrario sarebbe peggio.
    modalitaPT: false,
    // v7: l'allineamento delle modalita' gira una volta sola. Rifarlo a ogni
    // avvio rimetterebbe a "solo ripetizioni" un esercizio che l'utente ha
    // deliberatamente riportato a "peso x ripetizioni".
    allineatoV7: false,
  },
  groups: [],
  customExercises: [],
  routines: [],
  sessions: [],
  // v8: peso, pliche e circonferenze nel tempo.
  misure: [],
  // v9: cosa e' entrato con l'ultima programmazione ricevuta, per poterla
  // annullare finche' non ci si e' allenati. Null quando non c'e' niente da
  // annullare.
  ultimaImportazione: null,
  active: null,
});

let state;
let daConsolidare = false;
const listeners = new Set();

function leggi() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return vuoto();
    const parsed = JSON.parse(raw);
    // Se arriva da uno schema precedente, la versione migrata va riscritta
    // subito: altrimenti su disco resterebbe il formato vecchio finche' non
    // capita una modifica, e ogni avvio rifarebbe la stessa conversione.
    if (parsed.v !== SCHEMA) daConsolidare = true;
    return migra(parsed);
  } catch (err) {
    console.warn('stato illeggibile, riparto da zero', err);
    return vuoto();
  }
}

state = leggi();
if (daConsolidare) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch { /* spazio esaurito: si continua comunque coi dati in memoria */ }
}

/**
 * Normalizza uno stato di schema precedente (o corrotto) a quello corrente.
 *
 * Da v1 a v2 non si perde nulla: gli esercizi senza `mode` diventano
 * "peso × ripetizioni", che e' cio' che erano implicitamente, e le schede
 * senza `archived` risultano attive. La funzione e' idempotente, quindi
 * rieseguirla su dati gia' migrati non fa danni.
 */
function migra(data) {
  const base = vuoto();
  if (!data || typeof data !== 'object') return base;

  const voceScheda = (item) => ({
    ...item,
    // v6: due recuperi distinti. Prima ce n'era uno solo, che partiva anche
    // dopo l'ultima serie: per non cambiare il comportamento di chi ha gia'
    // delle schede, il recupero verso il prossimo esercizio eredita quel
    // valore invece di azzerarsi.
    restNext: item.restNext ?? item.rest ?? 90,
    mode: item.mode || MODO_DEFAULT,
    time: item.time ?? 45,
    technique: item.technique || null,
  });

  // v3: la scheda non e' piu' una lista piatta ma una sequenza di blocchi.
  // Un esercizio isolato diventa un blocco 'single' che lo contiene da solo,
  // cosi' la struttura e' una sola e non serve un caso speciale ovunque.
  const aBlocchi = (r) => {
    if (Array.isArray(r.blocks)) {
      return r.blocks.map((b) => ({
        ...b,
        id: b.id || uid(),
        type: b.type || 'single',
        rounds: b.rounds ?? 3,
        restInside: b.restInside ?? 0,
        restAfter: b.restAfter ?? 120,
        items: (b.items || []).map(voceScheda),
      }));
    }
    return (r.items || []).map((item) => ({
      id: uid(),
      type: 'single',
      rounds: 3,
      restInside: 0,
      restAfter: item.rest ?? 90,
      items: [voceScheda(item)],
    }));
  };

  const idGruppiEsistenti = new Set(
    (Array.isArray(data.groups) ? data.groups : []).map((g) => g.id).filter(Boolean),
  );

  const routines = (Array.isArray(data.routines) ? data.routines : []).map((r) => {
    const blocks = aBlocchi(r);
    // Un riferimento a un gruppo che non esiste piu' va sciolto qui. Le
    // versioni fra la 1.4 e la 1.5 importavano le schede ma non i gruppi:
    // le schede restavano con un groupId orfano e sparivano dall'elenco,
    // perche' non erano "senza gruppo" e non c'era nessun gruppo a
    // contenerle. Una scheda non deve mai poter diventare invisibile.
    const gruppoValido = r.groupId && idGruppiEsistenti.has(r.groupId);
    // Se ho sciolto un riferimento rotto, lo stato va riscritto: altrimenti
    // resterebbe sporco su disco e la sanatoria si ripeterebbe a ogni avvio.
    if (r.groupId && !gruppoValido) daConsolidare = true;
    const copia = {
      ...r,
      archived: r.archived === true,
      // v4: una scheda puo' appartenere a un gruppo (un mesociclo).
      groupId: gruppoValido ? r.groupId : null,
      blocks,
    };
    delete copia.items;   // la lista piatta non serve piu'
    return copia;
  });

  const groups = (Array.isArray(data.groups) ? data.groups : []).map((g) => ({
    ...g,
    id: g.id || uid(),
    progression: { ...PROGRESSIONE_DEFAULT, ...(g.progression || {}) },
    // v5: l'ordine delle schede dentro il gruppo, che ora guida anche la
    // rotazione. Vuoto = si usa l'ordine di creazione.
    order: Array.isArray(g.order) ? g.order : [],
  }));

  // v5: esercizi creati dall'utente, per quello che il catalogo non ha.
  const customExercises = (Array.isArray(data.customExercises) ? data.customExercises : [])
    .map((e) => ({ ...e, i: e.i || `u-${uid()}`, custom: true }));

  const voceSessione = (e) => ({
    ...e,
    mode: e.mode || MODO_DEFAULT,
    technique: e.technique || null,
    sets: (e.sets || []).map((s) => ({ seconds: 0, extra: [], ...s })),
  });

  // Anche le sessioni passano a blocchi: quelle vecchie diventano un blocco
  // 'single' per esercizio, che e' esattamente com'erano state svolte.
  const aBlocchiSessione = (s) => {
    if (Array.isArray(s.blocks)) {
      return s.blocks.map((b) => ({
        ...b,
        id: b.id || uid(),
        type: b.type || 'single',
        entries: (b.entries || []).map(voceSessione),
      }));
    }
    return (s.entries || []).map((e) => ({
      id: uid(), type: 'single', rounds: 1, restInside: 0, restAfter: 0,
      entries: [voceSessione(e)],
    }));
  };

  const sessions = (Array.isArray(data.sessions) ? data.sessions : []).map((s) => ({
    ...s,
    blocks: aBlocchiSessione(s),
  }));

  // v8: le misurazioni del corpo, dalla piu' recente alla piu' vecchia.
  const misure = (Array.isArray(data.misure) ? data.misure : [])
    .filter((m) => m && m.data)
    .map((m) => ({
      id: m.id || uid(),
      data: m.data,
      peso: Number(m.peso) || null,
      pliche: m.pliche && typeof m.pliche === 'object' ? m.pliche : {},
      circonferenze: m.circonferenze && typeof m.circonferenze === 'object' ? m.circonferenze : {},
      note: m.note || '',
    }))
    .sort((a, b) => String(b.data).localeCompare(String(a.data)));

  const active = data.active && typeof data.active === 'object'
    ? { ...data.active, blocks: aBlocchiSessione(data.active) }
    : null;

  return {
    v: SCHEMA,
    settings: {
      ...base.settings,
      ...(data.settings || {}),
      profilo: { ...base.settings.profilo, ...(data.settings?.profilo || {}) },
    },
    groups,
    customExercises,
    routines,
    sessions,
    misure,
    ultimaImportazione: data.ultimaImportazione || null,
    active,
  };
}

/**
 * Tutti gli esercizi di una sessione o scheda, appiattiti.
 *
 * Statistiche, record e riepiloghi ragionano per esercizio e non gli importa
 * come sono raggruppati: questo evita di ripetere due cicli annidati ovunque.
 */
export const entriesDi = (sessione) =>
  (sessione.blocks || []).flatMap((b) => b.entries || []);

export const itemsDi = (scheda) =>
  (scheda.blocks || []).flatMap((b) => b.items || []);

/* --- Gruppi (mesocicli) ---------------------------------------------------- */

export const getGroups = () => state.groups;
export const getGroup = (id) => state.groups.find((g) => g.id === id) || null;

export function saveGroup(gruppo) {
  const now = new Date().toISOString();
  if (gruppo.id) {
    const i = state.groups.findIndex((g) => g.id === gruppo.id);
    if (i >= 0) state.groups[i] = { ...state.groups[i], ...gruppo, updatedAt: now };
  } else {
    gruppo.id = uid();
    gruppo.createdAt = now;
    gruppo.updatedAt = now;
    // Il ciclo parte da oggi: e' da qui che si contano le settimane per
    // progressione e scarichi.
    gruppo.progression = {
      ...PROGRESSIONE_DEFAULT,
      ...(gruppo.progression || {}),
      startedAt: gruppo.progression?.startedAt || now,
    };
    state.groups.unshift(gruppo);
  }
  salva();
  return gruppo.id;
}

/** Elimina il gruppo. Le schede dentro restano, semplicemente senza gruppo. */
export function deleteGroup(id) {
  state.groups = state.groups.filter((g) => g.id !== id);
  for (const r of state.routines) {
    if (r.groupId === id) r.groupId = null;
  }
  salva();
}

/**
 * Schede di un gruppo, nell'ordine deciso dall'utente.
 *
 * L'ordine e' una lista di id sul gruppo. Chi non compare in quella lista
 * (una scheda appena aggiunta) finisce in fondo, cosi' non sparisce mai.
 */
export function getRoutinesOfGroup(groupId) {
  const dentro = state.routines.filter((r) => r.groupId === groupId && !r.archived);
  const g = getGroup(groupId);
  const ordine = g?.order || [];
  return [...dentro].sort((a, b) => {
    const ia = ordine.indexOf(a.id);
    const ib = ordine.indexOf(b.id);
    if (ia !== -1 || ib !== -1) {
      return (ia === -1 ? Infinity : ia) - (ib === -1 ? Infinity : ib);
    }
    // Nessun ordine impostato: si va per data di creazione, dalla piu'
    // vecchia. Le schede stanno in `state.routines` dalla piu' recente
    // (ci finiscono con unshift), e senza questo si vedrebbe C, B, A.
    return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
  });
}

/** Sposta una scheda su (-1) o giu' (+1) dentro il suo gruppo. */
/**
 * Sposta una scheda da una posizione all'altra dentro il gruppo.
 * Usato dal trascinamento, che ragiona per posizioni e non per passi.
 */
export function riordinaGruppo(groupId, da, a) {
  const g = getGroup(groupId);
  if (!g) return;
  const ids = getRoutinesOfGroup(groupId).map((r) => r.id);
  if (da < 0 || a < 0 || da >= ids.length || a >= ids.length || da === a) return;
  const [spostato] = ids.splice(da, 1);
  ids.splice(a, 0, spostato);
  g.order = ids;
  g.updatedAt = new Date().toISOString();
  salva();
}

/** Sposta un blocco dentro una scheda, da una posizione all'altra. */
export function riordinaBlocchi(routineId, da, a) {
  const r = getRoutine(routineId);
  if (!r || !Array.isArray(r.blocks)) return;
  if (da < 0 || a < 0 || da >= r.blocks.length || a >= r.blocks.length || da === a) return;
  const [spostato] = r.blocks.splice(da, 1);
  r.blocks.splice(a, 0, spostato);
  salva();
}

/** Sposta un esercizio dentro un blocco a giri (superserie, circuito). */
export function riordinaDentroBlocco(routineId, bi, da, a) {
  const r = getRoutine(routineId);
  const b = r?.blocks?.[bi];
  if (!b || !Array.isArray(b.items)) return;
  if (da < 0 || a < 0 || da >= b.items.length || a >= b.items.length || da === a) return;
  const [spostato] = b.items.splice(da, 1);
  b.items.splice(a, 0, spostato);
  salva();
}

export function spostaInGruppo(groupId, routineId, delta) {
  const g = getGroup(groupId);
  if (!g) return;
  // Riparto dall'ordine effettivo: cosi' anche le schede mai ordinate
  // prendono una posizione stabile al primo spostamento.
  const ids = getRoutinesOfGroup(groupId).map((r) => r.id);
  const i = ids.indexOf(routineId);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  g.order = ids;
  g.updatedAt = new Date().toISOString();
  salva();
}

/**
 * Schede fuori dai gruppi.
 *
 * Comprende anche le orfane, cioe' quelle che puntano a un gruppo non piu'
 * esistente: la migrazione le sana all'avvio, ma se un gruppo viene tolto
 * mentre l'app e' aperta questa rete impedisce che spariscano dalla vista.
 */
export const getUngroupedRoutines = () => {
  const esistenti = new Set(state.groups.map((g) => g.id));
  return state.routines.filter(
    (r) => !r.archived && (!r.groupId || !esistenti.has(r.groupId)),
  );
};

/** Fa ripartire il conteggio delle settimane da oggi. */
export function riavviaCiclo(groupId) {
  const g = getGroup(groupId);
  if (!g) return;
  g.progression = { ...normProg(g.progression), startedAt: new Date().toISOString() };
  salva();
}

/* --- Esercizi personalizzati ----------------------------------------------- */

/**
 * Esercizi creati dall'utente, per quello che il catalogo non ha.
 *
 * Vivono qui insieme agli allenamenti, non nel catalogo: cosi' finiscono
 * automaticamente nel backup, e restano tuoi anche quando il dataset degli
 * esercizi viene aggiornato.
 *
 * L'identificativo ha il prefisso "u-" per non collidere mai con quelli del
 * catalogo, che sono numerici a quattro cifre.
 */
export const getCustomExercises = () => state.customExercises;

export const getCustomExercise = (id) =>
  state.customExercises.find((e) => e.i === id) || null;

export function saveCustomExercise(ex) {
  const now = new Date().toISOString();
  const pulito = {
    i: ex.i || `u-${uid()}`,
    n: (ex.n || '').trim(),
    b: ex.b || 'chest',
    e: ex.e || 'body weight',
    t: ex.t || 'pectorals',
    note: (ex.note || '').trim(),
    custom: true,
    updatedAt: now,
  };
  const i = state.customExercises.findIndex((x) => x.i === pulito.i);
  if (i >= 0) {
    state.customExercises[i] = { ...state.customExercises[i], ...pulito };
  } else {
    pulito.createdAt = now;
    state.customExercises.unshift(pulito);
  }
  salva();
  return pulito.i;
}

/**
 * Elimina un esercizio personalizzato.
 *
 * Schede e diario non si rompono: salvano gia' il nome al loro interno, e
 * continuano a mostrarlo. Perde solo il collegamento alla scheda dettaglio.
 */
export function deleteCustomExercise(id) {
  state.customExercises = state.customExercises.filter((e) => e.i !== id);
  salva();
}

/** Dove e' usato un esercizio personalizzato, per avvisare prima di eliminarlo. */
export function usiDiEsercizio(exId) {
  const schede = state.routines.filter(
    (r) => itemsDi(r).some((i) => i.exId === exId),
  ).length;
  const allenamenti = state.sessions.filter(
    (s) => entriesDi(s).some((e) => e.exId === exId),
  ).length;
  return { schede, allenamenti };
}

/* --- Quando ho fatto l'ultima volta --------------------------------------- */

/** Data dell'ultimo allenamento svolto con una scheda, o null. */
export function ultimoAllenamento(routineId) {
  for (const s of state.sessions) {
    if (s.routineId === routineId) return s.endedAt || s.startedAt;
  }
  return null;
}

/**
 * Stato di un gruppo a colpo d'occhio: per ogni scheda quando l'hai fatta
 * l'ultima volta, e quale tocca adesso.
 *
 * "Quale tocca" e' la scheda ferma da piu' tempo, con le mai svolte in cima:
 * e' la risposta alla domanda "cosa ho gia' fatto e cosa mi manca".
 */
export function statoGruppo(groupId) {
  const schede = getRoutinesOfGroup(groupId).map((r) => ({
    routine: r,
    ultimo: ultimoAllenamento(r.id),
  }));

  // La prossima segue l'ordine impostato: e' cosi' che funziona una
  // divisione di allenamenti, si girano in sequenza. Trovo l'ultima svolta
  // in assoluto e propongo quella che viene dopo, tornando in cima a fine
  // giro. Se non ne ho mai fatta nessuna, si parte dalla prima.
  let prossima = schede[0] || null;
  const svolte = schede.filter((x) => x.ultimo);
  if (svolte.length) {
    const ultimaFatta = svolte.reduce(
      (best, x) => (new Date(x.ultimo) > new Date(best.ultimo) ? x : best),
    );
    const i = schede.findIndex((x) => x.routine.id === ultimaFatta.routine.id);
    prossima = schede[(i + 1) % schede.length];
  }

  const g = getGroup(groupId);
  const settimana = g ? settimanaCorrente(g.progression) : 0;

  return {
    schede,
    prossima: prossima?.routine || null,
    settimana,
    scarico: g ? eScarico(g.progression, settimana) : false,
  };
}

/**
 * La coda dei prossimi allenamenti, in ordine di rotazione.
 *
 * Serve alla schermata di oggi: non basta sapere qual e' il prossimo, si
 * vuole vedere dove si sta andando. Le schede fuori da un gruppo non hanno
 * una rotazione — nessuno ha detto in che ordine vadano — quindi finiscono
 * in fondo senza pretendere di essere "le prossime".
 */
export function prossimiAllenamenti(quanti = 4) {
  const coda = [];

  for (const g of state.groups) {
    const stato = statoGruppo(g.id);
    if (!stato.schede.length) continue;

    // Dalla prossima in poi, girando in tondo: e' il senso di una divisione.
    const ordinate = stato.schede.map((x) => x.routine);
    const da = Math.max(0, ordinate.findIndex((r) => r.id === stato.prossima?.id));
    for (let k = 0; k < Math.min(quanti, ordinate.length); k++) {
      const r = ordinate[(da + k) % ordinate.length];
      coda.push({
        routine: r,
        gruppo: g,
        settimana: stato.settimana,
        scarico: stato.scarico,
        ultimo: stato.schede.find((x) => x.routine.id === r.id)?.ultimo || null,
        posizione: k,
        inRotazione: true,
      });
    }
  }

  // Il primo posto va al gruppo con la rotazione piu' "in ritardo": quello
  // dove e' passato piu' tempo dall'ultimo allenamento.
  coda.sort((a, b) => {
    if (a.posizione !== b.posizione) return a.posizione - b.posizione;
    const ta = a.ultimo ? new Date(a.ultimo).getTime() : 0;
    const tb = b.ultimo ? new Date(b.ultimo).getTime() : 0;
    return ta - tb;
  });

  // Le schede fuori da un gruppo servono come ripiego per chi non usa i
  // gruppi, ma NON fanno parte di nessuna rotazione: marcarle permette a chi
  // le mostra di non spacciarle per "i prossimi".
  const senzaGruppo = state.routines
    .filter((r) => !r.archived && !r.groupId)
    .map((r) => ({
      routine: r, gruppo: null, settimana: 0, scarico: false,
      ultimo: ultimoAllenamento(r.id), posizione: 99, inRotazione: false,
    }));

  return [...coda, ...senzaGruppo].slice(0, quanti);
}

/**
 * Come si e' mosso il peso dentro un periodo, tipicamente il mesociclo in
 * corso.
 *
 * Guardare il peso "da sempre" dice poco quando la programmazione cambia
 * obiettivo ogni due mesi: quello che interessa e' come si e' mosso DENTRO
 * questo blocco, dove l'intenzione era una sola.
 */
export function pesoNelPeriodo(dallaData) {
  const da = dallaData ? String(dallaData).slice(0, 10) : null;
  const punti = getMisureCronologiche()
    .filter((m) => Number(m.peso) > 0 && (!da || String(m.data) >= da))
    .map((m) => ({ data: m.data, valore: Number(m.peso) }));
  return punti;
}

/* --- Lavoro precedente su un esercizio ------------------------------------ */

/**
 * Le ultime esecuzioni di un esercizio, dalla piu' recente alla piu' vecchia.
 *
 * E' quello che serve al motore di progressione ora che ricalcola invece di
 * fidarsi dei contatori: per capire se ti sei bloccato non basta l'ultima
 * volta, servono le ultime volte. `targetReps` viaggia con ogni esecuzione
 * perche' l'obiettivo puo' essere cambiato nel frattempo, e una seduta va
 * giudicata con l'obiettivo che aveva allora.
 *
 * Si guarda prima dentro la stessa scheda: lo stesso esercizio in due schede
 * diverse ha spesso obiettivi diversi (5 pesanti in una, 12 leggeri
 * nell'altra), e mescolarli darebbe suggerimenti sbagliati. Solo se non
 * trova nulla allarga a tutto lo storico.
 */
export function storicoEsecuzioni(exId, routineId = null, quante = 6) {
  const raccogli = (soloScheda) => {
    const fuori = [];
    for (const s of state.sessions) {
      if (soloScheda && s.routineId !== routineId) continue;
      for (const e of entriesDi(s)) {
        if (e.exId !== exId || !e.sets.length) continue;
        const migliore = migliorSerieTra(e.sets, e.mode) || e.sets[0];
        fuori.push({
          date: s.endedAt || s.startedAt,
          mode: e.mode,
          weight: migliore.weight,
          reps: migliore.reps,
          seconds: migliore.seconds,
          sets: e.sets,
          targetReps: e.targetReps || '',
          tutteInCima: e.tutteInCima === true,
        });
        if (fuori.length >= quante) return fuori;
      }
    }
    return fuori;
  };
  const dentro = routineId ? raccogli(true) : [];
  return dentro.length ? dentro : raccogli(false);
}

/**
 * Com'e' andata l'ultima volta su questo esercizio.
 *
 * Cerca prima dentro la stessa scheda: lo stesso esercizio in due schede
 * diverse ha spesso obiettivi diversi (5 pesanti in una, 12 leggeri
 * nell'altra), e mescolarli darebbe suggerimenti sbagliati. Solo se non
 * trova nulla allarga a tutto lo storico.
 */
function salva() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (err) {
    // Quota superata: e' l'unico errore realistico qui.
    console.error('salvataggio fallito', err);
    throw new Error(
      'Spazio esaurito nel browser. Esporta i dati e rimuovi qualche allenamento vecchio.',
    );
  }
  listeners.forEach((fn) => fn(state));
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const getState = () => state;
export const getSettings = () => state.settings;

export function setSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  salva();
}

/**
 * Allineamento una tantum delle schede gia' esistenti (v7).
 *
 * Due cose che ora il catalogo sa dire da solo, e che prima andavano scelte a
 * mano esercizio per esercizio: che un esercizio e' a corpo libero, e che si
 * fa un lato per volta.
 *
 * Va chiamata DOPO che il catalogo e' stato caricato — prima, getExercise()
 * non saprebbe rispondere e non cambierebbe niente. E gira una volta sola:
 * ripeterla rimetterebbe a "solo ripetizioni" un esercizio che l'utente ha
 * deliberatamente riportato a "peso × ripetizioni".
 *
 * Sul corpo libero e' volutamente prudente: se su quell'esercizio hai gia'
 * registrato un peso, la modalita' non si tocca. Vuol dire che ti alleni con
 * la cintura zavorrata, e il peso conta davvero.
 */
export function allineaModalita() {
  if (state.settings.allineatoV7) return { modalita: 0, lati: 0 };

  const conPeso = new Set();
  for (const s of state.sessions) {
    for (const e of entriesDi(s)) {
      if ((e.sets || []).some((x) => Number(x.weight) > 0)) conPeso.add(e.exId);
    }
  }

  let modalita = 0;
  let lati = 0;
  for (const r of state.routines) {
    for (const b of r.blocks || []) {
      for (const item of b.items || []) {
        const ex = getExercise(item.exId);
        if (!ex) continue;

        if (item.perLato === undefined && eUnilaterale(ex)) {
          item.perLato = true;
          lati += 1;
        }
        if (item.mode === 'weight_reps' && eCorpoLibero(ex) && !conPeso.has(item.exId)) {
          item.mode = 'reps';
          modalita += 1;
        }
      }
    }
  }

  state.settings = { ...state.settings, allineatoV7: true };
  salva();
  return { modalita, lati };
}

/* --- Programmazione ricevuta dall'allenatore ------------------------------- */

/**
 * Cosa succederebbe importando questa programmazione, prima di farlo.
 *
 * Serve a mostrare all'atleta la conseguenza prima che la subisca: cosa
 * entra, e soprattutto cosa si sposta. Nessuno deve scoprire che le sue
 * schede sono finite in archivio dopo che ci sono finite.
 */
export function anteprimaProgrammazione(prog) {
  const giaImportata = prog.pacchetto
    && state.ultimaImportazione?.pacchetto === prog.pacchetto;

  return {
    da: prog.da,
    gruppo: prog.gruppo?.name || null,
    schede: prog.schede.map((s) => s.name),
    misure: prog.misure.length,
    // Tutte le schede attive vanno in archivio, comprese quelle che si e'
    // fatto da se': se ti appoggi a un allenatore, segui l'allenatore.
    daArchiviare: state.routines.filter((r) => !r.archived).map((r) => r.name),
    giaImportata,
  };
}

/**
 * Applica la programmazione.
 *
 * Tre cose, in quest'ordine: le schede attuali vanno in archivio, il
 * mesociclo nuovo diventa quello corrente con le settimane azzerate a oggi,
 * e le misure prese dall'allenatore si aggiungono a quelle che ci sono.
 *
 * Quello che NON succede e' altrettanto importante: gli allenamenti
 * registrati non vengono toccati da niente. Il file non li contiene proprio.
 */
export function applicaProgrammazione(prog) {
  const adesso = new Date().toISOString();

  // 1. In archivio quello che c'era, segnandosi quali erano attive: senza
  //    questo elenco l'annullamento non saprebbe cosa riattivare.
  const archiviate = state.routines.filter((r) => !r.archived).map((r) => r.id);
  for (const r of state.routines) {
    if (!r.archived) {
      r.archived = true;
      r.archivedAt = adesso;
    }
  }

  // 2. Il mesociclo nuovo. Gli id vengono riscritti: due atleti dello stesso
  //    allenatore riceverebbero lo stesso file, e id uguali su dispositivi
  //    diversi si scontrerebbero al primo scambio.
  const mappa = new Map();
  const gruppoId = uid();
  const schedeNuove = prog.schede.map((s) => {
    const nuovo = uid();
    mappa.set(s.id, nuovo);
    return {
      ...s,
      id: nuovo,
      groupId: prog.gruppo ? gruppoId : null,
      archived: false,
      createdAt: adesso,
      blocks: (s.blocks || []).map((b) => ({
        ...b,
        id: uid(),
        items: (b.items || []).map((i) => ({ ...i })),
      })),
    };
  });

  let gruppoNuovo = null;
  if (prog.gruppo) {
    gruppoNuovo = {
      ...prog.gruppo,
      id: gruppoId,
      createdAt: adesso,
      order: (prog.gruppo.order || [])
        .map((vecchio) => mappa.get(vecchio))
        .filter(Boolean),
      progression: {
        ...PROGRESSIONE_DEFAULT,
        ...(prog.gruppo.progression || {}),
        // Le settimane ripartono da oggi: e' il senso di aprire un blocco
        // nuovo, e usare la data dell'allenatore farebbe maturare scarichi e
        // progressioni con tempi che l'atleta non capirebbe.
        startedAt: adesso,
      },
    };
    if (!gruppoNuovo.order.length) gruppoNuovo.order = schedeNuove.map((s) => s.id);
    state.groups.unshift(gruppoNuovo);
  }

  state.routines = [...schedeNuove, ...state.routines];

  // 3. Le misure dell'allenatore si aggiungono. Se ne esiste gia' una in
  //    quella data si fondono i campi invece di sostituirla: l'atleta puo'
  //    essersi pesato lo stesso giorno in cui l'allenatore ha preso le pliche.
  const misureAggiunte = [];
  for (const m of prog.misure) {
    const esistente = state.misure.find((x) => x.data === m.data);
    if (esistente) {
      esistente.pliche = { ...esistente.pliche, ...(m.pliche || {}) };
      esistente.circonferenze = { ...esistente.circonferenze, ...(m.circonferenze || {}) };
      if (Number(m.peso) > 0 && !(Number(esistente.peso) > 0)) esistente.peso = Number(m.peso);
    } else {
      const nuova = {
        id: uid(),
        data: m.data,
        peso: Number(m.peso) || null,
        pliche: m.pliche || {},
        circonferenze: m.circonferenze || {},
        note: m.note || '',
      };
      state.misure.push(nuova);
      misureAggiunte.push(nuova.id);
    }
  }
  state.misure.sort((a, b) => String(b.data).localeCompare(String(a.data)));

  state.ultimaImportazione = {
    quando: adesso,
    pacchetto: prog.pacchetto || null,
    da: prog.da,
    archiviate,
    gruppoAggiunto: gruppoNuovo?.id || null,
    schedeAggiunte: schedeNuove.map((s) => s.id),
    misureAggiunte,
  };

  salva();
  return {
    schede: schedeNuove.length,
    gruppo: gruppoNuovo?.name || null,
    misure: misureAggiunte.length,
    archiviate: archiviate.length,
  };
}

/**
 * Si puo' ancora annullare l'ultima programmazione?
 *
 * Finche' non ci si e' allenati con essa. Dopo il primo allenamento
 * disfare farebbe piu' danni che bene: bisognerebbe decidere cosa fare di
 * quel lavoro, e non c'e' una risposta giusta.
 */
export function siPuoAnnullare() {
  const u = state.ultimaImportazione;
  if (!u) return false;
  const suoi = new Set(u.schedeAggiunte);
  return !state.sessions.some((s) => suoi.has(s.routineId));
}

/** Rimette le cose com'erano prima dell'ultima programmazione ricevuta. */
export function annullaProgrammazione() {
  const u = state.ultimaImportazione;
  if (!u || !siPuoAnnullare()) return false;

  const daTogliere = new Set(u.schedeAggiunte);
  state.routines = state.routines.filter((r) => !daTogliere.has(r.id));
  if (u.gruppoAggiunto) {
    state.groups = state.groups.filter((g) => g.id !== u.gruppoAggiunto);
  }
  const misureTolte = new Set(u.misureAggiunte);
  state.misure = state.misure.filter((m) => !misureTolte.has(m.id));

  const daRiattivare = new Set(u.archiviate);
  for (const r of state.routines) {
    if (daRiattivare.has(r.id)) {
      r.archived = false;
      delete r.archivedAt;
    }
  }

  state.ultimaImportazione = null;
  salva();
  return true;
}

export const ultimaImportazione = () => state.ultimaImportazione;

/* --- Misure del corpo ------------------------------------------------------ */

/** Dalla piu' recente alla piu' vecchia. */
export const getMisure = () => state.misure;

/** Dalla piu' vecchia alla piu' recente: l'ordine che vogliono i grafici. */
export const getMisureCronologiche = () => [...state.misure].reverse();

export const getMisura = (id) => state.misure.find((m) => m.id === id) || null;

/**
 * La misurazione immediatamente precedente a una data.
 *
 * Serve al controllo dei valori sospetti: un dato si giudica anomalo solo
 * rispetto a quello che c'era prima, non rispetto a una media.
 */
export function misuraPrecedenteA(data, escludiId = null) {
  return getMisureCronologiche()
    .filter((m) => m.id !== escludiId && String(m.data) < String(data))
    .pop() || null;
}

export function saveMisura(misura) {
  const pulita = {
    id: misura.id || uid(),
    data: misura.data,
    peso: Number(misura.peso) || null,
    // I campi lasciati in bianco non entrano: uno zero finto verrebbe letto
    // come una plica di zero millimetri e falserebbe le stime.
    pliche: soloNumeri(misura.pliche),
    circonferenze: soloNumeri(misura.circonferenze),
    note: (misura.note || '').trim(),
  };
  const i = state.misure.findIndex((m) => m.id === pulita.id);
  if (i >= 0) state.misure[i] = pulita; else state.misure.push(pulita);
  state.misure.sort((a, b) => String(b.data).localeCompare(String(a.data)));
  salva();
  return pulita;
}

const soloNumeri = (obj) => {
  const fuori = {};
  for (const [k, v] of Object.entries(obj || {})) {
    const n = typeof v === 'string' ? parseNum(v) : Number(v);
    if (Number.isFinite(n) && n > 0) fuori[k] = n;
  }
  return fuori;
};

export function deleteMisura(id) {
  state.misure = state.misure.filter((m) => m.id !== id);
  salva();
}

/** L'ultimo peso registrato, da qualunque misurazione. */
export function ultimoPeso() {
  const m = state.misure.find((x) => Number(x.peso) > 0);
  return m ? { peso: m.peso, data: m.data } : null;
}

/**
 * Se e' ora di ricordare all'utente di pesarsi.
 *
 * Conta dall'ultima PESATA, non dall'ultimo promemoria: se ti sei pesato
 * ieri di tua iniziativa, non ha senso chiedertelo di nuovo domani.
 */
export function vaRicordatoIlPeso(adesso = new Date()) {
  const ogni = state.settings.ricordaPesoOgni;
  if (!ogni || ogni < 1) return false;

  const ultimo = ultimoPeso();
  const riferimento = ultimo?.data || state.settings.ultimoPromemoriaPeso;
  // Mai pesato e mai avvisato: si aspetta che ci sia almeno un allenamento,
  // altrimenti il promemoria arriva prima ancora di aver usato l'app.
  if (!riferimento) return state.sessions.length > 0;

  const giorni = Math.floor((adesso - new Date(riferimento)) / 86400000);
  return giorni >= ogni;
}

export function segnaPromemoriaPeso(adesso = new Date()) {
  state.settings = { ...state.settings, ultimoPromemoriaPeso: adesso.toISOString() };
  salva();
}

/* --- Schede --------------------------------------------------------------- */

/** Solo le schede attive: quelle archiviate si chiedono a parte. */
export const getRoutines = () => state.routines.filter((r) => !r.archived);
export const getArchivedRoutines = () => state.routines.filter((r) => r.archived);
export const getAllRoutines = () => state.routines;
export const getRoutine = (id) => state.routines.find((r) => r.id === id) || null;

/** Archivia o riporta fra le attive. Usato per i mesocicli. */
export function setArchived(id, valore) {
  const r = getRoutine(id);
  if (!r) return;
  r.archived = !!valore;
  r.updatedAt = new Date().toISOString();
  salva();
}

/**
 * Copia una scheda. Serve alla periodizzazione: si riparte dal mesociclo
 * precedente e si ritocca, invece di ricostruirlo da zero.
 */
export function duplicateRoutine(id, nuovoNome) {
  const orig = getRoutine(id);
  if (!orig) return null;
  const now = new Date().toISOString();
  const copia = {
    ...structuredClone(orig),
    id: uid(),
    name: nuovoNome || `${orig.name} (copia)`,
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
  state.routines.unshift(copia);
  salva();
  return copia.id;
}

export function saveRoutine(routine) {
  const now = new Date().toISOString();
  if (routine.id) {
    const i = state.routines.findIndex((r) => r.id === routine.id);
    if (i >= 0) state.routines[i] = { ...state.routines[i], ...routine, updatedAt: now };
  } else {
    routine.id = uid();
    routine.createdAt = now;
    routine.updatedAt = now;
    state.routines.unshift(routine);
  }
  registraNellOrdine(routine.id, routine.groupId);
  salva();
  return routine.id;
}

/**
 * Accoda una scheda in fondo all'ordine del suo gruppo.
 *
 * Serve a fissare la sequenza appena la scheda entra nel gruppo: appoggiarsi
 * alla data di creazione non basta, perche' schede create nello stesso
 * istante risulterebbero pari e l'ordine ballerebbe.
 */
function registraNellOrdine(routineId, groupId) {
  if (!groupId) return;
  const g = getGroup(groupId);
  if (!g) return;
  g.order = g.order || [];
  if (!g.order.includes(routineId)) g.order.push(routineId);
}

export function deleteRoutine(id) {
  state.routines = state.routines.filter((r) => r.id !== id);
  salva();
}

/* --- Sessione in corso ---------------------------------------------------- */

export const getActive = () => state.active;

/** Serie vuota, con le sotto-righe richieste dall'eventuale tecnica. */
export function serieVuota(technique, iniziali = null) {
  return {
    weight: iniziali?.weight != null ? String(iniziali.weight) : '',
    reps: iniziali?.reps != null ? String(iniziali.reps) : '',
    seconds: iniziali?.seconds != null ? String(iniziali.seconds) : '',
    done: false,
    extra: Array.from({ length: quanteSottoRighe(technique) },
      () => ({ weight: '', reps: '' })),
  };
}

/**
 * Valori con cui nascono le serie: l'ultima esecuzione, con la progressione
 * gia' applicata. Null se non c'e' storico — al primo allenamento non c'e'
 * niente da proporre e i campi restano vuoti.
 */
const equipaggiamentoDi = (exId) => getExercise(exId)?.e || '';

function suggerimentoIniziale(item, routine) {
  const storico = storicoEsecuzioni(item.exId, routine?.id || null);
  if (!storico.length) return null;
  const gruppo = routine?.groupId ? getGroup(routine.groupId) : null;
  const s = suggerisci({
    storico,
    prog: normProg(item.progression || gruppo?.progression),
    equipment: equipaggiamentoDi(item.exId),
    mode: item.mode || MODO_DEFAULT,
    repRange: rangeRipetizioni(item.reps),
  });
  return { weight: s.weight, reps: s.reps, seconds: s.seconds };
}

/** Avvia una sessione. `routine` puo' essere null per un allenamento libero. */
export function startSession(routine = null) {
  const gruppo = routine?.groupId ? getGroup(routine.groupId) : null;
  const prog = normProg(gruppo?.progression);
  const settimana = gruppo ? settimanaCorrente(prog) : 0;
  const scarico = gruppo ? eScarico(prog, settimana) : false;

  // Nello scarico si tagliano le serie: il carico resta, cambia il volume.
  const serieDopoScarico = (n) => {
    if (!scarico || !prog.deloadVolumePct) return n;
    return Math.max(1, Math.round(n * (1 - prog.deloadVolumePct / 100)));
  };

  state.active = {
    id: uid(),
    routineId: routine?.id || null,
    groupId: routine?.groupId || null,
    name: routine?.name || 'Allenamento libero',
    startedAt: new Date().toISOString(),
    settimana,
    scarico,
    blocks: (routine?.blocks || []).map((b) => {
      // In un gruppo il numero di serie lo detta il blocco: un circuito da
      // 3 giri fa una serie per esercizio a ogni giro.
      const quante = aGiri(b.type) ? Math.max(1, b.rounds || 3) : null;
      const giri = quante !== null ? serieDopoScarico(quante) : null;
      return {
        id: uid(),
        type: b.type || 'single',
        rounds: b.rounds ?? 3,
        restInside: b.restInside ?? 0,
        restAfter: b.restAfter ?? 120,
        entries: (b.items || []).map((item) => ({
          exId: item.exId,
          name: item.name,
          mediaId: item.mediaId,
          restSec: item.rest ?? state.settings.restDefault,
          restNextSec: item.restNext ?? item.rest ?? state.settings.restDefault,
          mode: item.mode || MODO_DEFAULT,
          technique: item.technique || null,
          perLato: item.perLato === true,
          // Progressione: quella dell'esercizio se c'e', altrimenti quella
          // del gruppo. I pettorali non salgono come le gambe.
          progression: item.progression || null,
          // L'obiettivo della scheda ("8-12") resta un promemoria a parte: se
          // finisse dentro `reps` verrebbe salvato come ripetizioni effettive
          // e Number("8-12") vale NaN, cioe' una serie da zero nel diario.
          targetReps: item.reps || '',
          targetTime: item.time ?? null,
          // Le serie nascono gia' compilate con quello che hai fatto l'ultima
          // volta, progressione compresa: in palestra si corregge solo cio'
          // che cambia invece di riscrivere tutto da capo.
          sets: (() => {
            const quante = giri ?? serieDopoScarico(Math.max(1, item.sets || 3));
            const iniziali = suggerimentoIniziale(item, routine);
            return Array.from({ length: quante },
              () => serieVuota(item.technique, iniziali));
          })(),
        })),
      };
    }),
  };
  salva();
  return state.active;
}

/** Progressione da applicare a un esercizio: la sua, o quella del gruppo. */
export function progressioneDi(entry, groupId) {
  const g = groupId ? getGroup(groupId) : null;
  return normProg(entry?.progression || g?.progression);
}

/** Estremi del range di ripetizioni scritto nella scheda ("8-12" -> 8 e 12). */
export const rangeRipetizioni = parseRange;

/** Blocco di un solo esercizio, per gli allenamenti liberi. */
export function bloccoSingolo(entry) {
  return {
    id: uid(), type: 'single', rounds: 1, restInside: 0,
    restAfter: entry.restSec ?? state.settings.restDefault,
    entries: [entry],
  };
}

export function updateActive(mutator) {
  if (!state.active) return;
  mutator(state.active);
  salva();
}

export function discardActive() {
  state.active = null;
  salva();
}

/**
 * Chiude la sessione e la archivia. Le serie non spuntate vengono scartate:
 * il diario deve riflettere cio' che e' stato fatto davvero, non cio' che
 * era in programma.
 */
export function finishSession() {
  const a = state.active;
  if (!a) return null;

  const ripulisci = (e) => ({
    ...e,
    // La doppia progressione ha bisogno di sapere se il range e' stato
    // chiuso su TUTTE le serie: calcolarlo ora, con l'obiettivo ancora
    // sott'occhio, evita di doverlo ricostruire dopo dal solo storico.
    tutteInCima: (() => {
      const r = rangeRipetizioni(e.targetReps);
      if (!r) return false;
      const fatte = e.sets.filter((s) => s.done);
      return fatte.length > 0 && fatte.every((s) => parseNum(s.reps) >= r.max);
    })(),
    sets: e.sets
      // Una serie vale se e' spuntata e contiene almeno un dato: cosi'
      // vale anche un plank da 45s, che non ha ne' peso ne' ripetizioni.
      .filter((s) => s.done && (
        parseNum(s.reps) > 0 || parseNum(s.weight) > 0 || parseNum(s.seconds) > 0
      ))
      // Salvo solo le grandezze che la modalita' usa davvero: registrare
      // 45 secondi su una panca sporcherebbe i dati e i totali futuri.
      .map((s) => {
        const campi = modo(e.mode).campi;
        const base = {
          weight: campi.includes('weight') ? parseNum(s.weight) : 0,
          reps: campi.includes('reps') ? parseNum(s.reps) : 0,
          seconds: campi.includes('seconds') ? parseNum(s.seconds) : 0,
        };
        // Lo sforzo percepito, se registrato, viaggia con la scala usata.
        if (s.rpe != null) { base.rpe = Number(s.rpe); base.scalaSforzo = s.scalaSforzo || 'rpe'; }
        // Le sotto-righe di drop set e rest-pause fanno parte della serie e
        // contano nel volume: vanno conservate, non scartate.
        const extra = (s.extra || [])
          .map((x) => ({
            weight: ereditaPeso(e.technique) ? base.weight : parseNum(x.weight),
            reps: parseNum(x.reps),
          }))
          .filter((x) => x.reps > 0);
        return extra.length ? { ...base, extra } : base;
      }),
  });

  const blocks = (a.blocks || [])
    .map((b) => ({ ...b, entries: b.entries.map(ripulisci).filter((e) => e.sets.length) }))
    .filter((b) => b.entries.length > 0);

  if (blocks.length === 0) {
    state.active = null;
    salva();
    return null;
  }

  const session = {
    id: a.id,
    routineId: a.routineId,
    groupId: a.groupId || null,
    name: a.name,
    startedAt: a.startedAt,
    endedAt: new Date().toISOString(),
    settimana: a.settimana ?? 0,
    scarico: a.scarico === true,
    blocks,
  };
  state.sessions.unshift(session);
  state.active = null;
  salva();
  return session;
}

/* --- Diario --------------------------------------------------------------- */

export const getSessions = () => state.sessions;
export const getSession = (id) => state.sessions.find((s) => s.id === id) || null;

export function deleteSession(id) {
  state.sessions = state.sessions.filter((s) => s.id !== id);
  salva();
}

/* --- Metriche derivate ---------------------------------------------------- */

/**
 * Volume in kg di una serie, sotto-righe comprese.
 *
 * Un drop set e' una serie sola con piu' cali: il lavoro dei cali fa parte
 * di quella serie e va contato, altrimenti la tecnica risulterebbe meno
 * impegnativa di una serie normale.
 */
export function volumeSerieCompleta(set, entry) {
  if (escludiDalVolume(entry.technique)) return 0;
  let tot = volumeSerie(set, entry.mode);
  for (const x of set.extra || []) {
    tot += volumeSerie(
      { weight: ereditaPeso(entry.technique) ? set.weight : x.weight, reps: x.reps },
      entry.mode,
    );
  }
  return tot;
}

/** Volume in kg. Solo gli esercizi a peso × ripetizioni ne producono. */
export const sessionVolume = (session) =>
  entriesDi(session).reduce(
    (tot, e) => tot + e.sets.reduce((t, s) => t + volumeSerieCompleta(s, e), 0),
    0,
  );

export const sessionSets = (session) =>
  entriesDi(session).reduce((tot, e) => tot + e.sets.length, 0);

/** Secondi totali degli esercizi a tempo, per il tempo sotto tensione. */
export const sessionSeconds = (session) =>
  entriesDi(session).reduce(
    (tot, e) => tot + e.sets.reduce((t, s) => t + secondiSerie(s, e.mode), 0),
    0,
  );

/** Volume di un singolo esercizio dentro una sessione. */
export const entryVolume = (entry) =>
  entry.sets.reduce((t, s) => t + volumeSerieCompleta(s, entry), 0);

/** Storico di un singolo esercizio, dal piu' recente. */
export function exerciseHistory(exId) {
  const out = [];
  for (const s of state.sessions) {
    for (const e of entriesDi(s)) {
      if (e.exId !== exId) continue;
      out.push({
        date: s.endedAt || s.startedAt,
        sessionId: s.id,
        mode: e.mode || MODO_DEFAULT,
        sets: e.sets,
        volume: entryVolume(e),
        seconds: e.sets.reduce((t, x) => t + secondiSerie(x, e.mode), 0),
        best: migliorSerieTra(e.sets, e.mode),
      });
    }
  }
  return out;
}

/**
 * La serie migliore dipende da come si misura l'esercizio: il carico per la
 * sala pesi, la tenuta piu' lunga per un'isometria, le ripetizioni per il
 * corpo libero. Confrontare i chili di un plank non vorrebbe dire nulla.
 */
export function migliorSerieTra(sets, modeId) {
  const grandezza = grandezzaConfronto(modeId);
  let best = null;
  for (const x of sets) {
    const v = grandezza(x);
    if (v <= 0) continue;
    if (!best || v > grandezza(best)
        || (v === grandezza(best) && (x.reps || 0) > (best.reps || 0))) {
      best = x;
    }
  }
  return best;
}

function grandezzaConfronto(modeId) {
  switch (modeId) {
    case 'reps': return (s) => Number(s.reps) || 0;
    case 'time':
    case 'time_weight': return (s) => Number(s.seconds) || 0;
    default: return (s) => Number(s.weight) || 0;
  }
}

/**
 * Record personali di un esercizio.
 *
 * `migliorSerie` e' la serie col carico piu' alto; a parita' di carico vince
 * quella con piu' ripetizioni, altrimenti un singolo tentativo pesante ma
 * sfortunato batterebbe una serie piena allo stesso peso.
 *
 * `stimato1RM` usa la formula di Epley (peso x (1 + rip/30)): con poche
 * ripetizioni e' ragionevole, oltre le dieci diventa ottimistica, quindi
 * viene mostrata come stima e non come dato.
 */
export function exerciseRecords(exId) {
  let migliorSerie = null;
  let miglior1RM = null;
  let migliorVolume = null;
  let serieTotali = 0;
  let mode = MODO_DEFAULT;

  for (const s of state.sessions) {
    for (const e of entriesDi(s)) {
      if (e.exId !== exId) continue;
      mode = e.mode || MODO_DEFAULT;
      serieTotali += e.sets.length;

      const volume = entryVolume(e);
      if (volume > 0 && (!migliorVolume || volume > migliorVolume.volume)) {
        migliorVolume = { volume, date: s.endedAt || s.startedAt };
      }

      const best = migliorSerieTra(e.sets, mode);
      if (best) {
        const g = grandezzaConfronto(mode);
        if (!migliorSerie || g(best) > g(migliorSerie)) {
          migliorSerie = { ...best, date: s.endedAt || s.startedAt };
        }
      }

      // Il massimale stimato ha senso solo dove c'e' un carico sollevato
      // per ripetizioni: su un plank o sulle trazioni a corpo libero no.
      if (mode === 'weight_reps') {
        for (const x of e.sets) {
          const stima = stima1RM(x.weight, x.reps);
          if (stima === null) continue;
          if (!miglior1RM || stima > miglior1RM.valore) {
            miglior1RM = {
              valore: stima, weight: x.weight, reps: x.reps,
              date: s.endedAt || s.startedAt,
            };
          }
        }
      }
    }
  }
  return { migliorSerie, miglior1RM, migliorVolume, serieTotali, mode };
}

/**
 * Il carico piu' alto mai sollevato su un esercizio, o 0 se non ce n'e'.
 *
 * Serve a segnalare un primato mentre lo stai facendo, quindi guarda solo gli
 * allenamenti CHIUSI: la sessione in corso vive in `state.active` e non e'
 * ancora fra le `sessions`, che e' esattamente il confronto che vogliamo.
 */
export function recordPeso(exId) {
  let massimo = 0;
  for (const s of state.sessions) {
    for (const e of entriesDi(s)) {
      if (e.exId !== exId || e.mode !== 'weight_reps') continue;
      for (const x of e.sets) {
        const peso = Number(x.weight) || 0;
        if (peso > massimo && Number(x.reps) > 0) massimo = peso;
      }
    }
  }
  return massimo;
}

/** Record personali di tutti gli esercizi allenati, dal piu' pesante. */
export function tuttiIRecord() {
  const visti = new Map();
  for (const s of state.sessions) {
    for (const e of entriesDi(s)) {
      if (!visti.has(e.exId)) visti.set(e.exId, e.name);
    }
  }
  return [...visti.entries()]
    .map(([exId, name]) => ({ exId, name, ...exerciseRecords(exId) }))
    .filter((r) => r.migliorSerie)
    // Prima i sollevamenti ordinati per carico, poi tutto il resto: mettere
    // sulla stessa scala 100 kg e 60 secondi non avrebbe senso.
    .sort((a, b) => {
      const pesoA = a.mode === 'weight_reps' ? 1 : 0;
      const pesoB = b.mode === 'weight_reps' ? 1 : 0;
      if (pesoA !== pesoB) return pesoB - pesoA;
      if (pesoA) return (b.migliorSerie.weight || 0) - (a.migliorSerie.weight || 0);
      return (b.serieTotali || 0) - (a.serieTotali || 0);
    });
}

/* --- Esportazione e importazione ------------------------------------------ */

export function esporta() {
  return {
    app: 'palestra',
    schema: SCHEMA,
    exportedAt: new Date().toISOString(),
    data: {
      settings: state.settings,
      groups: state.groups,
      customExercises: state.customExercises,
      routines: state.routines,
      sessions: state.sessions,
      misure: state.misure,
    },
  };
}

export function scaricaBackup() {
  const blob = new Blob([JSON.stringify(esporta(), null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `palestra-backup-${stamp}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Verifica che un file caricato sia un backup plausibile. */
function validaBackup(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('Il file non è un JSON valido.');
  const d = obj.data || obj;
  if (!Array.isArray(d.routines) || !Array.isArray(d.sessions)) {
    throw new Error("Il file non sembra un backup di questa app: mancano 'routines' e 'sessions'.");
  }
  // I backup fatti con le versioni precedenti non hanno gruppi ed esercizi
  // personalizzati: vanno accettati lo stesso, semplicemente vuoti.
  return {
    ...d,
    groups: Array.isArray(d.groups) ? d.groups : [],
    customExercises: Array.isArray(d.customExercises) ? d.customExercises : [],
    misure: Array.isArray(d.misure) ? d.misure : [],
  };
}

/**
 * Importa un backup.
 *   mode 'replace' — sostituisce tutto
 *   mode 'merge'   — aggiunge solo cio' che manca, confrontando gli id
 * Ritorna un riepilogo di cosa e' stato aggiunto.
 */
export function importa(obj, mode = 'merge') {
  const d = validaBackup(obj);

  if (mode === 'replace') {
    const n = { routines: d.routines.length, sessions: d.sessions.length };
    state = migra({ ...vuoto(), ...d, active: null });
    salva();
    return { ...n, mode };
  }

  // Aggiunge solo cio' che manca, confrontando gli id: reimportare due volte
  // lo stesso file non crea doppioni.
  const mancanti = (nuovi, esistenti) => {
    const ids = new Set(esistenti.map((x) => x.id || x.i));
    return (nuovi || []).filter((x) => (x.id || x.i) && !ids.has(x.id || x.i));
  };

  const nuoveRoutine = mancanti(d.routines, state.routines);
  const nuoveSessioni = mancanti(d.sessions, state.sessions);
  const nuoviGruppi = mancanti(d.groups, state.groups);
  const nuoviEsercizi = mancanti(d.customExercises, state.customExercises);
  const nuoveMisure = mancanti(d.misure, state.misure);

  state.groups = [...nuoviGruppi, ...state.groups];
  state.customExercises = [...nuoviEsercizi, ...state.customExercises];
  state.routines = [...nuoveRoutine, ...state.routines];
  state.sessions = [...nuoveSessioni, ...state.sessions].sort(
    (a, b) => new Date(b.startedAt) - new Date(a.startedAt),
  );
  state.misure = [...nuoveMisure, ...state.misure].sort(
    (a, b) => String(b.data).localeCompare(String(a.data)),
  );
  salva();
  return {
    routines: nuoveRoutine.length,
    sessions: nuoveSessioni.length,
    groups: nuoviGruppi.length,
    customExercises: nuoviEsercizi.length,
    misure: nuoveMisure.length,
    mode,
  };
}

export function cancellaTutto() {
  state = vuoto();
  salva();
}
