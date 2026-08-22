/*
 * Allenamento in corso.
 *
 * Due modi di registrare, decisi dal tipo di blocco:
 *
 *   blocco singolo  -> l'esercizio con sotto le sue serie, una per riga.
 *   blocco a giri   -> superserie, triset, circuiti. Si registra GIRO PER
 *                      GIRO, con tutti gli esercizi del gruppo dentro lo
 *                      stesso giro: e' l'ordine in cui li si esegue davvero,
 *                      e mostrarli come liste separate obbligherebbe a
 *                      saltare avanti e indietro fra una serie e l'altra.
 *
 * Nota sul render: i campi scrivono direttamente nello store senza
 * ridisegnare, altrimenti l'input perderebbe il focus a ogni tasto. Si
 * ridisegna solo sui cambi strutturali.
 */

import {
  el, icon, toast, modal, confirmModal, emptyState, plural,
  fmtVolume, fmtDuration, fmtClock, debounce, numField, parseNum, fmtPeso,
} from '../ui.js';
import * as data from '../data.js';
import * as store from '../store.js';
import { creditFooter } from './catalog.js';
import { avviaDaScheda } from './routines.js';
import * as audio from '../audio.js';
import * as modes from '../modes.js';
import * as tec from '../techniques.js';
import * as prg from '../progression.js';
import * as schermo from '../wakelock.js';

let restTimer = null;

export function renderSession(root) {
  const attiva = store.getActive();
  if (!attiva) {
    schermo.disattiva();
    return renderAvvio(root);
  }
  // Fra una serie e l'altra passano minuti: se il telefono si blocca, al
  // ritorno vanno sbloccato e ritrovato il segno. Si spegne da se' appena
  // l'allenamento finisce o si cambia scheda, perche' la vista si smonta.
  if (store.getSettings().schermoAcceso !== false) schermo.attiva();

  const smonta = renderInCorso(root, attiva);
  return () => { schermo.disattiva(); smonta?.(); };
}

/* --- Nessun allenamento aperto -------------------------------------------- */

function renderAvvio(root) {
  const schede = store.getRoutines();

  root.append(
    el('div', { class: 'page-head' }, [
      el('h1', { text: 'Allena' }),
      el('p', { text: 'Scegli una scheda o parti senza programma' }),
    ]),
    el('button', {
      class: 'btn btn--primary btn--block',
      'on:click': () => {
        store.startSession(null);
        location.hash = '#/allena';
        rerender();
      },
    }, [icon('plus', 18), 'Allenamento libero']),
  );

  if (schede.length) {
    root.append(
      el('div', { class: 'section' }, [
        el('div', { class: 'section__head' }, [el('h2', { text: 'Le tue schede' })]),
        el('div', { class: 'list' }, schede.map((r) =>
          el('button', {
            class: 'row', type: 'button',
            'on:click': () => avviaDaScheda(r).then(rerender),
          }, [
            el('div', { class: 'row__main' }, [
              el('div', { class: 'row__title', text: r.name }),
              el('div', {
                class: 'row__sub',
                text: plural(store.itemsDi(r).length, 'esercizio', 'esercizi'),
              }),
            ]),
            el('div', { class: 'row__chev' }, [icon('play', 18)]),
          ]),
        )),
      ]),
    );
  } else {
    root.append(
      el('div', { class: 'mt' }, [
        emptyState({
          iconName: 'book',
          title: 'Nessuna scheda ancora',
          text: 'Puoi allenarti lo stesso: parti libero e aggiungi gli esercizi al volo.',
          action: el('a', { class: 'btn btn--ghost', href: '#/schede', text: 'Crea una scheda' }),
        }),
      ]),
    );
  }

  root.append(creditFooter());
}

/* --- Allenamento aperto --------------------------------------------------- */

