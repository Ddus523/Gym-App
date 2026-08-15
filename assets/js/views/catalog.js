/* Catalogo esercizi: griglia con ricerca e filtri, piu' la scheda dettaglio. */

import { el, icon, toast, modal, promptModal, emptyState, backLink, debounce, plural, fmtDateShort } from '../ui.js';
import * as data from '../data.js';
import * as store from '../store.js';

const PAGE = 60;   // quante schede aggiungo a ogni scroll

// Lo stato dei filtri sopravvive alla navigazione: se apro un esercizio e
// torno indietro, ritrovo la ricerca come l'avevo lasciata.
const filtri = { query: '', bodyPart: '', equipment: '', target: '' };
let scrollY = 0;

/* --- Griglia -------------------------------------------------------------- */

export function renderCatalog(root) {
  const head = el('div', { class: 'page-head' }, [
    el('h1', { text: 'Esercizi' }),
    el('p', { text: `${data.getIndex().count} esercizi con animazione e istruzioni in italiano` }),
  ]);

  const input = el('input', {
    class: 'input',
    type: 'search',
    placeholder: 'Cerca: panca, squat, glutei…',
    value: filtri.query,
    'aria-label': 'Cerca esercizi',
    autocomplete: 'off',
  });
  const clear = el('button', {
    class: 'searchbar__clear',
    type: 'button',
    'aria-label': 'Cancella ricerca',
    hidden: !filtri.query,
  }, [icon('close', 16)]);

  const searchbar = el('div', { class: 'searchbar' }, [icon('search'), input, clear]);

  const selects = el('div', { class: 'filters' }, [
    makeSelect('bodyPart', 'b', 'Tutte le zone', data.labelBodyPart),
    makeSelect('equipment', 'e', 'Tutti gli attrezzi', data.labelEquipment),
    makeSelect('target', 't', 'Tutti i muscoli', data.labelTarget),
  ]);

  const active = el('div', { class: 'chips' });
  const count = el('p', { class: 'result-count' });
  const grid = el('div', { class: 'grid' });
  const sentinel = el('div', { class: 'sentinel' });

  let risultati = [];
  let mostrati = 0;

  function aggiungiPagina() {
    const slice = risultati.slice(mostrati, mostrati + PAGE);
    const frag = document.createDocumentFragment();
    for (const ex of slice) frag.append(cardEsercizio(ex));
    grid.append(frag);
    mostrati += slice.length;
  }

  function applica() {
    risultati = data.search(filtri);
    mostrati = 0;
    grid.replaceChildren();
    aggiungiPagina();

    count.textContent = risultati.length
      ? plural(risultati.length, 'esercizio', 'esercizi')
      : '';
    clear.hidden = !filtri.query;

    if (!risultati.length) {
      grid.append(
        emptyState({
          iconName: 'search',
          title: 'Nessun esercizio trovato',
          text: 'Prova con un altro termine o azzera i filtri.',
          action: el('button', {
            class: 'btn btn--primary',
            text: 'Azzera filtri',
            'on:click': () => {
              Object.assign(filtri, { query: '', bodyPart: '', equipment: '', target: '' });
              input.value = '';
              selects.querySelectorAll('select').forEach((s) => { s.value = ''; });
              applica();
            },
          }),
        }),
      );
    }
    disegnaChip();
  }

  function disegnaChip() {
    active.replaceChildren();
    const voci = [
      ['bodyPart', data.labelBodyPart],
      ['equipment', data.labelEquipment],
      ['target', data.labelTarget],
    ];
    for (const [chiave, etichetta] of voci) {
      if (!filtri[chiave]) continue;
      active.append(
        el('button', {
          class: 'chip', 'aria-pressed': 'true', type: 'button',
          'on:click': () => {
            filtri[chiave] = '';
            selects.querySelector(`[data-key="${chiave}"]`).value = '';
            applica();
          },
        }, [etichetta(filtri[chiave]), el('span', { class: 'chip__x', text: '×' })]),
      );
    }
  }

  function makeSelect(chiave, campo, placeholder, etichetta) {
    const sel = el('select', {
      class: 'select',
      dataset: { key: chiave },
      'aria-label': placeholder,
      'on:change': (e) => { filtri[chiave] = e.target.value; applica(); },
    });
    sel.append(el('option', { value: '', text: placeholder }));
    for (const [valore, n] of data.facet(campo)) {
      sel.append(el('option', { value: valore, text: `${etichetta(valore)} (${n})` }));
    }
    sel.value = filtri[chiave];
    return sel;
  }

  input.addEventListener('input', debounce((e) => {
    filtri.query = e.target.value;
    applica();
  }, 160));
  clear.addEventListener('click', () => {
    filtri.query = '';
    input.value = '';
    input.focus();
    applica();
  });

  root.append(head, searchbar, selects, active, count, grid, sentinel, creditFooter());
  applica();

  const io = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting && mostrati < risultati.length) aggiungiPagina();
  }, { rootMargin: '600px' });
  io.observe(sentinel);

  // Ripristina la posizione salvata al momento del click su una scheda.
  // Va fatto dopo che la prima pagina di card e' nel DOM, altrimenti il
  // documento e' ancora troppo corto perche' lo scroll abbia effetto.
  if (scrollY) {
    const target = scrollY;
    scrollY = 0;
    requestAnimationFrame(() => window.scrollTo(0, target));
  }

  return () => io.disconnect();
}

