/*
 * Allenamento in corso.
 *
 * Nota sul render: i campi peso/ripetizioni scrivono direttamente nello store
 * senza ridisegnare, altrimenti l'input perderebbe il focus a ogni tasto.
 * Si ridisegna solo sui cambi strutturali (aggiunta/rimozione di serie o
 * esercizi).
 */

import {
  el, icon, toast, modal, confirmModal, emptyState, plural,
  fmtVolume, fmtDuration, fmtClock, debounce,
} from '../ui.js';
import * as data from '../data.js';
import * as store from '../store.js';
import { creditFooter } from './catalog.js';
import { avviaDaScheda } from './routines.js';

let restTimer = null;   // { node, interval } del pannello di recupero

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
      'on:click': async () => {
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
              el('div', { class: 'row__sub', text: plural((r.items || []).length, 'esercizio', 'esercizi') }),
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
    const vol = sessione.entries.reduce((t, e) =>
      t + e.sets.reduce((s, x) => s + (x.done ? (Number(x.weight) || 0) * (Number(x.reps) || 0) : 0), 0), 0);
    const fatte = sessione.entries.reduce((t, e) => t + e.sets.filter((s) => s.done).length, 0);
    testaVolume.textContent = `${fmtVolume(vol)} · ${plural(fatte, 'serie', 'serie')}`;
    testaDurata.textContent = fmtDuration(Date.now() - iniziata.getTime());
  };

  root.append(
    el('div', { class: 'between page-head' }, [
      el('div', { style: 'min-width:0' }, [
        el('h1', { text: sessione.name }),
        el('p', {}, [testaDurata, ' · ', testaVolume]),
      ]),
    ]),
  );

  const contenitore = el('div');
  root.append(contenitore);

  function ridisegnaEsercizi() {
    contenitore.replaceChildren();
    if (!sessione.entries.length) {
      contenitore.append(
        emptyState({
          iconName: 'dumbbell',
          title: 'Nessun esercizio',
          text: 'Aggiungi il primo esercizio per iniziare a registrare.',
          action: el('button', {
            class: 'btn btn--primary', text: 'Aggiungi esercizio',
            'on:click': () => scegliEsercizio(sessione, ridisegnaEsercizi),
          }),
        }),
      );
      return;
    }
    sessione.entries.forEach((entry, idx) => {
      contenitore.append(bloccoEsercizio(sessione, entry, idx, ridisegnaEsercizi, aggiornaTesta));
    });
  }

  ridisegnaEsercizi();
  aggiornaTesta();

  const orologio = setInterval(aggiornaTesta, 30000);

  root.append(
    el('div', { class: 'cluster mt' }, [
      el('button', {
        class: 'btn btn--ghost',
        'on:click': () => scegliEsercizio(sessione, ridisegnaEsercizi),
      }, [icon('plus', 16), 'Aggiungi esercizio']),
    ]),
    el('div', { class: 'stack mt' }, [
      el('button', {
        class: 'btn btn--primary btn--block',
        'on:click': async () => {
          const fatte = sessione.entries.reduce((t, e) => t + e.sets.filter((s) => s.done).length, 0);
          if (!fatte) {
            const ok = await confirmModal({
              title: 'Nessuna serie completata',
              message: 'Non hai spuntato nessuna serie: non verrà salvato niente nel diario. Chiudere comunque?',
              confirmLabel: 'Chiudi',
              danger: true,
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
            confirmLabel: 'Annulla allenamento',
            danger: true,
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

/* --- Blocco di un esercizio ----------------------------------------------- */

function bloccoEsercizio(sessione, entry, idx, ridisegna, aggiornaTesta) {
  const salva = debounce(() => store.updateActive(() => {}), 400);

  const righe = el('div', { class: 'sets' });

  const intestazione = el('div', { class: 'sets__head' }, [
    el('span', { text: '#' }),
    el('span', { text: 'Peso (kg)' }),
    el('span', { text: 'Ripetizioni' }),
    el('span', { text: '' }),
  ]);

  function disegnaRighe() {
    righe.replaceChildren(intestazione);

    entry.sets.forEach((serie, i) => {
      const peso = el('input', {
        type: 'number', inputmode: 'decimal', step: '0.5', min: '0',
        value: serie.weight ?? '', placeholder: '0',
        'aria-label': `Peso serie ${i + 1}`,
      });
      const reps = el('input', {
        type: 'number', inputmode: 'numeric', min: '0',
        value: serie.reps ?? '',
        // L'obiettivo della scheda fa da suggerimento, non da valore.
        placeholder: entry.targetReps || '0',
        'aria-label': `Ripetizioni serie ${i + 1}`,
      });

      const riga = el('div', { class: `setrow ${serie.done ? 'is-done' : ''}` });

      const spunta = el('button', {
        class: 'setcheck', type: 'button',
        'aria-pressed': String(!!serie.done),
        'aria-label': `Completa serie ${i + 1}`,
        'on:click': () => {
          serie.done = !serie.done;
          // Se spunto senza aver scritto nulla, eredito dalla serie precedente:
          // in palestra si ripete quasi sempre lo stesso carico.
          if (serie.done) {
            const prec = entry.sets[i - 1];
            if (!serie.weight && prec?.weight) serie.weight = prec.weight;
            if (!serie.reps && prec?.reps) serie.reps = prec.reps;
            // Nessuna serie precedente da cui copiare: se l'obiettivo della
            // scheda e' un numero secco ("10") lo uso, se e' un intervallo
            // ("8-12") lascio vuoto e decide l'utente.
            if (!serie.reps && /^\d+$/.test(entry.targetReps || '')) {
              serie.reps = entry.targetReps;
            }
            peso.value = serie.weight ?? '';
            reps.value = serie.reps ?? '';
          }
          store.updateActive(() => {});
          riga.classList.toggle('is-done', serie.done);
          spunta.setAttribute('aria-pressed', String(!!serie.done));
          aggiornaTesta();
          if (serie.done && entry.restSec > 0) avviaRecupero(entry.restSec);
        },
      }, [icon('check', 18)]);

      peso.addEventListener('input', () => { serie.weight = peso.value; salva(); aggiornaTesta(); });
      reps.addEventListener('input', () => { serie.reps = reps.value; salva(); aggiornaTesta(); });

      riga.append(
        el('span', { class: 'setrow__n', text: String(i + 1) }),
        peso, reps, spunta,
      );
      righe.append(riga);
    });

    righe.append(
      el('button', {
        class: 'sets__add', type: 'button',
        'on:click': () => {
          const ultima = entry.sets[entry.sets.length - 1];
          entry.sets.push({ weight: ultima?.weight ?? '', reps: ultima?.reps ?? '', done: false });
          store.updateActive(() => {});
          disegnaRighe();
        },
      }, ['+ Aggiungi serie']),
    );
  }

  disegnaRighe();

  return el('div', { class: 'exblock' }, [
    el('div', { class: 'exblock__head' }, [
      el('div', { class: 'exblock__thumb' }, [
        el('img', {
          src: data.thumbUrlFor(entry.exId, entry.mediaId),
          alt: '', loading: 'lazy', decoding: 'async',
        }),
      ]),
      el('div', { class: 'exblock__name' }, [
        entry.name,
        el('small', {
          text: [
            entry.targetReps ? `obiettivo ${entry.targetReps}` : null,
            entry.restSec ? `recupero ${entry.restSec}s` : 'senza recupero',
          ].filter(Boolean).join(' · '),
        }),
      ]),
      el('button', {
        class: 'btn btn--ghost btn--sm', 'aria-label': 'Rimuovi esercizio',
        'on:click': async () => {
          const ok = await confirmModal({
            title: 'Rimuovere l\'esercizio?',
            message: entry.name,
            confirmLabel: 'Rimuovi',
            danger: true,
          });
          if (!ok) return;
          sessione.entries.splice(idx, 1);
          store.updateActive(() => {});
          ridisegna();
          aggiornaTesta();
        },
      }, [icon('trash', 15)]),
    ]),
    righe,
  ]);
}

/* --- Scelta di un esercizio da aggiungere --------------------------------- */

function scegliEsercizio(sessione, dopo) {
  modal((close) => {
    const frag = document.createDocumentFragment();
    const input = el('input', {
      class: 'input', type: 'search', placeholder: 'Cerca un esercizio…',
      autocomplete: 'off',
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
              sessione.entries.push({
                exId: ex.i,
                name: ex.n,
                mediaId: ex.m,
                restSec: store.getSettings().restDefault,
                sets: [{ weight: '', reps: '', done: false }],
              });
              store.updateActive(() => {});
              close();
              dopo();
            },
          }, [
            el('div', { class: 'row__thumb' }, [
              el('img', { src: data.thumbUrl(ex), alt: '', loading: 'lazy', decoding: 'async' }),
            ]),
            el('div', { class: 'row__main' }, [
              el('div', { class: 'row__title', text: ex.n }),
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

function avviaRecupero(secondi) {
  fermaRecupero();

  let rimasti = secondi;
  const tempo = el('span', { class: 'rest__time', text: fmtClock(rimasti) });
  const fill = el('div', { class: 'rest__fill', style: 'width:100%' });

  const node = el('div', { class: 'rest', role: 'timer', 'aria-label': 'Recupero' }, [
    tempo,
    el('div', { class: 'rest__bar' }, [fill]),
    el('button', {
      class: 'rest__x', type: 'button', 'aria-label': 'Chiudi timer',
      'on:click': fermaRecupero,
    }, [icon('close', 16)]),
  ]);
  document.body.append(node);

  const interval = setInterval(() => {
    rimasti -= 1;
    tempo.textContent = fmtClock(Math.max(0, rimasti));
    fill.style.width = `${Math.max(0, (rimasti / secondi) * 100)}%`;
    if (rimasti <= 0) {
      clearInterval(interval);
      tempo.textContent = 'Vai!';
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

/* Il router espone questa funzione per ridisegnare la vista corrente. */
let rerender = () => {};
export function setRerender(fn) { rerender = fn; }