function renderInCorso(root, sessione) {
  fotografaRecord(sessione);
  const iniziata = new Date(sessione.startedAt);
  const testaVolume = el('span', { class: 'num' });
  const testaDurata = el('span', { class: 'num' });

  const aggiornaTesta = () => {
    let vol = 0; let secondi = 0; let fatte = 0;
    for (const e of store.entriesDi(sessione)) {
      for (const s of e.sets) {
        if (!s.done) continue;
        fatte += 1;
        vol += store.volumeSerieCompleta(numerizza(s), e);
        secondi += modes.secondiSerie({ seconds: parseNum(s.seconds) }, e.mode);
      }
    }
    testaVolume.textContent = [
      vol > 0 ? fmtVolume(vol) : null,
      secondi > 0 ? fmtClock(secondi) : null,
      plural(fatte, 'serie', 'serie'),
    ].filter(Boolean).join(' · ');
    testaDurata.textContent = fmtDuration(Date.now() - iniziata.getTime());
  };

  // Settimana del ciclo anche qui: sapere che sei alla terza settimana
  // cambia come interpreti i carichi che stai per usare.
  const gruppo = sessione.groupId ? store.getGroup(sessione.groupId) : null;
  const contesto = gruppo
    ? `${gruppo.name} · settimana ${(sessione.settimana ?? 0) + 1}`
    : null;

  root.append(
    el('div', { class: 'between page-head' }, [
      el('div', { style: 'min-width:0' }, [
        contesto ? el('p', { class: 'eyebrow', style: 'margin-bottom:4px', text: contesto }) : null,
        el('h1', { text: sessione.name }),
        el('p', {}, [testaDurata, ' · ', testaVolume]),
      ]),
    ]),
  );

  // Nello scarico va detto forte e chiaro: altrimenti sembra che l'app
  // abbia perso delle serie.
  if (sessione.scarico) {
    root.append(
      el('div', { class: 'avviso avviso--scarico' }, [
        el('b', { text: 'Settimana di scarico' }),
        el('span', { text: 'Serie ridotte e carichi alleggeriti: è voluto, serve a smaltire la fatica accumulata.' }),
      ]),
    );
  }

  const contenitore = el('div');
  root.append(contenitore);

  function ridisegna() {
    contenitore.replaceChildren();
    if (!sessione.blocks.length) {
      contenitore.append(
        emptyState({
          iconName: 'dumbbell',
          title: 'Nessun esercizio',
          text: 'Aggiungi il primo esercizio per iniziare a registrare.',
          action: el('button', {
            class: 'btn btn--primary', text: 'Aggiungi esercizio',
            'on:click': () => scegliEsercizio(sessione, ridisegna),
          }),
        }),
      );
      return;
    }
    sessione.blocks.forEach((b, i) => {
      contenitore.append(
        tec.aGiri(b.type)
          ? bloccoAGiri(sessione, b, i, ridisegna, aggiornaTesta)
          : bloccoSingolo(sessione, b, i, ridisegna, aggiornaTesta),
      );
    });
  }

  ridisegna();
  aggiornaTesta();
  const orologio = setInterval(aggiornaTesta, 30000);

  root.append(
    el('div', { class: 'cluster mt' }, [
      el('button', {
        class: 'btn btn--ghost',
        'on:click': () => scegliEsercizio(sessione, ridisegna),
      }, [icon('plus', 16), 'Aggiungi esercizio']),
    ]),
    el('div', { class: 'stack mt' }, [
      el('button', {
        class: 'btn btn--primary btn--block',
        'on:click': async () => {
          const fatte = store.entriesDi(sessione)
            .reduce((t, e) => t + e.sets.filter((s) => s.done).length, 0);
          if (!fatte) {
            const ok = await confirmModal({
              title: 'Nessuna serie completata',
              message: 'Non hai spuntato nessuna serie: non verrà salvato niente nel diario. Chiudere comunque?',
              confirmLabel: 'Chiudi', danger: true,
            });
            if (!ok) return;
          }
          fermaRecupero();
          const salvata = store.finishSession();
          if (salvata) {
            toast('Allenamento salvato', 'ok');
            location.hash = `#/diario/${salvata.id}`;
          } else {
            toast('Allenamento chiuso senza salvare');
            location.hash = '#/allena';
            rerender();
          }
        },
      }, [icon('check', 18), 'Termina e salva']),
      el('button', {
        class: 'btn btn--danger btn--block',
        'on:click': async () => {
          const ok = await confirmModal({
            title: 'Annullare l\'allenamento?',
            message: 'Tutto quello che hai registrato in questa sessione andrà perso.',
            confirmLabel: 'Annulla allenamento', danger: true,
          });
          if (!ok) return;
          fermaRecupero();
          store.discardActive();
          toast('Allenamento annullato');
          location.hash = '#/allena';
          rerender();
        },
      }, [icon('trash', 16), 'Annulla allenamento']),
    ]),
    creditFooter(),
  );

  return () => { clearInterval(orologio); fermaRecupero(); };
}

const numerizza = (s) => ({
  weight: parseNum(s.weight),
  reps: parseNum(s.reps),
  seconds: parseNum(s.seconds),
  extra: (s.extra || []).map((x) => ({ weight: parseNum(x.weight), reps: parseNum(x.reps) })),
});

/* --- Suggerimento dal lavoro precedente ------------------------------------ */

/**
 * Cosa proporre per questo esercizio, in base a com'e' andata l'ultima volta
 * e alla progressione impostata. Ritorna null se non c'e' uno storico:
 * al primo allenamento non c'e' niente da suggerire.
 */
function calcolaSuggerimento(sessione, entry) {
  // Lo storico e non piu' la sola ultima volta: per accorgersi che ti sei
  // bloccato servono le ultime volte, e il motore ora ricalcola tutto da
  // qui invece di leggere contatori salvati sulla voce.
  const storico = store.storicoEsecuzioni(entry.exId, sessione.routineId);
  if (!storico.length) return null;

  const ex = data.getExercise(entry.exId);
  const prog = store.progressioneDi(entry, sessione.groupId);

  return prg.suggerisci({
    storico,
    prog,
    equipment: ex?.e,
    mode: entry.mode,
    repRange: store.rangeRipetizioni(entry.targetReps),
  });
}

