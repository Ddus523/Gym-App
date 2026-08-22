/* Statistiche: numeri sintetici, volume settimanale, distribuzione muscolare. */

import { el, emptyState, plural, fmtVolume, fmtNum, fmtPeso, fmtDateShort, fmtClock } from '../ui.js';
import * as modes from '../modes.js';
import * as data from '../data.js';
import * as store from '../store.js';
import { creditFooter } from './catalog.js';
import { renderCorpo } from './corpo.js';

const SETTIMANE = 12;

/*
 * Due viste sotto la stessa scheda: l'allenamento e il corpo.
 *
 * Il corpo non ha una scheda sua in fondo perche' cinque sono gia' tante su
 * un telefono stretto, e una sesta le renderebbe tutte illeggibili. Qui
 * dentro sta bene: sono entrambi modi di guardare come sta andando.
 */
export function renderStats(root) {
  let vista = 'allenamento';
  const corpoRoot = el('div', { hidden: true });
  const allenamentoRoot = el('div', {});

  const linguette = el('div', { class: 'linguette' });
  const bottone = (id, testo) => el('button', {
    class: `linguetta ${vista === id ? 'is-attiva' : ''}`,
    type: 'button', 'aria-pressed': String(vista === id),
    'on:click': () => {
      if (vista === id) return;
      vista = id;
      allenamentoRoot.hidden = vista !== 'allenamento';
      corpoRoot.hidden = vista !== 'corpo';
      if (vista === 'corpo' && !corpoRoot.childElementCount) renderCorpo(corpoRoot);
      for (const b of linguette.children) {
        const suo = b.dataset.vista === vista;
        b.classList.toggle('is-attiva', suo);
        b.setAttribute('aria-pressed', String(suo));
      }
    },
    dataset: { vista: id },
  }, [testo]);

  linguette.append(bottone('allenamento', 'Allenamento'), bottone('corpo', 'Corpo'));
  root.append(linguette, allenamentoRoot, corpoRoot);
  renderAllenamento(allenamentoRoot);
}

function renderAllenamento(root) {
  const sessioni = store.getSessions();

  root.append(
    el('div', { class: 'page-head' }, [
      el('h1', { text: 'Statistiche' }),
      el('p', { text: 'Come sta andando il tuo allenamento' }),
    ]),
  );

  if (!sessioni.length) {
    root.append(
      emptyState({
        iconName: 'chart',
        title: 'Ancora niente da mostrare',
        text: 'Registra qualche allenamento e qui compariranno volume, frequenza e muscoli più allenati.',
        action: el('a', { class: 'btn btn--primary', href: '#/allena', text: 'Inizia ad allenarti' }),
      }),
      creditFooter(),
    );
    return;
  }

  const volumeTot = sessioni.reduce((t, s) => t + store.sessionVolume(s), 0);
  const serieTot = sessioni.reduce((t, s) => t + store.sessionSets(s), 0);

  const settimane = raggruppaPerSettimana(sessioni, SETTIMANE);
  const questaSettimana = settimane[settimane.length - 1];

  const secondiTot = sessioni.reduce((t, s) => t + store.sessionSeconds(s), 0);

  const riquadri = [
    kpi(fmtNum(sessioni.length), '', 'Allenamenti'),
    kpi(fmtVolume(volumeTot), '', 'Volume totale'),
    kpi(fmtNum(serieTot), '', 'Serie totali'),
    kpi(String(questaSettimana.count), '', 'Questa settimana'),
  ];
  // Compare solo se ci sono esercizi a tempo: a chi fa solo sala pesi non
  // serve un riquadro fisso sempre a zero.
  if (secondiTot > 0) riquadri.push(kpi(fmtClock(secondiTot), '', 'Tempo a cronometro'));

  root.append(el('div', { class: 'kpis' }, riquadri));

  /* --- Volume per settimana ---------------------------------------------- */

  root.append(
    el('div', { class: 'section' }, [
      el('div', { class: 'section__head' }, [
        el('h2', { text: 'Volume settimanale' }),
        el('span', { class: 'faint', text: 'ultime 12 settimane' }),
      ]),
      el('div', { class: 'panel' }, [graficoBarre(settimane)]),
    ]),
  );

  /* --- Esercizi piu' allenati -------------------------------------------- */

  const perEsercizio = new Map();
  for (const s of sessioni) {
    for (const e of store.entriesDi(s)) {
      const vol = store.entryVolume(e);
      const prec = perEsercizio.get(e.exId) || { name: e.name, volume: 0, serie: 0 };
      prec.volume += vol;
      prec.serie += e.sets.length;
      perEsercizio.set(e.exId, prec);
    }
  }
  const top = [...perEsercizio.entries()]
    .sort((a, b) => b[1].volume - a[1].volume)
    .slice(0, 8);
  const maxVol = top[0]?.[1].volume || 1;

  root.append(
    el('div', { class: 'section' }, [
      el('div', { class: 'section__head' }, [el('h2', { text: 'Esercizi più allenati' })]),
      el('div', { class: 'panel' }, [
        el('div', { class: 'bars' }, top.map(([exId, v]) =>
          el('div', { class: 'bars__item' }, [
            el('div', { class: 'bars__top' }, [
              el('b', { text: data.nomeDi(exId, v.name) }),
              el('span', { text: fmtVolume(v.volume) }),
            ]),
            el('div', { class: 'bars__track' }, [
              el('div', { class: 'bars__fill', style: `width:${(v.volume / maxVol) * 100}%` }),
            ]),
          ]),
        )),
      ]),
    ]),
  );

  /* --- Record personali ---------------------------------------------------- */

  const record = store.tuttiIRecord();
  if (record.length) {
    root.append(
      el('div', { class: 'section' }, [
        el('div', { class: 'section__head' }, [
          el('h2', { text: 'Record personali' }),
          el('span', { class: 'faint', text: 'serie migliore' }),
        ]),
        el('div', { class: 'list' }, record.slice(0, 10).map((r) =>
          el('a', { class: 'row', href: `#/esercizi/${r.exId}` }, [
            el('div', { class: 'row__main' }, [
              el('div', { class: 'row__title', text: data.nomeDi(r.exId, r.name) }),
              el('div', {
                class: 'row__sub',
                text: [
                  fmtDateShort(r.migliorSerie.date),
                  r.miglior1RM ? `massimale stimato ${fmtPeso(r.miglior1RM.valore)} kg` : null,
                ].filter(Boolean).join(' · '),
              }),
            ]),
            el('div', { class: 'row__side' }, [
              el('div', {
                class: 'num', style: 'font-weight:700',
                text: modes.descriviSerie(r.migliorSerie, r.mode, fmtPeso),
              }),
            ]),
          ]),
        )),
      ]),
    );
  }

  /* --- Distribuzione per zona del corpo ----------------------------------- */

  const perZona = new Map();
  for (const s of sessioni) {
    for (const e of store.entriesDi(s)) {
      const ex = data.getExercise(e.exId);
      if (!ex) continue;
      const serie = e.sets.length;
      perZona.set(ex.b, (perZona.get(ex.b) || 0) + serie);
    }
  }
  const zone = [...perZona.entries()].sort((a, b) => b[1] - a[1]);
  const maxZona = zone[0]?.[1] || 1;

  if (zone.length) {
    root.append(
      el('div', { class: 'section' }, [
        el('div', { class: 'section__head' }, [
          el('h2', { text: 'Distribuzione per zona' }),
          el('span', { class: 'faint', text: 'serie svolte' }),
        ]),
        el('div', { class: 'panel' }, [
          el('div', { class: 'bars' }, zone.map(([z, n]) =>
            el('div', { class: 'bars__item' }, [
              el('div', { class: 'bars__top' }, [
                el('b', { text: data.labelBodyPart(z) }),
                el('span', { text: plural(n, 'serie', 'serie') }),
              ]),
              el('div', { class: 'bars__track' }, [
                el('div', { class: 'bars__fill', style: `width:${(n / maxZona) * 100}%` }),
              ]),
            ]),
          )),
        ]),
      ]),
    );
  }

  root.append(creditFooter());
}

