/*
 * Lo scambio fra allenatore e atleta.
 *
 * Due file, due direzioni, due contenuti diversi — e la differenza non e' un
 * dettaglio implementativo, e' la cosa che impedisce di far perdere dati a
 * qualcuno:
 *
 *   ATLETA -> ALLENATORE   tutto quello che ha. Il backup completo, cosi'
 *                          l'allenatore vede il quadro intero.
 *
 *   ALLENATORE -> ATLETA   SOLO il mesociclo nuovo e le misure prese
 *                          dall'allenatore. Mai lo storico dell'atleta.
 *
 * Il motivo del secondo punto e' una trappola in cui e' facilissimo cadere.
 * L'atleta manda i dati lunedi'. Martedi' e mercoledi' si allena. Giovedi'
 * l'allenatore gli manda la scheda nuova. Se quel file contenesse anche lo
 * storico — quello di lunedi' — l'importazione riporterebbe indietro il
 * tempo e martedi' e mercoledi' sparirebbero. Un file che non nomina
 * nemmeno gli allenamenti dell'atleta non puo' toccarli, per costruzione.
 *
 * Nessuna cifratura: una password che viaggia nello stesso messaggio del
 * file non protegge niente, e fingere il contrario e' peggio che non averla.
 * Quello che l'app fa davvero e' dire chiaramente cosa sta uscendo.
 */

import { uid } from './ui.js';

export const TIPO_PROGRAMMAZIONE = 'programmazione';
export const TIPO_ATLETA = 'atleta';

/* --- Identita' ------------------------------------------------------------- */

/*
 * Ogni atleta ha un codice che viaggia dentro i file e non si vede mai.
 * Serve perche' i nomi non bastano: due Marco Rossi esistono davvero, e uno
 * che cambia nome non deve diventare un'altra persona.
 */
export const nuovoCodiceAtleta = () => `atl-${uid()}`;

/* --- Il pacchetto che l'allenatore manda ----------------------------------- */

/**
 * Costruisce il file per l'atleta.
 *
 * `gruppo` e `schede` sono il mesociclo nuovo; `misure` sono solo quelle
 * rilevate dall'allenatore, non tutte quelle che ha in archivio.
 */
export function creaProgrammazione({ gruppo, schede, misure = [], da, per }) {
  return {
    app: 'palestra',
    tipo: TIPO_PROGRAMMAZIONE,
    schema: 9,
    creatoIl: new Date().toISOString(),
    // Un identificativo del pacchetto: serve a riconoscere se e' gia' stato
    // importato, cosi' due tocchi sullo stesso file non creano due mesocicli.
    pacchetto: `pkg-${uid()}`,
    da: { nome: (da?.nome || '').trim() || 'Il tuo allenatore' },
    per: { codice: per?.codice || null, nome: per?.nome || '', alias: per?.alias || '' },
    gruppo,
    schede,
    misure,
  };
}

/* --- Lettura --------------------------------------------------------------- */

/** Che tipo di file e' questo. Null se non e' roba nostra. */
export function riconosci(obj) {
  if (!obj || typeof obj !== 'object') return null;
  if (obj.tipo === TIPO_PROGRAMMAZIONE) return TIPO_PROGRAMMAZIONE;
  const d = obj.data || obj;
  if (Array.isArray(d.routines) && Array.isArray(d.sessions)) return 'backup';
  return null;
}

/**
 * Controlla che una programmazione sia sensata, e la restituisce ripulita.
 *
 * Lancia con un messaggio leggibile: questo file arriva da fuori, e l'unica
 * cosa peggiore di rifiutarlo e' accettarlo a meta'.
 */
export function validaProgrammazione(obj) {
  if (riconosci(obj) !== TIPO_PROGRAMMAZIONE) {
    throw new Error('Questo file non è una programmazione.');
  }
  const schede = Array.isArray(obj.schede) ? obj.schede : [];
  if (!schede.length) {
    throw new Error('La programmazione non contiene nessuna scheda.');
  }
  for (const s of schede) {
    if (!s || !Array.isArray(s.blocks)) {
      throw new Error('Una delle schede è scritta male e non può essere importata.');
    }
  }
  return {
    pacchetto: obj.pacchetto || null,
    creatoIl: obj.creatoIl || null,
    da: obj.da?.nome || 'Il tuo allenatore',
    per: obj.per || {},
    gruppo: obj.gruppo || null,
    schede,
    misure: Array.isArray(obj.misure) ? obj.misure : [],
  };
}

/* --- Cosa contiene, detto a parole ----------------------------------------- */

/**
 * L'elenco di cosa sta per uscire da questo dispositivo.
 *
 * Non c'e' cifratura, quindi l'unica onesta' possibile e' dire cosa c'e'
 * dentro prima che parta. Vale sia per l'atleta che manda tutto, sia per
 * l'allenatore che rimanda il mesociclo.
 */
export function descriviContenuto(dati) {
  const voci = [];
  const n = (a) => (Array.isArray(a) ? a.length : 0);

  if (n(dati.routines)) voci.push(`${n(dati.routines)} schede`);
  if (n(dati.groups)) voci.push(`${n(dati.groups)} gruppi`);
  if (n(dati.sessions)) voci.push(`${n(dati.sessions)} allenamenti registrati`);

  const misure = dati.misure || [];
  const conPeso = misure.filter((m) => Number(m.peso) > 0).length;
  const conPliche = misure.filter((m) => Object.keys(m.pliche || {}).length).length;
  if (conPeso) voci.push(`${conPeso} pesate`);
  if (conPliche) voci.push(`${conPliche} rilevazioni di pliche e circonferenze`);

  const p = dati.settings?.profilo;
  const personali = [];
  if (p?.dataNascita) personali.push('data di nascita');
  if (p?.altezza) personali.push('altezza');
  if (p?.sesso) personali.push('sesso');

  return { voci, personali };
}