/**
 * La riga che dice perche' il carico proposto e' quel numero.
 *
 * Il motivo lo calcolava gia' `progression.js`: qui viene solo mostrato. Sta
 * sempre in vista e non dietro un tocco, perche' il suo unico scopo e' farsi
 * leggere senza che tu debba chiederlo.
 */
function spiegazione(sessione, entry) {
  const sug = calcolaSuggerimento(sessione, entry);
  if (!sug?.motivo) return null;

  const numero = sug.weight != null
    ? `${fmtPeso(sug.weight)} kg`
    : (sug.reps != null ? `${sug.reps} rip.` : (sug.seconds != null ? `${sug.seconds}s` : null));

  return el('p', { class: 'perche' }, [
    numero ? el('b', { text: numero }) : null,
    el('span', { text: sug.motivo }),
  ]);
}

/* --- Primati sul momento --------------------------------------------------- */

/**
 * Il carico record di ogni esercizio PRIMA che cominciasse questo allenamento.
 *
 * Va fotografato una volta all'apertura della vista: leggerlo a ogni serie
 * andrebbe bene lo stesso — la sessione in corso non e' fra quelle chiuse —
 * ma significherebbe riscorrere tutto lo storico a ogni spunta.
 */
let recordDiPartenza = new Map();

function fotografaRecord(sessione) {
  recordDiPartenza = new Map();
  for (const e of store.entriesDi(sessione)) {
    if (!recordDiPartenza.has(e.exId)) recordDiPartenza.set(e.exId, store.recordPeso(e.exId));
  }
}

/**
 * Segnala un primato appena battuto. Solo il carico massimo: e' il segnale
 * piu' raro dei tre possibili, e quindi l'unico che dopo un mese significhi
 * ancora qualcosa.
 *
 * Il record di partenza viene alzato subito dopo la segnalazione, altrimenti
 * le tre serie successive allo stesso peso suonerebbero tutte.
 */
function controllaRecord(entry, serie) {
  if (entry.mode !== 'weight_reps') return;
  const peso = parseNum(serie.weight);
  const reps = parseNum(serie.reps);
  if (!(peso > 0) || !(reps > 0)) return;

  const precedente = recordDiPartenza.get(entry.exId);
  // `undefined` vuol dire che l'esercizio e' entrato in corsa: senza un
  // riferimento non posso dire se sia un primato, e meglio tacere.
  if (precedente === undefined || peso <= precedente) return;

  recordDiPartenza.set(entry.exId, peso);
  // Al primo allenamento su un esercizio non c'e' niente da battere: dirlo
  // sarebbe un complimento vuoto.
  if (precedente === 0) return;

  toast(`Primato: ${fmtPeso(peso)} kg su ${data.nomeDi(entry.exId, entry.name)}`, 'ok');
  if (store.getSettings().sound !== false) audio.bipFine();
}

/* --- Tendina delle ripetizioni --------------------------------------------- */

const QUANTE_OPZIONI = 16;

/**
 * Elenco a tendina che parte dall'obiettivo scritto in scheda e sale.
 *
 * Non scende sotto l'obiettivo perche' e' quello il bersaglio: se pero' la
 * serie va peggio del previsto, l'ultima voce apre il campo libero. Senza
 * quella via d'uscita una giornata storta non sarebbe registrabile.
 */
function tendinaRipetizioni(serie, range, onChange, perLato = false) {
  // Un lato per volta: le ripetizioni si registrano sul totale, quindi
  // devono restare pari — altrimenti verrebbe fuori un numero che un lato
  // non puo' fare. Il passo di due tiene i due lati sempre uguali.
  const passo = perLato ? 2 : 1;
  const partenza = perLato ? Math.ceil(range.min / 2) * 2 : range.min;
  const sel = el('select', { class: 'setselect', 'aria-label': 'Ripetizioni' });

  const valori = [];
  for (let i = 0; i < QUANTE_OPZIONI; i++) valori.push(partenza + i * passo);

  // Se il valore salvato sta fuori dall'elenco (serie andata male, o
  // scritta a mano), lo aggiungo in cima invece di perderlo.
  const attuale = parseNum(serie.reps);
  if (attuale > 0 && !valori.includes(attuale)) valori.unshift(attuale);

  sel.append(el('option', { value: '', text: '—' }));
  for (const v of valori) {
    sel.append(el('option', {
      value: String(v),
      text: perLato && v % 2 === 0 ? `${v}  (${v / 2} per lato)` : String(v),
    }));
  }
  sel.append(el('option', { value: '__altro', text: 'altro…' }));
  sel.value = attuale > 0 ? String(attuale) : '';

  sel.addEventListener('change', () => {
    if (sel.value === '__altro') {
      const scritto = window.prompt(
        perLato ? 'Quante ripetizioni in tutto (i due lati sommati)?' : 'Quante ripetizioni?',
        String(attuale || partenza),
      );
      const n = parseNum(scritto);
      serie.reps = n > 0 ? String(n) : '';
      if (n > 0 && !valori.includes(n)) {
        sel.insertBefore(el('option', { value: String(n), text: String(n) }), sel.children[1]);
      }
      sel.value = serie.reps || '';
    } else {
      serie.reps = sel.value;
    }
    onChange();
  });

  return sel;
}

