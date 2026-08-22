/*
 * La schermata di oggi: quello che serve sapere aprendo l'app.
 *
 * Prende il posto della vecchia schermata di avvio, che era un elenco di
 * schede e nient'altro. La differenza non e' estetica: aprendo l'app in
 * palestra la domanda e' sempre la stessa — "cosa tocca adesso" — e finora
 * la risposta bisognava andarsela a cercare.
 *
 * L'ordine dei riquadri segue quello delle domande, dalla piu' urgente alla
 * piu' riflessiva: cosa faccio adesso, dove sto andando, a che punto sono,
 * come mi sto muovendo. Il peso sta in mezzo perche' e' l'unica cosa che si
 * registra APRENDO l'app e non usandola: se sta in fondo non lo tocca
 * nessuno.
 */

import {
  el, icon, toast, plural, emptyState, numField, parseNum,
  fmtRelativeDay, fmtVolume, fmtNum,
} from '../ui.js';
import * as store from '../store.js';
import * as prg from '../progression.js';
import { graficoLinea } from '../chart.js';
import { creditFooter } from './catalog.js';

const oggiISO = () => new Date().toISOString().slice(0, 10);
const minuscolo = (s) => (s ? s[0].toLowerCase() + s.slice(1) : s);

export function renderOggi(root, { avvia, libero }) {
  const coda = store.prossimiAllenamenti(4);
  const schede = store.getRoutines();

  root.append(el('div', { class: 'page-head' }, [
    el('h1', { text: 'Oggi' }),
    el('p', { text: salutoDelGiorno() }),
  ]));

  if (!schede.length) {
    root.append(
      emptyState({
        iconName: 'book',
        title: 'Nessuna scheda ancora',
        text: 'Puoi allenarti lo stesso: parti libero e aggiungi gli esercizi al volo.',
        action: el('a', { class: 'btn btn--primary', href: '#/schede', text: 'Crea una scheda' }),
      }),
      el('button', {
        class: 'btn btn--ghost btn--block', style: 'margin-top:12px',
        'on:click': libero,
      }, [icon('plus', 18), 'Allenamento libero']),
      riquadroPeso(root),
      creditFooter(),
    );
    return;
  }

  root.append(
    prossimo(coda[0], avvia),
    poi(coda.slice(1)),
    aChePunto(coda[0]),
    riquadroPeso(root),
    comeVa(),
    el('button', {
      class: 'btn btn--ghost btn--block', style: 'margin-top:6px',
      'on:click': libero,
    }, [icon('plus', 18), 'Allenamento libero']),
    creditFooter(),
  );
}

const salutoDelGiorno = () => {
  const ora = new Date().getHours();
  if (ora < 12) return 'Buongiorno';
  if (ora < 18) return 'Buon pomeriggio';
  return 'Buonasera';
};

/* --- Il prossimo allenamento ----------------------------------------------- */

function prossimo(voce, avvia) {
  if (!voce) return el('div');
  const { routine, gruppo, settimana, scarico, ultimo } = voce;
  const quanti = store.itemsDi(routine).length;

  return el('div', { class: `oggi-prossimo ${scarico ? 'is-scarico' : ''}` }, [
    el('p', { class: 'oggi-prossimo__occhiello', text: 'Il prossimo' }),
    el('h2', { class: 'oggi-prossimo__nome', text: routine.name }),
    el('p', { class: 'oggi-prossimo__meta' }, [
      [
        gruppo ? gruppo.name : 'senza gruppo',
        gruppo ? `settimana ${settimana + 1}` : null,
        plural(quanti, 'esercizio', 'esercizi'),
      ].filter(Boolean).join(' · '),
    ]),
    ultimo
      ? el('p', { class: 'oggi-prossimo__quando', text: `Ultima volta ${minuscolo(fmtRelativeDay(ultimo))}` })
      : el('p', { class: 'oggi-prossimo__quando', text: 'Non l’hai ancora mai fatta' }),
    scarico
      ? el('p', { class: 'oggi-prossimo__scarico' }, [
        icon('alert', 14), 'Settimana di scarico: si tolgono serie e carico, non si aggiunge.',
      ])
      : null,
    el('button', {
      class: 'btn btn--primary btn--block', style: 'margin-top:14px',
      'on:click': () => avvia(routine),
    }, [icon('play', 18), 'Inizia']),
  ]);
}

/* --- I prossimi in rotazione ----------------------------------------------- */

function poi(tutte) {
  // Solo chi sta davvero in una rotazione: una scheda fuori da ogni gruppo
  // non ha un "dopo", e metterla qui la spaccerebbe per tale.
  const resto = tutte.filter((v) => v.inRotazione);
  if (!resto.length) return el('div');
  return el('div', { class: 'oggi-poi' }, [
    el('span', { class: 'oggi-poi__t', text: 'Poi' }),
    ...resto.flatMap((v, i) => [
      i > 0 ? el('span', { class: 'oggi-poi__freccia', text: '→' }) : null,
      el('span', { class: 'oggi-poi__nome', text: v.routine.name }),
    ].filter(Boolean)),
  ]);
}

