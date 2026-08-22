/* Catalogo esercizi: griglia con ricerca e filtri, piu' la scheda dettaglio. */

import {
  el, icon, toast, modal, promptModal, emptyState, backLink, debounce,
  plural, fmtDateShort, fmtPeso, fmtVolume, uid, confirmModal, aggiungi,
  numField, parseNum,
} from '../ui.js';
import { graficoLinea } from '../chart.js';
import * as modes from '../modes.js';
import * as data from '../data.js';
import * as store from '../store.js';
import { stima1RM, LIMITE_STIMA } from '../progression.js';

const PAGE = 60;   // quante schede aggiungo a ogni scroll

// Lo stato dei filtri sopravvive alla navigazione: se apro un esercizio e
// torno indietro, ritrovo la ricerca come l'avevo lasciata.
// Ogni filtro tiene una LISTA di valori: dentro lo stesso filtro vale OR,
// fra filtri diversi vale AND.
const filtri = { query: '', bodyPart: [], equipment: [], target: [] };

const CAMPI_FILTRO = [
  { chiave: 'bodyPart', campo: 'b', titolo: 'Zona', etichetta: () => data.labelBodyPart },
  { chiave: 'equipment', campo: 'e', titolo: 'Attrezzo', etichetta: () => data.labelEquipment },
  { chiave: 'target', campo: 't', titolo: 'Muscolo', etichetta: () => data.labelTarget },
];
let scrollY = 0;

/* --- Griglia -------------------------------------------------------------- */