/* --- Sforzo percepito ------------------------------------------------------ */

/**
 * RPE sull'ultima serie di un esercizio.
 *
 * Solo l'ultima, e non tutte: e' quella a dire davvero quanto era pesante,
 * e chiederlo a ogni serie significherebbe tre o quattro tocchi in piu' per
 * esercizio a ogni allenamento.
 *
 * Il valore NON influenza ne' la progressione ne' i massimali: e' un
 * appunto su come e' andata, non un ingranaggio. La scala viaggia insieme al
 * numero, cosi' un 8 registrato oggi resta leggibile anche se un domani si
 * aggiungesse il RIR accanto.
 */
function selettoreSforzo(serie, salva) {
  const sel = el('select', { class: 'sforzo-sel', 'aria-label': 'Sforzo percepito (RPE)' });
  sel.append(el('option', { value: '', text: 'RPE —' }));
  for (let v = 6; v <= 10; v += 0.5) {
    const testo = Number.isInteger(v) ? String(v) : String(v).replace('.', ',');
    sel.append(el('option', { value: String(v), text: `RPE ${testo}` }));
  }
  sel.value = serie.rpe != null ? String(serie.rpe) : '';
  sel.addEventListener('change', () => {
    if (sel.value) {
      serie.rpe = Number(sel.value);
      serie.scalaSforzo = 'rpe';
    } else {
      delete serie.rpe;
      delete serie.scalaSforzo;
    }
    salva();
  });
  return el('div', { class: 'sforzo' }, [sel]);
}

/* --- Riga di una serie ----------------------------------------------------- */

/**
 * Costruisce una riga di registrazione, con le sue eventuali sotto-righe di
 * tecnica. Usata sia dai blocchi singoli sia da quelli a giri, cosi' il
 * comportamento (eredita dalla precedente, avvia il recupero) resta uno solo.
 */
