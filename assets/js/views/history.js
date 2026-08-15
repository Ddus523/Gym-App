/* Diario: elenco degli allenamenti registrati e scheda del singolo giorno. */

import {
  el, icon, toast, confirmModal, emptyState, backLink, plural,
  fmtVolume, fmtDuration, fmtRelativeDay, fmtDate,
} from '../ui.js';
import * as data from '../data.js';
import * as store from '../store.js';
import { creditFooter } from './catalog.js';

export function renderHistory(root) {
  const sessioni = store.getSessions();

  root.append(
    el('div', { class: 'page-head' }, [
      el('h1', { text: 'Diario' }),
      el('p', {
        text: sessioni.length
          ? plural(sessioni.length, 'allenamento registrato', 'allenamenti registrati')
          : 'Qui finiscono gli allenamenti che completi',
      }),
    ]),
  );

  if (!sessioni.length) {
    root.append(
      emptyState({
        iconName: 'calendar',
        title: 'Diario vuoto',
        text: 'Completa il primo allenamento e lo ritroverai qui, con volume e durata.',
        action: el('a', { class: 'btn btn--primary', href: '#/allena', text: 'Inizia ad allenarti' }),
      }),
      creditFooter(),
    );
    return;
  }

  // Raggruppo per mese: scorrere una lista piatta di mesi di allenamenti
  // e' scomodo, mentre gli stacchi mensili danno subito il senso del ritmo.
  const perMese = new Map();
  for (const s of sessioni) {
    const d = new Date(s.endedAt || s.startedAt);
    const chiave = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, '0')}`;
    if (!perMese.has(chiave)) {
      perMese.set(chiave, {
        etichetta: d.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }),
        voci: [],
      });
    }
    perMese.get(chiave).voci.push(s);
  }

  for (const { etichetta, voci } of perMese.values()) {
    const volumeMese = voci.reduce((t, s) => t + store.sessionVolume(s), 0);
    root.append(
      el('div', { class: 'section' }, [
        el('div', { class: 'section__head' }, [
          el('h2', { text: etichetta[0].toUpperCase() + etichetta.slice(1) }),
          el('span', { class: 'faint num', text: fmtVolume(volumeMese) }),
        ]),
        el('div', { class: 'list' }, voci.map(riga)),
      ]),
    );
  }

  root.append(creditFooter());
}

function riga(s) {
  const volume = store.sessionVolume(s);
  const durata = s.endedAt
    ? fmtDuration(new Date(s.endedAt) - new Date(s.startedAt))
    : null;
  return el('a', { class: 'row', href: `#/diario/${s.id}` }, [
    el('div', { class: 'row__main' }, [
      el('div', { class: 'row__title', text: s.name }),
      el('div', {
        class: 'row__sub',
        text: [
          fmtRelativeDay(s.endedAt || s.startedAt),
          plural(s.entries.length, 'esercizio', 'esercizi'),
          durata,
        ].filter(Boolean).join(' · '),
      }),
    ]),
    el('div', { class: 'row__side' }, [
      el('div', { class: 'num', style: 'font-weight:700', text: fmtVolume(volume) }),
      el('div', { class: 'faint', style: 'font-size:11px', text: 'volume' }),
    ]),
  ]);
}

/* --- Dettaglio di un allenamento ------------------------------------------ */

export function renderSessionDetail(root, id) {
  const s = store.getSession(id);
  if (!s) {
    root.append(backLink('#/diario', 'Diario'), emptyState({ title: 'Allenamento non trovato' }));
    return;
  }

  const volume = store.sessionVolume(s);
  const serie = store.sessionSets(s);
  const durata = s.endedAt ? new Date(s.endedAt) - new Date(s.startedAt) : 0;

  root.append(
    backLink('#/diario', 'Diario'),
    el('div', { class: 'page-head' }, [
      el('h1', { text: s.name }),
      el('p', { text: fmtDate(s.endedAt || s.startedAt) }),
    ]),
    el('div', { class: 'kpis' }, [
      kpi(fmtVolume(volume), '', 'Volume'),
      kpi(String(serie), '', 'Serie'),
      kpi(durata ? fmtDuration(durata) : '—', '', 'Durata'),
    ]),
  );

  const lista = el('div', { class: 'list mt' });
  for (const e of s.entries) {
    const volEx = e.sets.reduce((t, x) => t + x.weight * x.reps, 0);
    lista.append(
      el('div', { class: 'exblock' }, [
        el('div', { class: 'exblock__head' }, [
          el('div', { class: 'exblock__thumb' }, [
            el('img', { src: data.thumbUrlFor(e.exId, e.mediaId), alt: '', loading: 'lazy', decoding: 'async' }),
          ]),
          el('div', { class: 'exblock__name' }, [
            e.name,
            el('small', { text: `${plural(e.sets.length, 'serie', 'serie')} · ${fmtVolume(volEx)}` }),
          ]),
          el('a', {
            class: 'btn btn--ghost btn--sm',
            href: `#/esercizi/${e.exId}`,
            'aria-label': 'Vedi esercizio',
          }, [icon('chev', 15)]),
        ]),
        el('div', { class: 'sets' }, [
          el('div', { class: 'sets__head' }, [
            el('span', { text: '#' }),
            el('span', { text: 'Peso' }),
            el('span', { text: 'Rip.' }),
            el('span', { text: '' }),
          ]),
          ...e.sets.map((x, i) =>
            el('div', { class: 'setrow', style: 'padding:6px 4px' }, [
              el('span', { class: 'setrow__n', text: String(i + 1) }),
              el('span', { class: 'center num', text: x.weight ? `${x.weight} kg` : '—' }),
              el('span', { class: 'center num', text: String(x.reps) }),
              el('span', {}),
            ]),
          ),
        ]),
      ]),
    );
  }
  root.append(lista);

  root.append(
    el('div', { class: 'cluster mt' }, [
      el('button', {
        class: 'btn btn--danger',
        'on:click': async () => {
          const ok = await confirmModal({
            title: 'Eliminare questo allenamento?',
            message: 'Sparirà dal diario e dalle statistiche.',
            confirmLabel: 'Elimina',
            danger: true,
          });
          if (!ok) return;
          store.deleteSession(id);
          toast('Allenamento eliminato');
          location.hash = '#/diario';
        },
      }, [icon('trash', 16), 'Elimina']),
    ]),
    creditFooter(),
  );
}

function kpi(valore, unita, etichetta) {
  return el('div', { class: 'kpi' }, [
    el('div', { class: 'kpi__val' }, [valore, unita ? el('small', { text: ' ' + unita }) : null]),
    el('div', { class: 'kpi__lbl', text: etichetta }),
  ]);
}