/* --- A che punto della programmazione -------------------------------------- */

function aChePunto(voce) {
  const gruppo = voce?.gruppo;
  if (!gruppo) return el('div');

  const p = prg.normalizza(gruppo.progression);
  const settimana = prg.settimanaCorrente(p);
  const blocco = p.deloadEveryWeeks || 0;

  // Senza scarico programmato non c'e' un "blocco" da rappresentare: la
  // progressione va avanti finche' non la fermi tu.
  if (blocco < 1) {
    return el('div', { class: 'panel oggi-punto' }, [
      el('p', { class: 'eyebrow', style: 'margin:0 0 6px', text: 'A che punto sei' }),
      el('p', { class: 'oggi-punto__testo' }, [
        gruppo.name, ' · sei alla settimana ', el('b', { text: String(settimana + 1) }),
        '. Nessuno scarico programmato.',
      ]),
    ]);
  }

  const dentro = settimana % blocco;          // 0-based dentro il blocco
  const numeroBlocco = Math.floor(settimana / blocco) + 1;
  const caselle = Array.from({ length: blocco }, (_, i) => {
    const eScarico = i === blocco - 1;
    const stato = i < dentro ? 'fatta' : (i === dentro ? 'ora' : 'futura');
    return el('span', {
      class: `oggi-casella is-${stato} ${eScarico ? 'is-scaricoCasella' : ''}`,
      title: eScarico ? `Settimana ${i + 1}: scarico` : `Settimana ${i + 1}`,
    });
  });

  const mancano = blocco - 1 - dentro;

  return el('div', { class: 'panel oggi-punto' }, [
    el('p', { class: 'eyebrow', style: 'margin:0 0 8px', text: 'A che punto sei' }),
    el('div', { class: 'oggi-caselle' }, caselle),
    el('p', { class: 'oggi-punto__testo' }, [
      gruppo.name, ' · blocco ', el('b', { text: String(numeroBlocco) }),
      ', settimana ', el('b', { text: String(dentro + 1) }), ' di ', String(blocco), '. ',
      dentro === blocco - 1
        ? 'Questa è la settimana di scarico.'
        : (mancano === 1 ? 'La prossima è di scarico.' : `Lo scarico fra ${mancano} settimane.`),
    ]),
  ]);
}

/* --- Il peso, registrabile in due tocchi ------------------------------------ */

function riquadroPeso(root) {
  const ultimo = store.ultimoPeso();
  const campo = numField({
    class: 'input', value: '', placeholder: ultimo ? String(ultimo.peso).replace('.', ',') : 'kg',
    'aria-label': 'Peso di oggi in chili',
  });

  const registra = () => {
    const kg = parseNum(campo.value);
    if (!(kg > 0)) { toast('Scrivi il peso', 'err'); return; }
    if (kg < 25 || kg > 300) { toast('Quel numero non sembra un peso', 'err'); return; }

    // La data e' quella di oggi: se ne esiste gia' una di oggi la si
    // sovrascrive invece di crearne due, perche' due pesate nello stesso
    // giorno sono quasi sempre una correzione della prima.
    const diOggi = store.getMisure().find((m) => m.data === oggiISO());
    store.saveMisura({ ...(diOggi || {}), id: diOggi?.id, data: oggiISO(), peso: kg });
    toast('Peso registrato', 'ok');
    root.replaceChildren();
    // Il chiamante ridisegna: la vista si ricostruisce con il dato nuovo.
    root.dispatchEvent(new CustomEvent('oggi:ridisegna', { bubbles: true }));
  };

  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') registra(); });

  const dentroIlBlocco = andamentoNelBlocco();

  return el('div', { class: 'panel oggi-peso' }, [
    el('p', { class: 'eyebrow', style: 'margin:0 0 10px', text: 'Il peso di oggi' }),
    el('div', { class: 'oggi-peso__riga' }, [
      campo,
      el('button', { class: 'btn btn--primary', 'on:click': registra }, ['Registra']),
    ]),
    el('p', { class: 'oggi-peso__sotto' }, [
      ultimo
        // fmtRelativeDay restituisce "Oggi" maiuscolo perche' di solito apre
        // una riga: qui sta in mezzo a una frase.
        ? `Ultima pesata ${minuscolo(fmtRelativeDay(ultimo.data))}: ${String(ultimo.peso).replace('.', ',')} kg`
        : 'Nessuna pesata registrata.',
    ]),
    dentroIlBlocco,
    el('p', { class: 'nota-dato', style: 'margin-top:10px' }, [
      'Si registra col giorno di oggi. Il confronto regge se ti pesi sempre nelle stesse condizioni: la mattina, dopo la prima minzione.',
    ]),
  ]);
}

