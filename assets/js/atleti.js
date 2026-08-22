/*
 * L'archivio degli atleti, per la modalita' allenatore.
 *
 * Sta in IndexedDB e non in localStorage, e il motivo e' un conto preciso:
 * un atleta con due mesi di storico pesa 88 KB, cioe' circa mezzo megabyte
 * l'anno. Al decimo atleta si superano i 5 MB che Safari concede a
 * localStorage, e da li' in poi l'app smette di salvare — la peggiore delle
 * rotture, perche' silenziosa. IndexedDB non ha quel tetto.
 *
 * I dati dell'allenatore restano dove sono. Accendere la modalita' non
 * sposta niente di suo: gli atleti sono un deposito accanto, non un
 * contenitore che lo inghiotte.
 *
 * Tutto qui dentro e' asincrono, e resta confinato alle viste della
 * modalita' allenatore: il resto dell'app continua a leggere lo stato in
 * modo sincrono come ha sempre fatto.
 */

import { uid } from './ui.js';

const DB = 'palestra.atleti';
const VERSIONE = 1;
const DEPOSITO = 'atleti';

let connessione = null;

export const disponibile = () => typeof indexedDB !== 'undefined';

/**
 * Apre il database, creandolo alla prima volta.
 *
 * La connessione si tiene aperta: riaprirla a ogni lettura costerebbe un
 * giro inutile, e scorrere venti atleti ne fa venti.
 */
function apri() {
  if (connessione) return connessione;
  connessione = new Promise((risolvi, rifiuta) => {
    if (!disponibile()) {
      rifiuta(new Error('Questo browser non permette di archiviare gli atleti.'));
      return;
    }
    const richiesta = indexedDB.open(DB, VERSIONE);

    richiesta.onupgradeneeded = () => {
      const db = richiesta.result;
      if (!db.objectStoreNames.contains(DEPOSITO)) {
        const deposito = db.createObjectStore(DEPOSITO, { keyPath: 'codice' });
        // Per ordinare l'elenco senza rileggere tutto: l'ordinamento che
        // conta e' "da quanto non si allena".
        deposito.createIndex('aggiornato', 'aggiornatoIl');
      }
    };

    richiesta.onsuccess = () => {
      const db = richiesta.result;
      // Se un'altra scheda aggiorna lo schema, questa connessione va chiusa
      // o bloccherebbe l'aggiornamento all'infinito.
      db.onversionchange = () => { db.close(); connessione = null; };
      risolvi(db);
    };
    richiesta.onerror = () => rifiuta(richiesta.error || new Error('Archivio non apribile.'));
  });
  // Un fallimento non deve restare appiccicato alla promessa per sempre:
  // senza questo, un errore momentaneo renderebbe l'archivio irraggiungibile
  // fino alla ricarica della pagina.
  connessione.catch(() => { connessione = null; });
  return connessione;
}

function transazione(modo) {
  return apri().then((db) => db.transaction(DEPOSITO, modo).objectStore(DEPOSITO));
}

const attendi = (richiesta) => new Promise((risolvi, rifiuta) => {
  richiesta.onsuccess = () => risolvi(richiesta.result);
  richiesta.onerror = () => rifiuta(richiesta.error);
});

/* --- Lettura --------------------------------------------------------------- */

/** Tutti gli atleti, senza ordine garantito: all'ordinamento pensa la vista. */
export async function tutti() {
  const d = await transazione('readonly');
  return (await attendi(d.getAll())) || [];
}

export async function leggi(codice) {
  const d = await transazione('readonly');
  return (await attendi(d.get(codice))) || null;
}

export async function quanti() {
  const d = await transazione('readonly');
  return attendi(d.count());
}

/* --- Scrittura ------------------------------------------------------------- */

/**
 * Un atleta appena creato, ancora senza dati.
 *
 * L'alias non e' un vezzo: due Marco Rossi nella stessa palestra esistono
 * davvero, e in un elenco di venti nomi serve poterli distinguere a colpo
 * d'occhio.
 */
export function nuovo({ nome, alias = '', profilo = {}, note = '' }) {
  const adesso = new Date().toISOString();
  return {
    codice: `atl-${uid()}`,
    nome: (nome || '').trim(),
    alias: (alias || '').trim(),
    note: (note || '').trim(),
    creatoIl: adesso,
    aggiornatoIl: adesso,
    // Quando e' arrivato l'ultimo file dall'atleta: serve a distinguere
    // "non si allena" da "non mi ha ancora mandato niente".
    ricevutoIl: null,
    profilo: {
      sesso: profilo.sesso || 'M',
      dataNascita: profilo.dataNascita || '',
      altezza: profilo.altezza || null,
      attivita: profilo.attivita || 1.375,
    },
    // I dati che arrivano dall'atleta, nella stessa forma del suo backup.
    dati: { routines: [], groups: [], sessions: [], misure: [] },
    // Le misure prese dall'allenatore, tenute a parte da quelle dell'atleta:
    // sono le uniche che l'allenatore rimanda indietro.
    misureMie: [],
  };
}

export async function salva(atleta) {
  const d = await transazione('readwrite');
  const copia = { ...atleta, aggiornatoIl: new Date().toISOString() };
  await attendi(d.put(copia));
  return copia;
}