function cardEsercizio(ex) {
  return el('a', {
    class: 'card',
    href: `#/esercizi/${ex.i}`,
    // Memorizzo dove eravamo: tornando indietro dal dettaglio la griglia
    // riparte da qui invece che dall'inizio.
    'on:click': () => { scrollY = window.scrollY; },
  }, [
    el('div', { class: 'card__media' }, [
      el('img', {
        src: data.thumbUrl(ex),
        alt: ex.n,
        loading: 'lazy',
        decoding: 'async',
        width: 180, height: 180,
      }),
    ]),
    el('div', { class: 'card__body' }, [
      el('div', { class: 'card__name', text: ex.n }),
      el('div', { class: 'card__meta' }, [
        el('b', { text: data.labelTarget(ex.t) }),
        el('span', { text: '·' }),
        el('span', { text: data.labelEquipment(ex.e) }),
      ]),
    ]),
  ]);
}

/* --- Dettaglio ------------------------------------------------------------ */

export async function renderExercise(root, id) {
  const ex = data.getExercise(id);
  if (!ex) {
    root.append(
      backLink('#/esercizi', 'Esercizi'),
      emptyState({ title: 'Esercizio non trovato', text: `Nessun esercizio con id ${id}.` }),
    );
    return;
  }

  root.append(backLink('#/esercizi', 'Esercizi'));

  root.append(
    el('div', { class: 'detail__media' }, [
      el('img', {
        src: data.gifUrl(ex),
        alt: `Animazione: ${ex.n}`,
        width: 180, height: 180,
        decoding: 'async',
      }),
    ]),
    el('h1', { class: 'detail__title', text: ex.n }),
    el('div', { class: 'taglist' }, [
      el('span', { class: 'tag tag--accent', text: data.labelTarget(ex.t) }),
      el('span', { class: 'tag', text: data.labelBodyPart(ex.b) }),
      el('span', { class: 'tag', text: data.labelEquipment(ex.e) }),
    ]),
    el('div', { class: 'cluster' }, [
      el('button', {
        class: 'btn btn--primary',
        'on:click': () => aggiungiAScheda(ex),
      }, [icon('plus', 18), 'Aggiungi a una scheda']),
    ]),
  );

  // Il corpo delle istruzioni arriva da details.json, che potrebbe non essere
  // ancora sceso: mostro un segnaposto e lo riempio quando arriva.
  const corpo = el('div', { class: 'section' }, [
    el('p', { class: 'faint', text: 'Caricamento istruzioni…' }),
  ]);
  root.append(corpo);

  try {
    await data.loadDetails();
    const d = data.getDetail(id);
    corpo.replaceChildren();

    if (d?.s?.length) {
      corpo.append(
        el('div', { class: 'section__head' }, [el('h2', { text: 'Esecuzione' })]),
        el('ol', { class: 'steps' }, d.s.map((p) => el('li', { text: p }))),
      );
    }

    // Il muscolo principale ricompare spesso tra i secondari, e voci diverse
    // in inglese ("traps" / "trapezius") collassano sulla stessa etichetta
    // italiana: deduplico sull'etichetta finale, non sulla chiave.
    const muscoli = [...new Set(
      [d?.g, ...(d?.x || [])].filter(Boolean).map(data.labelMuscle),
    )];
    if (muscoli.length) {
      corpo.append(
        el('div', { class: 'section' }, [
          el('div', { class: 'section__head' }, [el('h2', { text: 'Muscoli coinvolti' })]),
          el('div', { class: 'taglist' },
            muscoli.map((m) => el('span', { class: 'tag', text: m }))),
        ]),
      );
    }
  } catch {
    corpo.replaceChildren(
      el('p', { class: 'faint', text: 'Non è stato possibile caricare le istruzioni.' }),
    );
  }

  // Storico personale su questo esercizio, se esiste.
  const storico = store.exerciseHistory(id);
  if (storico.length) {
    const best = storico.reduce(
      (b, s) => (s.best && s.best.weight > (b?.weight ?? -1) ? s.best : b), null,
    );
    root.append(
      el('div', { class: 'section' }, [
        el('div', { class: 'section__head' }, [
          el('h2', { text: 'I tuoi progressi' }),
          best ? el('span', { class: 'faint', text: `record ${best.weight} kg × ${best.reps}` }) : null,
        ]),
        el('div', { class: 'list' }, storico.slice(0, 8).map((s) =>
          el('div', { class: 'row', style: 'cursor:default' }, [
            el('div', { class: 'row__main' }, [
              el('div', { class: 'row__title', text: fmtDateShort(s.date) }),
              el('div', {
                class: 'row__sub',
                text: s.sets.map((x) => `${x.weight}×${x.reps}`).join('  ·  '),
              }),
            ]),
            el('div', { class: 'row__side faint num', text: `${Math.round(s.volume)} kg` }),
          ]),
        )),
      ]),
    );
  }

  root.append(creditFooter());
}