function rigaSerie({
  entry, serie, indice, etichetta, salva, aggiornaTesta, alCompletamento,
  suggerito, suRipropaga, ultimaSerie = false,
}) {
  const campi = modes.modo(entry.mode).campi;
  const riga = el('div', { class: `setrow ${serie.done ? 'is-done' : ''}` });
  const inputs = {};
  const rangeReps = campi.includes('reps') ? store.rangeRipetizioni(entry.targetReps) : null;

  // Solo la prima serie propaga: e' la cella da cui si parte, e le altre
  // seguono finche' non le si tocca a mano.
  const propaga = (campo, valore) => {
    if (indice !== 0) return;
    let cambiato = false;
    entry.sets.forEach((s, i) => {
      if (i === 0 || s.done || s.tocco) return;
      if (s[campo] !== valore) { s[campo] = valore; cambiato = true; }
    });
    if (cambiato) suRipropaga?.();
  };

  for (const campo of campi) {
    // I campi nascono gia' compilati col lavoro precedente. Il suggerimento
    // resta come testo grigio solo quando il campo e' vuoto (primo
    // allenamento su quell'esercizio).
    const sug = suggerito?.[campo];

    // Le ripetizioni vanno a tendina, partendo dall'obiettivo scritto in
    // scheda e salendo: in palestra si sceglie con un tocco invece di aprire
    // la tastiera. L'ultima voce apre comunque il campo libero, altrimenti
    // una serie andata peggio del previsto non sarebbe registrabile.
    if (campo === 'reps' && rangeReps) {
      const sel = tendinaRipetizioni(serie, rangeReps, () => {
        salva();
        aggiornaTesta();
        propaga('reps', serie.reps);
      }, entry.perLato === true);
      inputs[campo] = sel;
      continue;
    }

    const conf = {
      weight: { ph: sug ? fmtPeso(sug) : '0', dec: true, lbl: 'Peso' },
      reps: { ph: sug ? String(sug) : (entry.targetReps || '0'), dec: false, lbl: 'Ripetizioni' },
      seconds: { ph: sug ? String(sug) : String(entry.targetTime || 30), dec: false, lbl: 'Secondi' },
    }[campo];
    const inp = numField({
      value: serie[campo] ?? '', placeholder: conf.ph,
      'aria-label': `${conf.lbl} ${etichetta}`,
    }, { decimali: conf.dec });
    inp.addEventListener('input', () => {
      serie[campo] = inp.value;
      // Da questo momento la serie e' "toccata": la propagazione dalla prima
      // non la sovrascrivera' piu'.
      if (indice > 0) serie.tocco = true;
      salva();
      aggiornaTesta();
      aggiornaSuggerimentiDrop();
      propaga(campo, inp.value);
    });
    inputs[campo] = inp;
  }

  // Sotto-righe: drop set, rest-pause, cluster.
  const sotto = el('div', { class: 'subsets' });
  const campiSotto = tec.campiSotto(entry.technique);
  const eredita = tec.ereditaPeso(entry.technique);

  function aggiornaSuggerimentiDrop() {
    if (entry.technique?.kind !== 'dropset') return;
    (serie.extra || []).forEach((x, k) => {
      const inp = sotto.querySelectorAll('.subrow')[k]?.querySelector('input[data-campo="weight"]');
      if (inp && !x.weight) {
        inp.placeholder = String(tec.pesoDropSuggerito(parseNum(serie.weight), entry.technique, k));
      }
    });
  }

  function disegnaSotto() {
    sotto.replaceChildren();
    if (!campiSotto.length) return;
    (serie.extra || []).forEach((x, k) => {
      const sub = el('div', { class: 'subrow' });
      sub.append(el('span', {
        class: 'subrow__lbl',
        text: tec.tecnica(entry.technique.kind).etichettaSotto(k),
      }));
      for (const campo of campiSotto) {
        const inp = numField({
          value: x[campo] ?? '',
          placeholder: campo === 'weight'
            ? String(tec.pesoDropSuggerito(parseNum(serie.weight), entry.technique, k))
            : '0',
          dataset: { campo },
          'aria-label': `${campo === 'weight' ? 'Peso' : 'Ripetizioni'} ${tec.tecnica(entry.technique.kind).etichettaSotto(k)}`,
        }, { decimali: campo === 'weight' });
        inp.addEventListener('input', () => {
          x[campo] = inp.value;
          salva();
          aggiornaTesta();
        });
        sub.append(inp);
      }
      // Nel rest-pause e nel cluster il carico non cambia: lo ricordo invece
      // di far ridigitare lo stesso numero a ogni ripresa.
      if (eredita) {
        sub.append(el('span', { class: 'subrow__eco num', text: serie.weight ? `${serie.weight} kg` : '' }));
      }
      sotto.append(sub);
    });
  }

  const spunta = el('button', {
    class: 'setcheck', type: 'button',
    'aria-pressed': String(!!serie.done),
    'aria-label': `Completa ${etichetta}`,
    'on:click': () => {
      serie.done = !serie.done;
      if (serie.done) {
        const prec = indice > 0 ? entry.sets[indice - 1] : null;
        for (const campo of campi) {
          if (!serie[campo] && prec?.[campo]) serie[campo] = prec[campo];
          // Nessuna serie precedente da cui copiare: prendo il suggerimento
          // che era gia' scritto in grigio nel campo.
          if (!serie[campo] && suggerito?.[campo]) serie[campo] = String(suggerito[campo]);
        }
        if (campi.includes('reps') && !serie.reps && /^\d+$/.test(entry.targetReps || '')) {
          serie.reps = entry.targetReps;
        }
        if (campi.includes('seconds') && !serie.seconds && entry.targetTime) {
          serie.seconds = String(entry.targetTime);
        }
        for (const campo of campi) inputs[campo].value = serie[campo] ?? '';
        disegnaSotto();
      }
      store.updateActive(() => {});
      if (serie.done) controllaRecord(entry, serie);
      riga.classList.toggle('is-done', serie.done);
      spunta.setAttribute('aria-pressed', String(!!serie.done));
      aggiornaTesta();
      if (serie.done) alCompletamento?.();
    },
  }, [icon('check', 18)]);

  riga.append(
    el('span', { class: 'setrow__n', text: etichetta.replace(/[^\d]/g, '') || '·' }),
    ...campi.map((c) => inputs[c]),
    spunta,
  );

  disegnaSotto();
  if (ultimaSerie && store.getSettings().sforzo === 'rpe') {
    sotto.append(selettoreSforzo(serie, salva));
  }
  return { riga, sotto, inputs, campi };
}

/* --- Blocco singolo -------------------------------------------------------- */