/* --- Aggregazione --------------------------------------------------------- */

/** Lunedi' della settimana che contiene `d`. */
function lunedi(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const g = (x.getDay() + 6) % 7;   // 0 = lunedi
  x.setDate(x.getDate() - g);
  return x;
}

function raggruppaPerSettimana(sessioni, quante) {
  const inizioCorrente = lunedi(new Date());
  const bucket = [];
  for (let i = quante - 1; i >= 0; i--) {
    const inizio = new Date(inizioCorrente);
    inizio.setDate(inizio.getDate() - i * 7);
    bucket.push({ inizio, volume: 0, count: 0 });
  }

  for (const s of sessioni) {
    const l = lunedi(new Date(s.endedAt || s.startedAt)).getTime();
    const b = bucket.find((x) => x.inizio.getTime() === l);
    if (!b) continue;
    b.volume += store.sessionVolume(s);
    b.count += 1;
  }
  return bucket;
}

/* --- Grafico -------------------------------------------------------------- */

function graficoBarre(settimane) {
  const W = 320, H = 130, padB = 18;
  const max = Math.max(...settimane.map((s) => s.volume), 1);
  const larghezza = W / settimane.length;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'chart');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label',
    'Volume di allenamento delle ultime ' + settimane.length + ' settimane');

  const ns = 'http://www.w3.org/2000/svg';

  // linea di base
  const base = document.createElementNS(ns, 'line');
  base.setAttribute('x1', 0); base.setAttribute('x2', W);
  base.setAttribute('y1', H - padB); base.setAttribute('y2', H - padB);
  base.setAttribute('class', 'grid-line');
  svg.append(base);

  settimane.forEach((s, i) => {
    const h = s.volume ? Math.max(3, ((H - padB - 6) * s.volume) / max) : 0;
    const x = i * larghezza + larghezza * 0.18;
    const w = larghezza * 0.64;

    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', x);
    rect.setAttribute('y', H - padB - h);
    rect.setAttribute('width', w);
    rect.setAttribute('height', h);
    rect.setAttribute('rx', Math.min(3, w / 2));
    rect.setAttribute('class', s.volume ? 'bar' : 'bar--dim');
    const titolo = document.createElementNS(ns, 'title');
    titolo.textContent =
      `${s.inizio.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}: ` +
      fmtVolume(s.volume);
    rect.append(titolo);
    svg.append(rect);

    // Etichetta ogni due settimane, altrimenti si sovrappongono.
    if (i % 2 === settimane.length % 2) {
      const t = document.createElementNS(ns, 'text');
      t.setAttribute('x', x + w / 2);
      t.setAttribute('y', H - 5);
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('class', 'lbl');
      t.textContent = s.inizio.toLocaleDateString('it-IT', { day: 'numeric', month: 'numeric' });
      svg.append(t);
    }
  });

  return svg;
}

function kpi(valore, unita, etichetta) {
  return el('div', { class: 'kpi' }, [
    el('div', { class: 'kpi__val' }, [valore, unita ? el('small', { text: ' ' + unita }) : null]),
    el('div', { class: 'kpi__lbl', text: etichetta }),
  ]);
}
