/* Schede di allenamento: elenco, editor, riordino degli esercizi. */

import {
  el, icon, toast, modal, promptModal, confirmModal, emptyState, backLink, plural,
} from '../ui.js';
import * as data from '../data.js';
import * as store from '../store.js';
import { creditFooter } from './catalog.js';

/* --- Elenco --------------------------------------------------------------- */

export function renderRoutines(root) {
  const schede = store.getRoutines();

  root.append(
    el('div', { class: 'between page-head' }, [
      el('div', {}, [
        el('h1', { text: 'Schede' }),
        el('p', { text: 'Gli allenamenti che hai preparato' }),
      ]),
      el('button', {
        class: 'btn btn--primary btn--sm',
        'on:click': nuovaScheda,
      }, [icon('plus', 16), 'Nuova']),
    ]),
  );

  if (!schede.length) {
    root.append(
      emptyState({
        iconName: 'book',
        title: 'Nessuna scheda',
        text: 'Crea una scheda e riempila con gli esercizi dal catalogo.',
        action: el('div', { class: 'cluster', style: 'justify-content:center' }, [
          el('button', { class: 'btn btn--primary', text: 'Crea la prima scheda', 'on:click': nuovaScheda }),
          el('a', { class: 'btn btn--ghost', href: '#/esercizi', text: 'Sfoglia esercizi' }),
        ]),
      }),
      creditFooter(),
    );
    return;
  }

  const lista = el('div', { class: 'list' });
  for (const r of schede) {
    const n = (r.items || []).length;
    lista.append(
      el('a', { class: 'row', href: `#/schede/${r.id}` }, [
        el('div', { class: 'row__main' }, [
          el('div', { class: 'row__title', text: r.name }),
          el('div', {
            class: 'row__sub',
            text: n
              ? `${plural(n, 'esercizio', 'esercizi')} · ${plural(serieTotali(r), 'serie', 'serie')}`
              : 'Vuota',
          }),
        ]),
        el('div', { class: 'row__chev' }, [icon('chev')]),
      ]),
    );
  }
  root.append(lista, creditFooter());
}

const serieTotali = (r) =>
  (r.items || []).reduce((t, i) => t + (Number(i.sets) || 0), 0);

async function nuovaScheda() {
  const nome = await promptModal({
    title: 'Nuova scheda',
    label: 'Nome',
    placeholder: 'es. Petto e tricipiti',
    value: '',
    confirmLabel: 'Crea',
  });
  if (!nome) return;
  const id = store.saveRoutine({ name: nome, items: [] });
  location.hash = `#/schede/${id}`;
}

/* --- Editor --------------------------------------------------------------- */