function bloccoSingolo(sessione, b, bi, ridisegnaTutto, aggiornaTesta) {
  const entry = b.entries[0];
  const salva = debounce(() => store.updateActive(() => {}), 400);
  const campi = modes.modo(entry.mode).campi;
  const suggerito = calcolaSuggerimento(sessione, entry);

  const righe = el('div', { class: 'sets', dataset: { campi: campi.length } });

  function disegna() {
    righe.replaceChildren(
      el('div', { class: 'sets__head' }, [
        el('span', { text: '#' }),
        ...modes.intestazioni(entry.mode).map((t) => el('span', { text: t })),
        el('span', { text: '' }),
      ]),
    );

    entry.sets.forEach((serie, i) => {
      const { riga, sotto } = rigaSerie({
        entry, serie, indice: i, etichetta: `serie ${i + 1}`, salva, aggiornaTesta,
        suggerito, suRipropaga: disegna,
        ultimaSerie: i === entry.sets.length - 1,
        alCompletamento: () => {
          // Dopo l'ultima serie il recupero e' quello verso il prossimo
          // esercizio, che di solito e' piu' corto: passare al complementare
          // non richiede gli stessi tre minuti della panca pesante.
          const ultima = i === entry.sets.length - 1;
          const secondi = ultima ? (entry.restNextSec ?? entry.restSec) : entry.restSec;
          if (secondi > 0) avviaRecupero(secondi, ultima ? 'prossimo esercizio' : '');
        },
      });
      righe.append(riga, sotto);
      if (campi.includes('seconds')) {
        sotto.before(cronometro(
          riga.querySelector('input'), serie, salva, aggiornaTesta, entry.targetTime || 0,
        ));
      }
    });

    righe.append(
      el('button', {
        class: 'sets__add', type: 'button',
        'on:click': () => {
          const ultima = entry.sets[entry.sets.length - 1];
          const nuova = store.serieVuota(entry.technique);
          for (const campo of campi) nuova[campo] = ultima?.[campo] ?? '';
          entry.sets.push(nuova);
          store.updateActive(() => {});
          disegna();
        },
      }, ['+ Aggiungi serie']),
    );
  }

  disegna();

  return el('div', { class: 'exblock' }, [
    testaEsercizio(entry, sessione, bi, 0, ridisegnaTutto, aggiornaTesta),
    righe,
  ]);
}

/* --- Blocco a giri: superserie, triset, circuiti --------------------------- */

function bloccoAGiri(sessione, b, bi, ridisegnaTutto, aggiornaTesta) {
  const salva = debounce(() => store.updateActive(() => {}), 400);
  const def = tec.blocco(b.type);
  const giri = Math.max(1, b.entries[0]?.sets.length || b.rounds || 3);

  const corpo = el('div', { class: 'giri' });

  function disegna() {
    corpo.replaceChildren();

    for (let g = 0; g < giri; g++) {
      const intestazioneGiro = el('div', { class: 'giro__head' }, [
        el('span', { class: 'giro__n', text: `Giro ${g + 1}` }),
        el('span', { class: 'giro__di', text: `di ${giri}` }),
      ]);
      const lista = el('div', { class: 'giro__lista' });

      b.entries.forEach((entry, ei) => {
        const serie = entry.sets[g];
        if (!serie) return;
        const campi = modes.modo(entry.mode).campi;
        const suggerito = calcolaSuggerimento(sessione, entry);

        const { riga, sotto } = rigaSerie({
          entry, serie, indice: g, etichetta: `${data.nomeDi(entry.exId, entry.name)} giro ${g + 1}`,
          salva, aggiornaTesta, suggerito, suRipropaga: disegna,
          alCompletamento: () => {
            // Dentro il giro si passa subito all'esercizio dopo: il recupero
            // vero arriva a fine giro. Se il blocco prevede una pausa breve
            // fra un esercizio e l'altro, la rispetto.
            const ultimo = ei === b.entries.length - 1;
            if (ultimo) {
              if (b.restAfter > 0) avviaRecupero(b.restAfter, `fine giro ${g + 1}`);
            } else if (b.restInside > 0) {
              avviaRecupero(b.restInside, 'cambio esercizio');
            }
          },
        });

        lista.append(
          el('div', { class: 'giro__ex' }, [
            el('div', { class: 'giro__nome' }, [
              el('div', { class: 'giro__thumb' }, [data.miniatura(entry.exId, entry.mediaId, entry.name)]),
              el('span', {}, [
                data.nomeDi(entry.exId, entry.name),
                entry.technique
                  ? el('small', { class: 'tecnica-badge', text: tec.descriviTecnica(entry.technique) })
                  : null,
              ]),
            ]),
            el('div', { class: 'sets', dataset: { campi: campi.length } }, [riga, sotto]),
          ]),
        );
      });

      corpo.append(el('div', { class: 'giro' }, [intestazioneGiro, lista]));
    }

    corpo.append(
      el('button', {
        class: 'sets__add', type: 'button',
        'on:click': () => {
          for (const entry of b.entries) entry.sets.push(store.serieVuota(entry.technique));
          store.updateActive(() => {});
          ridisegnaTutto();
        },
      }, ['+ Aggiungi un giro']),
    );
  }

  disegna();

  return el('div', { class: 'exblock exblock--gruppo' }, [
    el('div', { class: 'gruppo__head' }, [
      el('div', {}, [
        el('span', { class: 'gruppo__tipo', text: def.nome }),
        el('span', { class: 'gruppo__meta', text: `${giri} giri · ${b.entries.length} esercizi` }),
      ]),
      el('button', {
        class: 'btn btn--ghost btn--sm', 'aria-label': 'Rimuovi gruppo',
        'on:click': async () => {
          const ok = await confirmModal({
            title: 'Rimuovere il gruppo?',
            message: b.entries.map((e) => data.nomeDi(e.exId, e.name)).join(', '),
            confirmLabel: 'Rimuovi', danger: true,
          });
          if (!ok) return;
          sessione.blocks.splice(bi, 1);
          store.updateActive(() => {});
          ridisegnaTutto();
          aggiornaTesta();
        },
      }, [icon('trash', 15)]),
    ]),
    corpo,
  ]);
}