export function renderCatalog(root) {
  const head = el('div', { class: 'between page-head' }, [
    el('div', {}, [
      el('h1', { text: 'Esercizi' }),
      el('p', { text: `${data.all().length} esercizi, istruzioni in italiano` }),
    ]),
    el('button', {
      class: 'btn btn--ghost btn--sm',
      'on:click': () => modificaEsercizioCustom(null, (id) => { location.hash = `#/esercizi/${id}`; }),
    }, [icon('plus', 15), 'Crea']),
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

  const selects = el('div', { class: 'filtri-barra' });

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
          text: 'Prova con un altro termine, azzera i filtri, oppure crealo tu.',
          action: el('div', { class: 'cluster', style: 'justify-content:center' }, [
          el('button', {
            class: 'btn btn--primary',
            text: 'Crea questo esercizio',
            'on:click': () => modificaEsercizioCustom(
              { n: filtri.query },
              (id) => { location.hash = `#/esercizi/${id}`; },
            ),
          }),
          el('button', {
            class: 'btn btn--ghost',
            text: 'Azzera filtri',
            'on:click': () => {
              Object.assign(filtri, { query: '', bodyPart: [], equipment: [], target: [] });
              input.value = '';
              applica();
            },
          }),
          ]),
        }),
      );
    }
    disegnaChip();
    disegnaPulsantiFiltro();
  }

  function disegnaChip() {
    active.replaceChildren();
    for (const { chiave, etichetta } of CAMPI_FILTRO) {
      for (const valore of filtri[chiave]) {
        active.append(
          el('button', {
            class: 'chip', 'aria-pressed': 'true', type: 'button',
            'on:click': () => {
              filtri[chiave] = filtri[chiave].filter((v) => v !== valore);
              applica();
            },
          }, [etichetta()(valore), el('span', { class: 'chip__x', text: '×' })]),
        );
      }
    }
    if (active.children.length > 1) {
      active.append(
        el('button', {
          class: 'chip chip--azzera', type: 'button', text: 'Azzera tutto',
          'on:click': () => {
            for (const { chiave } of CAMPI_FILTRO) filtri[chiave] = [];
            applica();
          },
        }),
      );
    }
  }

  function disegnaPulsantiFiltro() {
    selects.replaceChildren();
    for (const def of CAMPI_FILTRO) {
      const scelti = filtri[def.chiave];
      selects.append(
        el('button', {
          class: `filtro-btn ${scelti.length ? 'is-attivo' : ''}`,
          type: 'button',
          'on:click': () => apriPannelloFiltro(def, applica),
        }, [
          el('span', { text: def.titolo }),
          scelti.length
            ? el('span', { class: 'filtro-btn__n', text: String(scelti.length) })
            : null,
          icon('chev', 14),
        ]),
      );
    }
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
    el('div', { class: 'card__media' }, [data.miniatura(ex.i, ex.m, data.nome(ex))]),
    el('div', { class: 'card__body' }, [
      el('div', { class: 'card__name', text: data.nome(ex) }),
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

  aggiungi(root,
    el('div', { class: 'detail__media' }, [
      // Gli esercizi creati dall'utente non hanno l'animazione del catalogo.
      data.haMedia(ex)
        ? el('img', {
          src: data.gifUrl(ex),
          alt: `Animazione: ${data.nome(ex)}`,
          width: 180, height: 180,
          decoding: 'async',
        })
        : data.miniatura(ex.i, ex.m, data.nome(ex)),
    ]),
    el('h1', { class: 'detail__title', text: data.nome(ex) }),
    // Il nome originale resta a vista: serve per ritrovare l'esercizio su
    // video e schede in inglese, che sono la maggior parte.
    data.nomeOriginale(ex)
      ? el('p', { class: 'detail__orig', text: data.nomeOriginale(ex) })
      : null,
    el('div', { class: 'taglist' }, [
      el('span', { class: 'tag tag--accent', text: data.labelTarget(ex.t) }),
      el('span', { class: 'tag', text: data.labelBodyPart(ex.b) }),
      el('span', { class: 'tag', text: data.labelEquipment(ex.e) }),
    ]),
    ex.note ? el('p', { class: 'muted', style: 'margin:-6px 0 16px;font-size:14px' }, [ex.note]) : null,
    el('div', { class: 'cluster' }, [
      el('button', {
        class: 'btn btn--primary',
        'on:click': () => aggiungiAScheda(ex),
      }, [icon('plus', 18), 'Aggiungi a una scheda']),
      // Solo i personalizzati si modificano: il catalogo e' in sola lettura.
      ex.custom ? el('button', {
        class: 'btn btn--ghost',
        'on:click': () => modificaEsercizioCustom(ex, () => {
          location.hash = '#/esercizi';
        }),
      }, [icon('edit', 16), 'Modifica']) : null,
      ex.custom ? el('button', {
        class: 'btn btn--danger',
        'on:click': async () => {
          const usi = store.usiDiEsercizio(ex.i);
          const dettaglio = (usi.schede || usi.allenamenti)
            ? `È usato in ${plural(usi.schede, 'scheda', 'schede')} e ${plural(usi.allenamenti, 'allenamento', 'allenamenti')}. Lì resterà il nome, ma non sarà più apribile.`
            : 'Non è usato da nessuna parte.';
          const ok = await confirmModal({
            title: 'Eliminare l\'esercizio?',
            message: dettaglio,
            confirmLabel: 'Elimina', danger: true,
          });
          if (!ok) return;
          store.deleteCustomExercise(ex.i);
          toast('Esercizio eliminato');
          location.hash = '#/esercizi';
        },
      }, [icon('trash', 16), 'Elimina']) : null,
    ]),
  );

  // Il corpo delle istruzioni arriva da details.json, che potrebbe non essere
  // ancora sceso: mostro un segnaposto e lo riempio quando arriva. Gli
  // esercizi personalizzati non ne hanno, quindi si salta tutto.
  const corpo = el('div', { class: 'section' }, [
    el('p', { class: 'faint', text: 'Caricamento istruzioni…' }),
  ]);
  if (!ex.custom) root.append(corpo);

  try {
    if (ex.custom) throw new Error('senza istruzioni');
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
    if (!ex.custom) {
      corpo.replaceChildren(
        el('p', { class: 'faint', text: 'Non è stato possibile caricare le istruzioni.' }),
      );
    }
  }

  root.append(progressiEsercizio(id));

  root.append(creditFooter());
}

/* --- Pannello di un filtro -------------------------------------------------- */

/**
 * Pannello a spunte per un filtro.
 *
 * Le voci mostrano quanti esercizi ci sono TENENDO CONTO degli altri filtri
 * gia' attivi: scegliendo "petto", i numeri accanto agli attrezzi dicono
 * quanti esercizi per il petto ha ciascun attrezzo. E' l'informazione che
 * serve per capire dove vale la pena guardare.
 */
function apriPannelloFiltro(def, dopo) {
  // Copia di lavoro: annullando non deve restare niente.
  const scelti = new Set(filtri[def.chiave]);
  const etichetta = def.etichetta();

  modal((close) => {
    const frag = document.createDocumentFragment();
    const voci = data.facet(def.campo, filtri);

    const lista = el('div', { class: 'spunte' });
    for (const [valore, quanti] of voci) {
      const chk = el('input', { type: 'checkbox', class: 'spunta__input' });
      chk.checked = scelti.has(valore);
      // Un'opzione senza risultati porterebbe a una schermata vuota, e una
      // schermata vuota non e' mai una risposta utile. Resta visibile ma
      // spenta, cosi' si vede che esiste e che qui non ha niente dietro.
      // Se pero' e' gia' selezionata deve restare togliibile, altrimenti si
      // resta incastrati in un filtro che non si puo' piu' rimuovere.
      chk.disabled = quanti === 0 && !chk.checked;
      chk.addEventListener('change', () => {
        if (chk.checked) scelti.add(valore); else scelti.delete(valore);
      });
      lista.append(
        el('label', { class: `spunta ${quanti === 0 ? 'spunta--vuota' : ''}` }, [
          chk,
          el('span', { class: 'spunta__box' }, [icon('check', 14)]),
          el('span', { class: 'spunta__nome', text: etichetta(valore) }),
          el('span', { class: 'spunta__n num', text: String(quanti) }),
        ]),
      );
    }

    frag.append(
      el('h2', { class: 'modal__title', text: def.titolo }),
      el('p', { class: 'modal__sub', text: 'Puoi sceglierne più di uno.' }),
      lista,
      el('div', { class: 'modal__actions' }, [
        el('button', {
          class: 'btn btn--ghost', text: 'Azzera',
          'on:click': () => {
            filtri[def.chiave] = [];
            close();
            dopo();
          },
        }),
        el('button', {
          class: 'btn btn--primary', text: 'Applica',
          'on:click': () => {
            filtri[def.chiave] = [...scelti];
            close();
            dopo();
          },
        }),
      ]),
    );
    return frag;
  });
}

/* --- Esercizi personalizzati ------------------------------------------------ */

/**
 * Finestra per creare o modificare un esercizio non presente in archivio.
 *
 * Zona, attrezzo e muscolo non sono decorazioni: alimentano i filtri e la
 * distribuzione per zona nelle statistiche. Senza, l'esercizio sarebbe
 * invisibile in mezzo mondo dell'app.
 */
export function modificaEsercizioCustom(esistente, dopo) {
  const tax = data.taxonomy();

  modal((close) => {
    const nome = el('input', {
      class: 'input', type: 'text', value: esistente?.n || '',
      placeholder: 'es. Pressa orizzontale Technogym',
    });

    const menu = (voci, valore) => {
      const sel = el('select', { class: 'select' });
      for (const [k, testo] of Object.entries(voci)) {
        sel.append(el('option', { value: k, text: testo }));
      }
      sel.value = valore;
      return sel;
    };

    const zona = menu(tax.bodyPart, esistente?.b || 'chest');
    const attrezzo = menu(tax.equipment, esistente?.e || 'leverage machine');
    const muscolo = menu(tax.target, esistente?.t || 'pectorals');
    const note = el('textarea', {
      class: 'textarea', rows: '2',
      placeholder: 'Note: numero della macchina, regolazioni del sedile…',
    });
    note.value = esistente?.note || '';

    const salva = el('button', { class: 'btn btn--primary', text: 'Salva' });
    salva.addEventListener('click', () => {
      const n = nome.value.trim();
      if (!n) { nome.focus(); toast('Serve un nome', 'err'); return; }
      const id = store.saveCustomExercise({
        i: esistente?.i, n, b: zona.value, e: attrezzo.value,
        t: muscolo.value, note: note.value,
      });
      close();
      toast(esistente ? 'Esercizio aggiornato' : 'Esercizio creato', 'ok');
      dopo?.(id);
    });

    const frag = document.createDocumentFragment();
    frag.append(
      el('h2', { class: 'modal__title', text: esistente ? 'Modifica esercizio' : 'Nuovo esercizio' }),
      el('p', { class: 'modal__sub' }, [
        'Per quello che non c\'è in archivio. Comparirà nel catalogo insieme agli altri, ',
        'e finirà nei backup.',
      ]),
      el('label', { class: 'field' }, [el('span', { text: 'Nome' }), nome]),
      el('div', { class: 'filters' }, [
        el('label', { class: 'field' }, [el('span', { text: 'Zona del corpo' }), zona]),
        el('label', { class: 'field' }, [el('span', { text: 'Attrezzo' }), attrezzo]),
      ]),
      el('label', { class: 'field' }, [el('span', { text: 'Muscolo principale' }), muscolo]),
      el('label', { class: 'field' }, [el('span', { text: 'Note (facoltative)' }), note]),
      el('div', { class: 'modal__actions' }, [
        el('button', { class: 'btn btn--ghost', text: 'Annulla', 'on:click': close }),
        salva,
      ]),
    );
    return frag;
  });
}

/* --- Progressi personali su un esercizio ---------------------------------- */

/**
 * Grafico del carico nel tempo piu' record e storico.
 *
 * Il grafico segue la *serie migliore* di ogni allenamento, non il volume:
 * il volume cresce anche solo facendo piu' serie, mentre la domanda vera
 * ("sto alzando di piu'?") la risponde il carico.
 */
function progressiEsercizio(id) {
  const storico = store.exerciseHistory(id);
  if (!storico.length) return document.createDocumentFragment();

  const rec = store.exerciseRecords(id);
  const sezione = el('div', { class: 'section' });

  sezione.append(
    el('div', { class: 'section__head' }, [
      el('h2', { text: 'I tuoi progressi' }),
      el('span', { class: 'faint', text: plural(storico.length, 'allenamento', 'allenamenti') }),
    ]),
  );

  if (rec.migliorSerie) {
    const kpis = el('div', { class: 'kpis', style: 'margin-bottom:14px' }, [
      el('div', { class: 'kpi' }, [
        el('div', { class: 'kpi__val', text: modes.descriviSerie(rec.migliorSerie, rec.mode, fmtPeso) }),
        el('div', { class: 'kpi__lbl', text: 'Serie migliore' }),
      ]),
    ]);
    // Il massimale stimato ha senso solo dove si solleva un carico per
    // ripetizioni: su un plank sarebbe un numero inventato.
    if (rec.miglior1RM) {
      kpis.append(
        el('div', { class: 'kpi' }, [
          el('div', { class: 'kpi__val' }, [
            fmtPeso(rec.miglior1RM.valore),
            el('small', { text: ' kg' }),
          ]),
          el('div', { class: 'kpi__lbl', text: 'Massimale stimato' }),
        ]),
      );
    }
    sezione.append(kpis);
  }

  // Cosa tracciare dipende da come si misura l'esercizio: i chili per la
  // sala pesi, i secondi per un'isometria, le ripetizioni per il corpo libero.
  const grandezza = {
    reps: { chiave: 'reps', titolo: 'Ripetizioni della serie migliore' },
    time: { chiave: 'seconds', titolo: 'Tenuta piu\u2019 lunga' },
    time_weight: { chiave: 'seconds', titolo: 'Tenuta piu\u2019 lunga' },
  }[rec.mode] || { chiave: 'weight', titolo: 'Carico della serie migliore' };

  // Il grafico ha senso da due punti in su: con uno solo non c'e' andamento.
  const punti = storico
    .filter((s) => s.best && Number(s.best[grandezza.chiave]) > 0)
    .slice()
    .reverse();

  if (punti.length >= 2) {
    sezione.append(
      el('div', { class: 'panel', style: 'margin-bottom:14px' }, [
        el('p', { class: 'eyebrow', style: 'margin:0 0 10px', text: grandezza.titolo }),
        graficoLinea(
          punti.map((s) => ({
            x: new Date(s.date),
            y: Number(s.best[grandezza.chiave]),
            etichetta: `${fmtDateShort(s.date)}: ${modes.descriviSerie(s.best, s.mode, fmtPeso)}`,
          })),
          { unita: '' },
        ),
      ]),
    );
  }

  if (rec.mode === 'weight_reps') sezione.append(bloccoMassimale(storico, rec));

  sezione.append(
    el('div', { class: 'list' }, storico.slice(0, 8).map((s) =>
      el('a', { class: 'row', href: `#/diario/${s.sessionId}` }, [
        el('div', { class: 'row__main' }, [
          el('div', { class: 'row__title', text: fmtDateShort(s.date) }),
          el('div', {
            class: 'row__sub',
            text: s.sets.map((x) => `${fmtPeso(x.weight)}×${x.reps}`).join('  ·  '),
          }),
        ]),
        el('div', { class: 'row__side faint num',
          text: s.volume > 0 ? fmtVolume(s.volume) : (s.seconds > 0 ? `${s.seconds}s` : ''),
        }),
      ]),
    )),
  );

  return sezione;
}

/* --- Massimale stimato ----------------------------------------------------- */

/**
 * La curva del massimale stimato, e un calcolatore per una serie che non hai
 * ancora fatto.
 *
 * Il carico grezzo dice una cosa sola; il massimale stimato ne dice un'altra,
 * perche' tiene conto anche delle ripetizioni: 100x3 e 90x8 pesano diverso
 * sul bilanciere ma quasi uguale sulla forza. Per questo c'e' scritto anche
 * DA QUALE SERIE viene la stima migliore — senza, e' un numero che cade dal
 * cielo.
 */
function bloccoMassimale(storico, rec) {
  const punti = [];
  for (const s of storico) {
    let migliore = null;
    for (const x of s.sets || []) {
      const stima = stima1RM(x.weight, x.reps);
      if (stima !== null && (!migliore || stima > migliore.stima)) {
        migliore = { stima, weight: Number(x.weight), reps: Number(x.reps) };
      }
    }
    if (migliore) punti.push({ ...migliore, date: s.date });
  }
  punti.reverse();

  const best = rec.miglior1RM;
  const box = el('div', { class: 'panel', style: 'margin-bottom:14px' }, [
    el('p', { class: 'eyebrow', style: 'margin:0 0 10px', text: 'Massimale stimato' }),
  ]);

  if (punti.length >= 2) {
    box.append(graficoLinea(
      punti.map((p) => ({
        x: new Date(p.date),
        y: Math.round(p.stima * 10) / 10,
        etichetta: `${fmtDateShort(p.date)}: ${fmtPeso(p.stima)} kg (da ${fmtPeso(p.weight)}×${p.reps})`,
      })),
      { unita: '' },
    ));
  }

  if (best) {
    box.append(el('p', { class: 'muted', style: 'margin:8px 0 0;font-size:14px' }, [
      el('b', { text: `${fmtPeso(best.valore)} kg` }),
      ` — dalla serie da ${fmtPeso(best.weight)} kg × ${best.reps} del ${fmtDateShort(best.date)}.`,
    ]));
  }

  box.append(
    el('p', { class: 'faint', style: 'margin:8px 0 0;font-size:12.5px' }, [
      `È una stima, non una misura: la formula regge fino a ${LIMITE_STIMA} ripetizioni, oltre le quali smette di dire qualcosa sulla forza massima.`,
    ]),
    calcolatoreMassimale(),
  );
  return box;
}

/** Peso e ripetizioni di una serie che non hai fatto: quanto varrebbe. */
function calcolatoreMassimale() {
  const peso = numField({ value: '', placeholder: 'kg', 'aria-label': 'Peso' });
  const reps = numField({ value: '', placeholder: 'rip.', 'aria-label': 'Ripetizioni' }, { decimali: false });
  const esito = el('p', { class: 'calc__esito', text: '' });

  const calcola = () => {
    const w = parseNum(peso.value);
    const r = parseNum(reps.value);
    if (!w || !r) { esito.textContent = ''; return; }
    const stima = stima1RM(w, r);
    esito.textContent = stima === null
      ? `Oltre ${LIMITE_STIMA} ripetizioni non ha senso stimare un massimale.`
      : `≈ ${fmtPeso(stima)} kg di massimale.`;
    esito.classList.toggle('is-vuoto', stima === null);
  };
  peso.addEventListener('input', calcola);
  reps.addEventListener('input', calcola);

  return el('details', { class: 'calc' }, [
    el('summary', { text: 'Calcola da una serie che non hai fatto' }),
    el('div', { class: 'calc__campi' }, [peso, el('span', { class: 'calc__x', text: '×' }), reps]),
    esito,
  ]);
}

/* --- Aggiunta a una scheda ------------------------------------------------ */

export function aggiungiAScheda(ex) {
  const schede = store.getRoutines();

  modal((close) => {
    const frag = document.createDocumentFragment();
    frag.append(
      el('h2', { class: 'modal__title', text: 'Aggiungi a una scheda' }),
      el('p', { class: 'modal__sub', text: data.nome(ex) }),
    );

    const serie = el('input', { class: 'input', type: 'number', min: '1', max: '20', value: '3', inputmode: 'numeric' });
    const ripetizioni = el('input', { class: 'input', type: 'text', value: '8-12', placeholder: 'es. 8-12' });
    const durata = el('input', { class: 'input', type: 'text', value: '30', inputmode: 'numeric' });
    const recupero = el('input', { class: 'input', type: 'number', min: '0', step: '15', value: String(store.getSettings().restDefault), inputmode: 'numeric' });

    // Preseleziono la modalita' in base all'esercizio: un plank parte in
    // secondi, le trazioni in ripetizioni. Resta comunque modificabile.
    const selettore = el('select', { class: 'select' });
    for (const m of Object.values(modes.MODI)) {
      selettore.append(el('option', { value: m.id, text: m.nome }));
    }
    selettore.value = modes.modoSuggerito(ex);

    const campoRip = el('label', { class: 'field' }, [el('span', { text: 'Ripetizioni' }), ripetizioni]);
    const campoDur = el('label', { class: 'field' }, [el('span', { text: 'Secondi' }), durata]);
    const aggiornaCampi = () => {
      const m = modes.modo(selettore.value);
      campoRip.hidden = !m.campi.includes('reps');
      campoDur.hidden = !m.campi.includes('seconds');
    };
    selettore.addEventListener('change', aggiornaCampi);

    frag.append(
      el('label', { class: 'field' }, [el('span', { text: 'Come si misura' }), selettore]),
      el('div', { class: 'filters' }, [
        el('label', { class: 'field' }, [el('span', { text: 'Serie' }), serie]),
        campoRip,
        campoDur,
        el('label', { class: 'field' }, [el('span', { text: 'Recupero (s)' }), recupero]),
      ]),
    );
    aggiornaCampi();

    const voce = () => ({
      exId: ex.i,
      name: data.nome(ex),
      mediaId: ex.m,
      mode: selettore.value,
      technique: null,
      // Un rematore a un braccio si conta per lato: lo sa il catalogo, non
      // c'e' bisogno di chiederlo.
      perLato: data.eUnilaterale(ex),
      sets: Math.max(1, Number(serie.value) || 3),
      reps: ripetizioni.value.trim() || '8-12',
      time: Math.max(1, Number(durata.value) || 30),
      rest: Math.max(0, Number(recupero.value) || 0),
    });

    // Ogni esercizio entra come blocco a se': si unisce in superserie o
    // circuito dopo, dall'editor della scheda.
    const nuovoBlocco = () => {
      const item = voce();
      return {
        id: uid(), type: 'single', rounds: 3, restInside: 0,
        restAfter: item.rest, items: [item],
      };
    };

    frag.append(el('p', { class: 'eyebrow', text: 'Scegli la scheda', style: 'margin:18px 0 8px' }));

    const lista = el('div', { class: 'list' });
    for (const r of schede) {
      lista.append(
        el('button', { class: 'row', type: 'button', 'on:click': () => {
          r.blocks = r.blocks || [];
          r.blocks.push(nuovoBlocco());
          store.saveRoutine(r);
          close();
          toast(`Aggiunto a "${r.name}"`, 'ok');
        } }, [
          el('div', { class: 'row__main' }, [
            el('div', { class: 'row__title', text: r.name }),
            el('div', { class: 'row__sub', text: plural(store.itemsDi(r).length, 'esercizio', 'esercizi') }),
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
          const blocco = nuovoBlocco();
          close();
          const nome = await promptModal({
            title: 'Nuova scheda',
            label: 'Nome',
            value: 'Scheda A',
            confirmLabel: 'Crea',
          });
          if (!nome) return;
          const id = store.saveRoutine({ name: nome, blocks: [blocco] });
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