export async function elimina(codice) {
  const d = await transazione('readwrite');
  await attendi(d.delete(codice));
}

/* --- Ricezione di un file dall'atleta -------------------------------------- */

/**
 * Aggiorna un atleta con il backup che ha mandato.
 *
 * Sostituisce i suoi dati, non li fonde: il file dell'atleta e' la verita'
 * su di lui, e il suo dispositivo e' l'unico posto dove quei dati nascono.
 * Le misure prese dall'allenatore stanno in un campo a parte e non vengono
 * toccate.
 */
export function conDatiRicevuti(atleta, backup) {
  const d = backup.data || backup;
  return {
    ...atleta,
    ricevutoIl: new Date().toISOString(),
    // Il profilo dell'atleta prevale su quello inserito a mano: e' lui a
    // sapere la sua data di nascita.
    profilo: { ...atleta.profilo, ...(d.settings?.profilo || {}) },
    dati: {
      routines: Array.isArray(d.routines) ? d.routines : [],
      groups: Array.isArray(d.groups) ? d.groups : [],
      sessions: Array.isArray(d.sessions) ? d.sessions : [],
      misure: Array.isArray(d.misure) ? d.misure : [],
    },
  };
}

/* --- Come sta andando un atleta -------------------------------------------- */

const GIORNO = 86400000;

/**
 * Il riassunto che serve all'elenco, senza aprire l'atleta.
 *
 * L'ordinamento dell'elenco nasce da qui: prima chi ha bisogno di te, non
 * chi viene prima in ordine alfabetico.
 */
export function riepilogo(atleta, adesso = new Date()) {
  const sessioni = atleta.dati?.sessions || [];
  const ultima = sessioni
    .map((s) => new Date(s.endedAt || s.startedAt))
    .filter((d) => !Number.isNaN(d.getTime()))
    .sort((a, b) => b - a)[0] || null;

  // Mai negativo: un allenamento registrato con un orario piu' avanti di
  // adesso — fusi orari, orologio storto — darebbe "-1 giorni fermo".
  const giorniFermo = ultima ? Math.max(0, Math.floor((adesso - ultima) / GIORNO)) : null;

  // In che settimana del blocco e' arrivato. Si legge dai suoi gruppi, senza
  // ricalcolare niente: quello che conta e' quanto manca alla fine.
  const gruppi = atleta.dati?.groups || [];
  const attivo = gruppi[0] || null;
  let settimana = null;
  let durata = null;
  if (attivo?.progression?.startedAt) {
    const giorni = Math.floor((adesso - new Date(attivo.progression.startedAt)) / GIORNO);
    settimana = Math.max(0, Math.floor(giorni / 7));
    durata = attivo.progression.deloadEveryWeeks || null;
  }

  const misure = [...(atleta.dati?.misure || []), ...(atleta.misureMie || [])];
  const pesate = misure.filter((m) => Number(m.peso) > 0)
    .sort((a, b) => String(b.data).localeCompare(String(a.data)));

  return {
    ultimaSessione: ultima ? ultima.toISOString() : null,
    giorniFermo,
    allenamenti: sessioni.length,
    gruppo: attivo?.name || null,
    settimana,
    durata,
    // Vicino alla fine del blocco significa: va riprogrammato presto.
    aFineBlocco: settimana !== null && durata ? settimana % durata >= durata - 1 : false,
    ultimoPeso: pesate[0] ? { peso: pesate[0].peso, data: pesate[0].data } : null,
    misure: misure.length,
    mancante: !atleta.ricevutoIl,
  };
}

/**
 * L'ordine dell'elenco: prima chi ha bisogno di te.
 *
 * Chi non si allena da troppo tempo, poi chi sta finendo il blocco e va
 * riprogrammato, poi tutti gli altri. Un elenco alfabetico direbbe chi sono
 * i tuoi clienti; questo dice cosa devi fare oggi.
 */
export function ordinaPerBisogno(atleti, adesso = new Date()) {
  const punteggio = (a) => {
    const r = riepilogo(a, adesso);
    // Chi non ha ancora mandato niente sta in cima: e' il caso in cui manca
    // proprio il primo passo.
    if (r.mancante) return 1000;
    if (r.giorniFermo === null) return 900;
    if (r.giorniFermo >= 14) return 800 + r.giorniFermo;
    if (r.aFineBlocco) return 500;
    if (r.giorniFermo >= 7) return 300 + r.giorniFermo;
    return r.giorniFermo;
  };
  return [...atleti].sort((a, b) => {
    const d = punteggio(b) - punteggio(a);
    if (d !== 0) return d;
    return (a.nome || '').localeCompare(b.nome || '');
  });
}

/* --- Spazio ---------------------------------------------------------------- */

/** Quanto occupa l'archivio, per poterlo dire invece di farlo scoprire. */
export async function spazio() {
  const atleti = await tutti();
  const byte = atleti.reduce((t, a) => t + JSON.stringify(a).length, 0);
  let quota = null;
  try {
    const s = await navigator.storage?.estimate?.();
    quota = s ? { usato: s.usage, disponibile: s.quota } : null;
  } catch { /* non tutti i browser lo espongono */ }
  return { atleti: atleti.length, byte, quota };
}