/* --- Testata di un esercizio ----------------------------------------------- */

function testaEsercizio(entry, sessione, bi, ei, ridisegnaTutto, aggiornaTesta) {
  return el('div', { class: 'exblock__head' }, [
    el('div', { class: 'exblock__thumb' }, [data.miniatura(entry.exId, entry.mediaId, entry.name)]),
    el('div', { class: 'exblock__name' }, [
      data.nomeDi(entry.exId, entry.name),
      el('small', {
        text: [
          entry.technique ? tec.descriviTecnica(entry.technique) : null,
          entry.targetReps ? `obiettivo ${entry.targetReps}` : null,
          entry.perLato ? 'un lato per volta' : null,
          entry.restSec ? `recupero ${entry.restSec}s` : 'senza recupero',
        ].filter(Boolean).join(' · '),
      }),
      // Il perche' del carico proposto. Il calcolo c'era gia': fino a ieri lo
      // buttavamo via senza mostrarlo, ed e' proprio il pezzo che fa la
      // differenza fra "l'app dice 62,5" e "so perche' dice 62,5".
      spiegazione(sessione, entry),
    ]),
    el('button', {
      class: 'btn btn--ghost btn--sm', 'aria-label': 'Rimuovi esercizio',
      'on:click': async () => {
        const ok = await confirmModal({
          title: 'Rimuovere l\'esercizio?', message: data.nomeDi(entry.exId, entry.name),
          confirmLabel: 'Rimuovi', danger: true,
        });
        if (!ok) return;
        sessione.blocks.splice(bi, 1);
        store.updateActive(() => {});
        ridisegnaTutto();
        aggiornaTesta();
      },
    }, [icon('trash', 15)]),
  ]);
}

/* --- Timer per le serie a tempo -------------------------------------------- */

/**
 * Due timer nello stesso posto, scelti da quello che la scheda chiede.
 *
 * Con un obiettivo in secondi va in CONTO ALLA ROVESCIA: un plank da 45 e'
 * "arrivare a 45 e sentirlo", e un cronometro che sale non te lo dice. Gli
 * ultimi secondi suonano come il recupero, cosi' non devi guardare lo
 * schermo mentre sei in tenuta.
 *
 * Senza obiettivo resta il cronometro in avanti: e' il caso dello stretching
 * o di una tenuta a esaurimento, dove il numero lo scopri alla fine.
 *
 * In entrambi i casi quello che finisce nel diario e' il tempo TENUTO
 * davvero, non quello prescritto: se molli a 38 su un obiettivo di 45,
 * registra 38.
 */
function cronometro(campoSecondi, serie, salva, aggiornaTesta, obiettivo = 0) {
  const rovescio = obiettivo > 0;
  const display = el('span', { class: 'crono__t num', text: rovescio ? fmtClock(obiettivo) : '0:00' });
  let interval = null;
  let da = 0;
  let suonati = new Set();

  const etichetta = rovescio ? `${obiettivo}s` : 'Cronometro';
  const bottone = el('button', {
    class: 'crono__btn', type: 'button',
    'aria-label': rovescio ? 'Avvia il conto alla rovescia' : 'Avvia cronometro',
  }, [icon('play', 15), etichetta]);

  const ferma = (scrivi) => {
    if (!interval) return;
    clearInterval(interval);
    interval = null;
    const trascorsi = Math.round((Date.now() - da) / 1000);
    if (scrivi && trascorsi > 0) {
      serie.seconds = String(Math.min(trascorsi, rovescio ? obiettivo : trascorsi));
      campoSecondi.value = serie.seconds;
      salva();
      aggiornaTesta();
    }
    bottone.replaceChildren(icon('play', 15), document.createTextNode(etichetta));
    bottone.classList.remove('is-running');
    display.classList.remove('is-fine');
    display.textContent = rovescio ? fmtClock(obiettivo) : '0:00';
  };

  bottone.addEventListener('click', () => {
    if (interval) { ferma(true); return; }
    da = Date.now();
    suonati = new Set();
    display.textContent = rovescio ? fmtClock(obiettivo) : '0:00';
    display.classList.remove('is-fine');
    bottone.replaceChildren(icon('check', 15), document.createTextNode('Ferma'));
    bottone.classList.add('is-running');

    const conto = store.getSettings().countdown ?? 10;
    const conSuono = store.getSettings().sound !== false;

    interval = setInterval(() => {
      const trascorsi = Math.round((Date.now() - da) / 1000);
      if (!rovescio) {
        display.textContent = fmtClock(trascorsi);
        return;
      }

      const rimasti = Math.max(0, obiettivo - trascorsi);
      display.textContent = fmtClock(rimasti);

      // Un bip per secondo negli ultimi, e uno diverso alla fine. Il Set
      // evita di risuonare lo stesso secondo: il timer batte ogni 250 ms.
      if (conSuono && rimasti > 0 && rimasti <= conto && !suonati.has(rimasti)) {
        suonati.add(rimasti);
        audio.bipConto();
      }
      if (rimasti === 0) {
        display.classList.add('is-fine');
        if (conSuono && !suonati.has(0)) { suonati.add(0); audio.bipFine(); }
        // Il tempo tenuto e' quello prescritto: ci sei arrivato.
        clearInterval(interval);
        interval = null;
        serie.seconds = String(obiettivo);
        campoSecondi.value = serie.seconds;
        salva();
        aggiornaTesta();
        bottone.replaceChildren(icon('play', 15), document.createTextNode(etichetta));
        bottone.classList.remove('is-running');
      }
    }, 250);
  });

  return el('div', { class: `crono ${rovescio ? 'crono--rovescio' : ''}` }, [bottone, display]);
}

