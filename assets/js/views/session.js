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

let restTimer = null;

export function renderSession(root) {
  const attiva = store.getActive();
  return attiva ? renderInCorso(root, attiva) : renderAvvio(root);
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
  const precedente = store.ultimaEsecuzione(entry.exId, sessione.routineId);
  if (!precedente) return null;

  const ex = data.getExercise(entry.exId);
  const prog = store.progressioneDi(entry, sessione.groupId);

  return prg.suggerisci({
    precedente,
    prog,
    equipment: ex?.e,
    mode: entry.mode,
    repRange: store.rangeRipetizioni(entry.targetReps),
  });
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
function tendinaRipetizioni(serie, range, onChange) {
  const partenza = range.min;
  const sel = el('select', { class: 'setselect', 'aria-label': 'Ripetizioni' });

  const valori = [];
  for (let v = partenza; v < partenza + QUANTE_OPZIONI; v++) valori.push(v);

  // Se il valore salvato sta fuori dall'elenco (serie andata male, o
  // scritta a mano), lo aggiungo in cima invece di perderlo.
  const attuale = parseNum(serie.reps);
  if (attuale > 0 && !valori.includes(attuale)) valori.unshift(attuale);

  sel.append(el('option', { value: '', text: '—' }));
  for (const v of valori) sel.append(el('option', { value: String(v), text: String(v) }));
  sel.append(el('option', { value: '__altro', text: 'altro…' }));
  sel.value = attuale > 0 ? String(attuale) : '';

  sel.addEventListener('change', () => {
    if (sel.value === '__altro') {
      const scritto = window.prompt('Quante ripetizioni?', String(attuale || partenza));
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

/* --- Riga di una serie ----------------------------------------------------- */

/**
 * Costruisce una riga di registrazione, con le sue eventuali sotto-righe di
 * tecnica. Usata sia dai blocchi singoli sia da quelli a giri, cosi' il
 * comportamento (eredita dalla precedente, avvia il recupero) resta uno solo.
 */
function rigaSerie({
  entry, serie, indice, etichetta, salva, aggiornaTesta, alCompletamento,
  suggerito, suRipropaga,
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
      });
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
        sotto.before(cronometro(riga.querySelector('input'), serie, salva, aggiornaTesta));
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
          entry.restSec ? `recupero ${entry.restSec}s` : 'senza recupero',
        ].filter(Boolean).join(' · '),
      }),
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

/* --- Cronometro per le serie a tempo -------------------------------------- */

function cronometro(campoSecondi, serie, salva, aggiornaTesta) {
  const display = el('span', { class: 'crono__t num', text: '0:00' });
  let interval = null;
  let da = 0;

  const bottone = el('button', {
    class: 'crono__btn', type: 'button', 'aria-label': 'Avvia cronometro',
  }, [icon('play', 15), 'Cronometro']);

  const ferma = (scrivi) => {
    if (!interval) return;
    clearInterval(interval);
    interval = null;
    const trascorsi = Math.round((Date.now() - da) / 1000);
    if (scrivi && trascorsi > 0) {
      serie.seconds = String(trascorsi);
      campoSecondi.value = serie.seconds;
      salva();
      aggiornaTesta();
    }
    bottone.replaceChildren(icon('play', 15), document.createTextNode('Cronometro'));
    bottone.classList.remove('is-running');
  };

  bottone.addEventListener('click', () => {
    if (interval) { ferma(true); return; }
    da = Date.now();
    display.textContent = '0:00';
    bottone.replaceChildren(icon('check', 15), document.createTextNode('Ferma'));
    bottone.classList.add('is-running');
    interval = setInterval(() => {
      display.textContent = fmtClock(Math.round((Date.now() - da) / 1000));
    }, 250);
  });

  return el('div', { class: 'crono' }, [bottone, display]);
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