/* --- Aggiunta a una scheda ------------------------------------------------ */

export function aggiungiAScheda(ex) {
  const schede = store.getRoutines();

  modal((close) => {
    const frag = document.createDocumentFragment();
    frag.append(
      el('h2', { class: 'modal__title', text: 'Aggiungi a una scheda' }),
      el('p', { class: 'modal__sub', text: ex.n }),
    );

    const serie = el('input', { class: 'input', type: 'number', min: '1', max: '20', value: '3', inputmode: 'numeric' });
    const ripetizioni = el('input', { class: 'input', type: 'text', value: '8-12', placeholder: 'es. 8-12' });
    const recupero = el('input', { class: 'input', type: 'number', min: '0', step: '15', value: String(store.getSettings().restDefault), inputmode: 'numeric' });

    frag.append(
      el('div', { class: 'filters' }, [
        el('label', { class: 'field' }, [el('span', { text: 'Serie' }), serie]),
        el('label', { class: 'field' }, [el('span', { text: 'Ripetizioni' }), ripetizioni]),
        el('label', { class: 'field' }, [el('span', { text: 'Recupero (s)' }), recupero]),
      ]),
    );

    const voce = () => ({
      exId: ex.i,
      name: ex.n,
      mediaId: ex.m,
      sets: Math.max(1, Number(serie.value) || 3),
      reps: ripetizioni.value.trim() || '8-12',
      rest: Math.max(0, Number(recupero.value) || 0),
    });

    frag.append(el('p', { class: 'eyebrow', text: 'Scegli la scheda', style: 'margin:18px 0 8px' }));

    const lista = el('div', { class: 'list' });
    for (const r of schede) {
      lista.append(
        el('button', { class: 'row', type: 'button', 'on:click': () => {
          r.items = r.items || [];
          r.items.push(voce());
          store.saveRoutine(r);
          close();
          toast(`Aggiunto a "${r.name}"`, 'ok');
        } }, [
          el('div', { class: 'row__main' }, [
            el('div', { class: 'row__title', text: r.name }),
            el('div', { class: 'row__sub', text: plural((r.items || []).length, 'esercizio', 'esercizi') }),
          ]),
          el('div', { class: 'row__chev' }, [icon('chev')]),
        ]),
      );
    }
    if (!schede.length) {
      lista.append(el('p', { class: 'faint', text: 'Non hai ancora nessuna scheda.' }));
    }
    frag.append(lista);

    frag.append(
      el('div', { class: 'modal__actions' }, [
        el('button', { class: 'btn btn--ghost', text: 'Annulla', 'on:click': close }),
        el('button', { class: 'btn btn--primary', text: 'Nuova scheda', 'on:click': async () => {
          const item = voce();
          close();
          const nome = await promptModal({
            title: 'Nuova scheda',
            label: 'Nome',
            value: 'Scheda A',
            confirmLabel: 'Crea',
          });
          if (!nome) return;
          const id = store.saveRoutine({ name: nome, items: [item] });
          toast('Scheda creata', 'ok');
          location.hash = `#/schede/${id}`;
        } }),
      ]),
    );
    return frag;
  });
}

/* --- Attribuzione --------------------------------------------------------- */
/* Obbligatoria: le immagini e le animazioni sono di Gym visual e la licenza
   del dataset richiede che il credito resti visibile. */

export function creditFooter() {
  return el('div', { class: 'credit' }, [
    el('p', {}, [
      'Immagini e animazioni ',
      el('a', { href: 'https://gymvisual.com/', target: '_blank', rel: 'noopener noreferrer', text: '© Gym visual' }),
      '. Dati esercizi su licenza MIT, da ',
      el('a', { href: 'https://github.com/hasaneyldrm/exercises-dataset', target: '_blank', rel: 'noopener noreferrer', text: 'exercises-dataset' }),
      '.',
    ]),
  ]);
}