/* --- Scelta di un esercizio da aggiungere --------------------------------- */

function scegliEsercizio(sessione, dopo) {
  modal((close) => {
    const frag = document.createDocumentFragment();
    const input = el('input', {
      class: 'input', type: 'search', placeholder: 'Cerca un esercizio…', autocomplete: 'off',
    });
    const lista = el('div', { class: 'list', style: 'max-height:50vh;overflow-y:auto' });

    const disegna = (termine) => {
      const risultati = data.search({ query: termine }).slice(0, 40);
      lista.replaceChildren();
      if (!risultati.length) {
        lista.append(el('p', { class: 'faint', text: 'Nessun risultato.' }));
        return;
      }
      for (const ex of risultati) {
        lista.append(
          el('button', {
            class: 'row', type: 'button',
            'on:click': () => {
              const modo = modes.modoSuggerito(ex);
              sessione.blocks.push(store.bloccoSingolo({
                exId: ex.i, name: ex.n, mediaId: ex.m, mode: modo, technique: null,
                restSec: store.getSettings().restDefault,
                targetReps: '', targetTime: modes.haCampo(modo, 'seconds') ? 30 : null,
                sets: [store.serieVuota(null)],
              }));
              store.updateActive(() => {});
              close();
              dopo();
            },
          }, [
            el('div', { class: 'row__thumb' }, [data.miniatura(ex.i, ex.m, data.nome(ex))]),
            el('div', { class: 'row__main' }, [
              el('div', { class: 'row__title', text: data.nome(ex) }),
              el('div', { class: 'row__sub', text: `${data.labelTarget(ex.t)} · ${data.labelEquipment(ex.e)}` }),
            ]),
          ]),
        );
      }
    };

    input.addEventListener('input', debounce((e) => disegna(e.target.value), 150));
    disegna('');

    frag.append(
      el('h2', { class: 'modal__title', text: 'Aggiungi esercizio' }),
      el('label', { class: 'field' }, [input]),
      lista,
      el('div', { class: 'modal__actions' }, [
        el('button', { class: 'btn btn--ghost btn--block', text: 'Chiudi', 'on:click': close }),
      ]),
    );
    return frag;
  });
}

/* --- Timer di recupero ---------------------------------------------------- */

function avviaRecupero(secondi, motivo = '') {
  fermaRecupero();
  let rimasti = secondi;

  const tempo = el('span', { class: 'rest__time', text: fmtClock(rimasti) });
  const fill = el('div', { class: 'rest__fill', style: 'width:100%' });
  const node = el('div', { class: 'rest', role: 'timer', 'aria-label': 'Recupero' }, [
    el('div', {}, [
      tempo,
      motivo ? el('small', { class: 'rest__motivo', text: motivo }) : null,
    ]),
    el('div', { class: 'rest__bar' }, [fill]),
    el('button', {
      class: 'rest__x', type: 'button', 'aria-label': 'Chiudi timer',
      'on:click': fermaRecupero,
    }, [icon('close', 16)]),
  ]);
  document.body.append(node);

  const impostazioni = store.getSettings();
  const conSuono = impostazioni.sound !== false;
  // Da quanti secondi prima della fine parte il conto alla rovescia.
  const daQuando = Math.max(0, Math.min(60, impostazioni.countdown ?? 10));

  const interval = setInterval(() => {
    rimasti -= 1;
    tempo.textContent = fmtClock(Math.max(0, rimasti));
    fill.style.width = `${Math.max(0, (rimasti / secondi) * 100)}%`;
    if (conSuono && rimasti > 0 && rimasti <= daQuando) audio.bipConto();
    if (rimasti <= 0) {
      clearInterval(interval);
      tempo.textContent = 'Vai!';
      if (conSuono) audio.bipFine();
      navigator.vibrate?.([120, 60, 120]);
      setTimeout(fermaRecupero, 2500);
    }
  }, 1000);

  restTimer = { node, interval };
}

function fermaRecupero() {
  if (!restTimer) return;
  clearInterval(restTimer.interval);
  restTimer.node.remove();
  restTimer = null;
}

let rerender = () => {};
export function setRerender(fn) { rerender = fn; }