/**
 * Come si e' mosso il peso DENTRO la programmazione in corso.
 *
 * E' la richiesta piu' fine di tutta la schermata, e ha una ragione: quando
 * la programmazione cambia obiettivo ogni due mesi, il peso "da sempre" non
 * dice niente. Quello che conta e' cosa e' successo da quando questo blocco
 * e' cominciato, dove l'intenzione era una sola.
 */
function andamentoNelBlocco() {
  const coda = store.prossimiAllenamenti(1);
  const gruppo = coda[0]?.gruppo;
  if (!gruppo) return null;

  const p = prg.normalizza(gruppo.progression);
  const inizio = p.startedAt || gruppo.createdAt;
  if (!inizio) return null;

  const punti = store.pesoNelPeriodo(inizio);
  if (punti.length < 2) {
    return el('p', { class: 'oggi-peso__blocco is-poco' }, [
      punti.length === 1
        ? `Una sola pesata da quando è iniziato «${gruppo.name}»: ne serve un’altra per vedere una direzione.`
        : `Nessuna pesata da quando è iniziato «${gruppo.name}».`,
    ]);
  }

  const delta = punti[punti.length - 1].valore - punti[0].valore;
  const segno = delta > 0 ? '+' : (delta < 0 ? '−' : '');
  const verso = delta < 0 ? 'giu' : (delta > 0 ? 'su' : '');

  return el('p', { class: `oggi-peso__blocco is-${verso}` }, [
    'In «', gruppo.name, '»: ',
    el('b', { text: `${segno}${Math.abs(delta).toFixed(1).replace('.', ',')} kg` }),
    ` in ${plural(punti.length, 'pesata', 'pesate')}.`,
  ]);
}

/* --- Come sta andando l'allenamento ---------------------------------------- */

const SETTIMANE = 8;

function comeVa() {
  const sessioni = store.getSessions();
  if (!sessioni.length) return el('div');

  const settimane = volumePerSettimana(sessioni, SETTIMANE);
  const conDati = settimane.filter((s) => s.volume > 0);
  const questa = settimane[settimane.length - 1];

  const box = el('div', { class: 'panel oggi-va' }, [
    el('p', { class: 'eyebrow', style: 'margin:0 0 10px', text: 'Come sta andando' }),
    el('div', { class: 'oggi-va__numeri' }, [
      el('div', {}, [
        el('span', { class: 'oggi-va__n num', text: String(questa.quanti) }),
        el('span', { class: 'oggi-va__e', text: 'questa settimana' }),
      ]),
      el('div', {}, [
        el('span', { class: 'oggi-va__n num', text: questa.volume > 0 ? fmtVolume(questa.volume) : '—' }),
        el('span', { class: 'oggi-va__e', text: 'volume' }),
      ]),
      el('div', {}, [
        el('span', { class: 'oggi-va__n num', text: String(sessioni.length) }),
        el('span', { class: 'oggi-va__e', text: 'in totale' }),
      ]),
    ]),
  ]);

  // Il grafico ha senso da due settimane con dati in su: con una sola non
  // c'e' nessun andamento da mostrare.
  if (conDati.length >= 2) {
    box.append(graficoLinea(
      settimane.map((s) => ({
        x: s.inizio,
        y: Math.round(s.volume),
        etichetta: `${s.etichetta}: ${s.volume > 0 ? fmtVolume(s.volume) : 'riposo'}`,
      })),
      { unita: '', altezza: 120 },
    ));
    box.append(el('p', { class: 'oggi-va__didascalia', text: `Volume delle ultime ${SETTIMANE} settimane` }));
  }

  return box;
}

/** Volume e numero di allenamenti, settimana per settimana, fino a oggi. */
function volumePerSettimana(sessioni, quante) {
  const GIORNO = 86400000;
  const oggi = new Date();
  // Lunedi' come primo giorno: e' come si contano le settimane di
  // allenamento, non la domenica.
  const giornoDellaSettimana = (oggi.getDay() + 6) % 7;
  const inizioQuesta = new Date(oggi);
  inizioQuesta.setHours(0, 0, 0, 0);
  inizioQuesta.setTime(inizioQuesta.getTime() - giornoDellaSettimana * GIORNO);

  const fasce = [];
  for (let k = quante - 1; k >= 0; k--) {
    const da = new Date(inizioQuesta.getTime() - k * 7 * GIORNO);
    const a = new Date(da.getTime() + 7 * GIORNO);
    fasce.push({
      inizio: da, fine: a, volume: 0, quanti: 0,
      etichetta: `${da.getDate()}/${da.getMonth() + 1}`,
    });
  }

  for (const s of sessioni) {
    const q = new Date(s.endedAt || s.startedAt);
    const f = fasce.find((x) => q >= x.inizio && q < x.fine);
    if (!f) continue;
    f.volume += store.sessionVolume(s);
    f.quanti += 1;
  }
  return fasce;
}