export function renderRoutine(root, id) {
  const scheda = store.getRoutine(id);
  if (!scheda) {
    root.append(
      backLink('#/schede', 'Schede'),
      emptyState({ title: 'Scheda non trovata' }),
    );
    return;
  }
  scheda.items = scheda.items || [];

  const ridisegna = () => {
    root.replaceChildren();
    renderRoutine(root, id);
  };

  root.append(backLink('#/schede', 'Schede'));

  root.append(
    el('div', { class: 'between page-head' }, [
      el('div', { style: 'min-width:0' }, [
        el('h1', { text: scheda.name }),
        el('p', {
          text: scheda.items.length
            ? `${plural(scheda.items.length, 'esercizio', 'esercizi')} · ${plural(serieTotali(scheda), 'serie', 'serie')}`
            : 'Ancora vuota',
        }),
      ]),
      el('button', {
        class: 'btn btn--ghost btn--icon',
        'aria-label': 'Rinomina scheda',
        'on:click': async () => {
          const nome = await promptModal({
            title: 'Rinomina scheda', label: 'Nome', value: scheda.name,
          });
          if (!nome) return;
          store.saveRoutine({ ...scheda, name: nome });
          ridisegna();
        },
      }, [icon('edit', 18)]),
    ]),
  );

  if (scheda.items.length) {
    root.append(
      el('button', {
        class: 'btn btn--primary btn--block',
        'on:click': () => avviaDaScheda(scheda),
      }, [icon('play', 18), 'Inizia questo allenamento']),
    );
  }

  const lista = el('div', { class: 'list mt' });

  scheda.items.forEach((item, i) => {
    lista.append(
      el('div', { class: 'row', style: 'cursor:default' }, [
        el('div', { class: 'row__thumb' }, [
          el('img', {
            src: data.thumbUrlFor(item.exId, item.mediaId),
            alt: '', loading: 'lazy', decoding: 'async',
          }),
        ]),
        el('div', { class: 'row__main' }, [
          el('div', { class: 'row__title', text: item.name }),
          el('div', {
            class: 'row__sub',
            text: `${item.sets} × ${item.reps} · recupero ${item.rest}s`,
          }),
        ]),
        el('div', { class: 'cluster', style: 'flex-wrap:nowrap;gap:4px' }, [
          el('button', {
            class: 'btn btn--ghost btn--sm', 'aria-label': 'Sposta su',
            disabled: i === 0,
            'on:click': () => { sposta(scheda, i, -1); ridisegna(); },
          }, ['↑']),
          el('button', {
            class: 'btn btn--ghost btn--sm', 'aria-label': 'Sposta giù',
            disabled: i === scheda.items.length - 1,
            'on:click': () => { sposta(scheda, i, 1); ridisegna(); },
          }, ['↓']),
          el('button', {
            class: 'btn btn--ghost btn--sm', 'aria-label': 'Modifica',
            'on:click': () => modificaVoce(scheda, i, ridisegna),
          }, [icon('edit', 15)]),
        ]),
      ]),
    );
  });

  if (!scheda.items.length) {
    lista.append(
      emptyState({
        iconName: 'dumbbell',
        title: 'Scheda vuota',
        text: 'Aggiungi esercizi dal catalogo.',
        action: el('a', { class: 'btn btn--primary', href: '#/esercizi', text: 'Vai al catalogo' }),
      }),
    );
  }

  root.append(lista);

  root.append(
    el('div', { class: 'cluster mt' }, [
      el('a', { class: 'btn btn--ghost', href: '#/esercizi' }, [icon('plus', 16), 'Aggiungi esercizi']),
      el('button', {
        class: 'btn btn--danger',
        'on:click': async () => {
          const ok = await confirmModal({
            title: 'Eliminare la scheda?',
            message: `"${scheda.name}" verrà rimossa. Gli allenamenti già registrati nel diario restano.`,
            confirmLabel: 'Elimina',
            danger: true,
          });
          if (!ok) return;
          store.deleteRoutine(id);
          toast('Scheda eliminata');
          location.hash = '#/schede';
        },
      }, [icon('trash', 16), 'Elimina scheda']),
    ]),
    creditFooter(),
  );
}

function sposta(scheda, i, delta) {
  const j = i + delta;
  if (j < 0 || j >= scheda.items.length) return;
  [scheda.items[i], scheda.items[j]] = [scheda.items[j], scheda.items[i]];
  store.saveRoutine(scheda);
}

function modificaVoce(scheda, i, dopo) {
  const item = scheda.items[i];
  modal((close) => {
    const serie = el('input', { class: 'input', type: 'number', min: '1', max: '20', value: String(item.sets), inputmode: 'numeric' });
    const ripetizioni = el('input', { class: 'input', type: 'text', value: item.reps });
    const recupero = el('input', { class: 'input', type: 'number', min: '0', step: '15', value: String(item.rest), inputmode: 'numeric' });

    const frag = document.createDocumentFragment();
    frag.append(
      el('h2', { class: 'modal__title', text: 'Modifica esercizio' }),
      el('p', { class: 'modal__sub', text: item.name }),
      el('div', { class: 'filters' }, [
        el('label', { class: 'field' }, [el('span', { text: 'Serie' }), serie]),
        el('label', { class: 'field' }, [el('span', { text: 'Ripetizioni' }), ripetizioni]),
        el('label', { class: 'field' }, [el('span', { text: 'Recupero (s)' }), recupero]),
      ]),
      el('div', { class: 'modal__actions' }, [
        el('button', {
          class: 'btn btn--danger', text: 'Rimuovi',
          'on:click': () => {
            scheda.items.splice(i, 1);
            store.saveRoutine(scheda);
            close();
            dopo();
          },
        }),
        el('button', {
          class: 'btn btn--primary', text: 'Salva',
          'on:click': () => {
            item.sets = Math.max(1, Number(serie.value) || 1);
            item.reps = ripetizioni.value.trim() || '8-12';
            item.rest = Math.max(0, Number(recupero.value) || 0);
            store.saveRoutine(scheda);
            close();
            dopo();
          },
        }),
      ]),
    );
    return frag;
  });
}

/** Avvia una sessione, avvisando se ce n'e' gia' una aperta. */
export async function avviaDaScheda(scheda) {
  if (store.getActive()) {
    const ok = await confirmModal({
      title: 'Allenamento già in corso',
      message: 'Iniziandone uno nuovo perderai quello non salvato. Vuoi continuare?',
      confirmLabel: 'Inizia comunque',
      danger: true,
    });
    if (!ok) return;
  }
  store.startSession(scheda);
  location.hash = '#/allena';
}
