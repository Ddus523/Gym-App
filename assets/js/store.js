/*
 * Stato dell'utente: schede, allenamenti registrati, sessione in corso.
 *
 * Tutto vive in localStorage — nessun account, nessun server. Il rovescio
 * della medaglia e' che svuotare i dati del browser cancella tutto: per
 * questo l'esportazione in `esporta()` non e' un accessorio ma la vera
 * rete di sicurezza, ed e' in evidenza nelle impostazioni.
 */

import { uid } from './ui.js';

const KEY = 'palestra.v1';
const SCHEMA = 1;

const vuoto = () => ({
  v: SCHEMA,
  settings: { unit: 'kg', restDefault: 90 },
  routines: [],
  sessions: [],
  active: null,
});

let state = leggi();
const listeners = new Set();

function leggi() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return vuoto();
    const parsed = JSON.parse(raw);
    return migra(parsed);
  } catch (err) {
    console.warn('stato illeggibile, riparto da zero', err);
    return vuoto();
  }
}

/** Normalizza uno stato di schema precedente (o corrotto) a quello corrente. */
function migra(data) {
  const base = vuoto();
  if (!data || typeof data !== 'object') return base;
  return {
    v: SCHEMA,
    settings: { ...base.settings, ...(data.settings || {}) },
    routines: Array.isArray(data.routines) ? data.routines : [],
    sessions: Array.isArray(data.sessions) ? data.sessions : [],
    active: data.active && typeof data.active === 'object' ? data.active : null,
  };
}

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

/* --- Schede --------------------------------------------------------------- */

export const getRoutines = () => state.routines;
export const getRoutine = (id) => state.routines.find((r) => r.id === id) || null;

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
  salva();
  return routine.id;
}

export function deleteRoutine(id) {
  state.routines = state.routines.filter((r) => r.id !== id);
  salva();
}

/* --- Sessione in corso ---------------------------------------------------- */

export const getActive = () => state.active;

/** Avvia una sessione. `routine` puo' essere null per un allenamento libero. */
export function startSession(routine = null) {
  state.active = {
    id: uid(),
    routineId: routine?.id || null,
    name: routine?.name || 'Allenamento libero',
    startedAt: new Date().toISOString(),
    entries: (routine?.items || []).map((item) => ({
      exId: item.exId,
      name: item.name,
      mediaId: item.mediaId,
      restSec: item.rest ?? state.settings.restDefault,
      // L'obiettivo della scheda ("8-12") resta un promemoria a parte: se
      // finisse dentro `reps` verrebbe salvato come ripetizioni effettive e
      // Number("8-12") vale NaN, cioe' una serie da zero nel diario.
      targetReps: item.reps || '',
      sets: Array.from({ length: Math.max(1, item.sets || 3) }, () => ({
        weight: '',
        reps: '',
        done: false,
      })),
    })),
  };
  salva();
  return state.active;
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

  const entries = a.entries
    .map((e) => ({
      ...e,
      sets: e.sets
        .filter((s) => s.done && (Number(s.reps) > 0 || Number(s.weight) > 0))
        .map((s) => ({ weight: Number(s.weight) || 0, reps: Number(s.reps) || 0 })),
    }))
    .filter((e) => e.sets.length > 0);

  if (entries.length === 0) {
    state.active = null;
    salva();
    return null;
  }

  const session = {
    id: a.id,
    routineId: a.routineId,
    name: a.name,
    startedAt: a.startedAt,
    endedAt: new Date().toISOString(),
    entries,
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

export const sessionVolume = (session) =>
  session.entries.reduce(
    (tot, e) => tot + e.sets.reduce((t, s) => t + s.weight * s.reps, 0),
    0,
  );

export const sessionSets = (session) =>
  session.entries.reduce((tot, e) => tot + e.sets.length, 0);

/** Storico di un singolo esercizio, dal piu' recente. */
export function exerciseHistory(exId) {
  const out = [];
  for (const s of state.sessions) {
    for (const e of s.entries) {
      if (e.exId !== exId) continue;
      const best = e.sets.reduce(
        (b, x) => (x.weight > (b?.weight ?? -1) ? x : b),
        null,
      );
      out.push({
        date: s.endedAt || s.startedAt,
        sessionId: s.id,
        sets: e.sets,
        volume: e.sets.reduce((t, x) => t + x.weight * x.reps, 0),
        best,
      });
    }
  }
  return out;
}

/* --- Esportazione e importazione ------------------------------------------ */

export function esporta() {
  return {
    app: 'palestra',
    schema: SCHEMA,
    exportedAt: new Date().toISOString(),
    data: {
      settings: state.settings,
      routines: state.routines,
      sessions: state.sessions,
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
  return d;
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

  const rIds = new Set(state.routines.map((r) => r.id));
  const sIds = new Set(state.sessions.map((s) => s.id));
  const nuoveRoutine = d.routines.filter((r) => r.id && !rIds.has(r.id));
  const nuoveSessioni = d.sessions.filter((s) => s.id && !sIds.has(s.id));

  state.routines = [...nuoveRoutine, ...state.routines];
  state.sessions = [...nuoveSessioni, ...state.sessions].sort(
    (a, b) => new Date(b.startedAt) - new Date(a.startedAt),
  );
  salva();
  return { routines: nuoveRoutine.length, sessions: nuoveSessioni.length, mode };
}

export function cancellaTutto() {
  state = vuoto();
  salva();
}
