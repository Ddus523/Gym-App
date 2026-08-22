/*
 * Schede di allenamento.
 *
 * Una scheda e' una sequenza di BLOCCHI. Un blocco contiene uno o piu'
 * esercizi: con uno solo e' un esercizio normale, con piu' di uno diventa
 * una superserie, un triset o un circuito. Ogni esercizio puo' avere in piu'
 * una tecnica di intensita' (drop set, rest-pause, cluster...).
 */

import {
  el, icon, toast, modal, promptModal, confirmModal, emptyState, backLink,
  plural, numField, parseNum, uid, fmtDate, fmtRelativeDay,
} from '../ui.js';
import * as prg from '../progression.js';
import { rendiOrdinabile, maniglia } from '../dnd.js';
import * as modes from '../modes.js';
import * as tec from '../techniques.js';
import * as data from '../data.js';
import * as store from '../store.js';
import { creditFooter, modificaEsercizioCustom } from './catalog.js';

/* --- Elenco --------------------------------------------------------------- */

export function renderRoutines(root) {
  const schede = store.getRoutines();

  root.append(
    el('div', { class: 'between page-head' }, [
      el('div', {}, [
        el('h1', { text: 'Schede' }),
        el('p', { text: 'Gli allenamenti che hai preparato' }),
      ]),
      el('div', { class: 'cluster', style: 'flex-wrap:nowrap;gap:6px' }, [
        el('button', { class: 'btn btn--ghost btn--sm', 'on:click': nuovoGruppo },
          [icon('book', 15), 'Gruppo']),
        el('button', { class: 'btn btn--primary btn--sm', 'on:click': nuovaScheda },
          [icon('plus', 16), 'Nuova']),
      ]),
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

  // Prima i gruppi (i mesocicli), poi le schede sciolte.
  for (const g of store.getGroups()) {
    root.append(cardGruppoSchede(g));
  }

  const sciolte = store.getUngroupedRoutines();
  if (sciolte.length) {
    root.append(
      el('div', { class: 'section' }, [
        store.getGroups().length
          ? el('div', { class: 'section__head' }, [el('h2', { text: 'Senza gruppo' })])
          : null,
        el('div', { class: 'list' }, sciolte.map(rigaScheda)),
      ]),
    );
  }

  // Le schede archiviate restano raggiungibili ma non ingombrano: servono a
  // rileggere un mesociclo passato o a rimetterlo in rotazione.
  const archiviate = store.getArchivedRoutines();
  if (archiviate.length) {
    root.append(
      el('details', { class: 'altro mt' }, [
        el('summary', { text: `Archiviate (${archiviate.length})` }),
        el('div', { class: 'list', style: 'margin-top:12px' }, archiviate.map(rigaScheda)),
      ]),
    );
  }

  root.append(creditFooter());
}

/** "Forza periodo 1 · settimana 3" per le schede che stanno in un gruppo. */
function contestoSettimana(scheda) {
  if (!scheda.groupId) return null;
  const g = store.getGroup(scheda.groupId);
  if (!g) return null;
  const stato = store.statoGruppo(g.id);
  return `${g.name} · settimana ${stato.settimana + 1}${stato.scarico ? ' (scarico)' : ''}`;
}

/* --- Gruppo di schede (mesociclo) ------------------------------------------ */

/**
 * Scheda riassuntiva di un gruppo: a che settimana sei, quale allenamento
 * tocca, e da quanto non fai ciascuno. E' la risposta alla domanda pratica
 * "cosa ho gia' fatto questa settimana e cosa mi manca".
 */
function cardGruppoSchede(g) {
  const stato = store.statoGruppo(g.id);
  const prog = prg.normalizza(g.progression);

  const ridisegnaTutto = () => {
    location.hash = '#/schede';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  };

  const lista = el('div', { class: 'gruppo__items' });
  stato.schede.forEach(({ routine, ultimo }, i) => {
    const tocca = stato.prossima && routine.id === stato.prossima.id;
    lista.append(
      el('div', { class: `row ${tocca ? 'row--prossima' : ''}`, dataset: { id: routine.id } }, [
        maniglia(),
        el('a', { class: 'row__main', href: `#/schede/${routine.id}`, style: 'text-decoration:none' }, [
          el('div', { class: 'row__title', text: routine.name }),
          // Il distintivo sta sulla riga sotto: nel titolo veniva mangiato
          // dai puntini di sospensione insieme al nome.
          el('div', { class: 'row__sub row__sub--badge' }, [
            tocca ? el('span', { class: 'badge-tocca', text: 'tocca a questa' }) : null,
            el('span', { text: ultimo ? `ultima volta ${fmtRelativeDay(ultimo)}` : 'mai svolta' }),
          ]),
        ]),
        // L'ordine qui non e' estetico: guida anche quale allenamento
        // viene proposto come prossimo.
        el('div', { class: 'cluster', style: 'flex-wrap:nowrap;gap:4px' }, [
          el('button', {
            class: 'btn btn--ghost btn--sm', 'aria-label': 'Sposta su',
            disabled: i === 0,
            'on:click': () => { store.spostaInGruppo(g.id, routine.id, -1); ridisegnaTutto(); },
          }, ['↑']),
          el('button', {
            class: 'btn btn--ghost btn--sm', 'aria-label': 'Sposta giù',
            disabled: i === stato.schede.length - 1,
            'on:click': () => { store.spostaInGruppo(g.id, routine.id, 1); ridisegnaTutto(); },
          }, ['↓']),
        ]),
      ]),
    );
  });

  if (!stato.schede.length) {
    lista.append(el('p', { class: 'faint', style: 'padding:4px 6px;font-size:13px' },
      ['Nessuna scheda in questo gruppo. Aprine una e assegnala qui.']));
  } else {
    // Le frecce restano: il trascinamento e' comodo ma non e' l'unico modo,
    // e con le dita imprecise o con la tastiera servono ancora.
    rendiOrdinabile(lista, {
      selettore: '.row',
      onRiordina: (da, a) => { store.riordinaGruppo(g.id, da, a); ridisegnaTutto(); },
    });
  }

  return el('div', { class: `gruppo ${stato.scarico ? 'gruppo--scarico' : ''}` }, [
    el('div', { class: 'gruppo__head' }, [
      el('div', { style: 'min-width:0' }, [
        el('span', { class: 'gruppo__tipo', text: g.name }),
        el('span', {
          class: 'gruppo__meta',
          text: [
            `settimana ${stato.settimana + 1}`,
            stato.scarico ? 'SCARICO' : null,
            prg.descriviProgressione(prog),
          ].filter(Boolean).join(' · '),
        }),
      ]),
      el('button', {
        class: 'btn btn--ghost btn--sm', 'aria-label': 'Impostazioni gruppo',
        'on:click': () => modificaGruppoSchede(g.id),
      }, [icon('cog', 15)]),
    ]),
    lista,
  ]);
}

function rigaScheda(r) {
  const n = store.itemsDi(r).length;
  const gruppi = (r.blocks || []).filter((b) => tec.aGiri(b.type)).length;
  return el('a', { class: `row ${r.archived ? 'row--muted' : ''}`, href: `#/schede/${r.id}` }, [
    el('div', { class: 'row__main' }, [
      el('div', { class: 'row__title', text: r.name }),
      el('div', {
        class: 'row__sub',
        text: n
          ? [
            plural(n, 'esercizio', 'esercizi'),
            plural(serieTotali(r), 'serie', 'serie'),
            gruppi ? plural(gruppi, 'gruppo', 'gruppi') : null,
          ].filter(Boolean).join(' · ')
          : 'Vuota',
      }),
    ]),
    el('div', { class: 'row__chev' }, [icon('chev')]),
  ]);
}

const serieTotali = (r) =>
  (r.blocks || []).reduce((t, b) => t + (
    tec.aGiri(b.type)
      ? (Number(b.rounds) || 0) * b.items.length
      : b.items.reduce((x, i) => x + (Number(i.sets) || 0), 0)
  ), 0);

async function nuovaScheda() {
  const nome = await promptModal({
    title: 'Nuova scheda', label: 'Nome',
    placeholder: 'es. Petto e tricipiti', value: '', confirmLabel: 'Crea',
  });
  if (!nome) return;
  const id = store.saveRoutine({ name: nome, blocks: [] });
  location.hash = `#/schede/${id}`;
}

/* --- Impostazioni di un gruppo --------------------------------------------- */

/** Cursore con etichetta, usato per i tagli dello scarico. */
function cursore({ etichetta, valore, min, max, step = 1, suffisso = '%', aiuto }) {
  const val = el('span', { class: 'slider__val num' });
  const mostra = (v) => {
    val.textContent = Number(v) === 0 ? 'nessun taglio' : `−${v}${suffisso}`;
  };
  const input = el('input', {
    type: 'range', class: 'slider',
    min: String(min), max: String(max), step: String(step),
    value: String(valore), 'aria-label': etichetta,
  });
  mostra(valore);
  input.addEventListener('input', () => mostra(input.value));
  return {
    node: el('div', { class: 'slider-row' }, [
      el('div', { class: 'between' }, [
        el('span', { class: 'slider__lbl', text: etichetta }), val,
      ]),
      input,
      aiuto ? el('p', { class: 'faint', style: 'margin:4px 0 0;font-size:12px' }, [aiuto]) : null,
    ]),
    leggi: () => Number(input.value) || 0,
  };
}

function modificaGruppoSchede(id) {
  const g = store.getGroup(id);
  if (!g) return;
  const p = prg.normalizza(g.progression);

  modal((close) => {
    const nome = el('input', { class: 'input', type: 'text', value: g.name });

    const modello = el('select', { class: 'select' });
    for (const m of Object.values(prg.MODELLI)) {
      modello.append(el('option', { value: m.id, text: m.nome }));
    }
    modello.value = p.model;
    const spiegaModello = el('p', { class: 'faint', style: 'margin:-6px 0 12px;font-size:12.5px' });

    const ogni = numField({ class: 'input', value: String(p.everyWeeks) }, { decimali: false });
    const perc = numField({ class: 'input', value: String(p.percent) });
    const campiPerc = el('div', { class: 'filters' }, [
      el('label', { class: 'field' }, [el('span', { text: 'Ogni quante settimane' }), ogni]),
      el('label', { class: 'field' }, [el('span', { text: 'Aumento %' }), perc]),
    ]);

    const aggiornaModello = () => {
      spiegaModello.textContent = prg.MODELLI[modello.value]?.descrizione || '';
      campiPerc.hidden = modello.value !== 'percent';
    };
    modello.addEventListener('change', aggiornaModello);

    const ogniScarico = numField({ class: 'input', value: String(p.deloadEveryWeeks) }, { decimali: false });
    const tagliVolume = cursore({
      etichetta: 'Taglio delle serie', valore: p.deloadVolumePct, min: 0, max: 80, step: 10,
      aiuto: 'La letteratura indica un taglio del 40-60% del volume tenendo il carico.',
    });
    const tagliCarico = cursore({
      etichetta: 'Taglio del carico', valore: p.deloadLoadPct, min: 0, max: 50, step: 5,
    });

    // Lo scarico automatico non sostituisce quello a calendario: quello
    // pianifica il mesociclo, questo e' il freno d'emergenza sul singolo
    // esercizio, che non aspetta la settimana giusta per intervenire.
    const autoOn = el('input', { type: 'checkbox', class: 'switch__input' });
    autoOn.checked = p.autoDeload !== false;
    const stalloDopo = numField({ class: 'input', value: String(p.stalloDopo) }, { decimali: false });
    const stalloTaglio = numField({ class: 'input', value: String(p.stalloTaglioPct) }, { decimali: false });
    const campiStallo = el('div', { class: 'filters' }, [
      el('label', { class: 'field' }, [
        el('span', { text: 'Dopo quanti allenamenti' }), stalloDopo,
      ]),
      el('label', { class: 'field' }, [
        el('span', { text: 'Quanto scende (%)' }), stalloTaglio,
      ]),
    ]);
    const aggiornaStallo = () => { campiStallo.hidden = !autoOn.checked; };
    autoOn.addEventListener('change', aggiornaStallo);
    aggiornaStallo();

    const frag = document.createDocumentFragment();
    frag.append(
      el('h2', { class: 'modal__title', text: 'Impostazioni del gruppo' }),
      el('label', { class: 'field' }, [el('span', { text: 'Nome' }), nome]),

      el('p', { class: 'eyebrow', style: 'margin:18px 0 8px', text: 'Progressione' }),
      el('label', { class: 'field' }, [modello]),
      spiegaModello,
      campiPerc,

      el('p', { class: 'eyebrow', style: 'margin:18px 0 8px', text: 'Settimana di scarico' }),
      el('label', { class: 'field' }, [
        el('span', { text: 'Ogni quante settimane (0 = mai)' }), ogniScarico,
      ]),
      tagliVolume.node,
      tagliCarico.node,

      el('p', { class: 'eyebrow', style: 'margin:18px 0 8px', text: 'Se ti blocchi' }),
      el('label', { class: 'switch' }, [
        autoOn,
        el('span', { class: 'switch__track' }, [el('span', { class: 'switch__knob' })]),
        el('span', {}, [
          el('b', { text: 'Scarico automatico' }),
          el('small', { class: 'faint', style: 'display:block;font-size:12.5px;margin-top:2px' },
            ['Se manchi l\'obiettivo piu\' volte di fila sullo stesso carico, quel singolo esercizio scende senza aspettare la settimana di scarico. Il conto riparte da solo appena il carico cambia.']),
        ]),
      ]),
      el('div', { style: 'margin-top:10px' }, [campiStallo]),

      el('p', { class: 'faint', style: 'margin:16px 0 0;font-size:12.5px' }, [
        `Il ciclo è partito il ${fmtDate(p.startedAt || g.createdAt)}. `,
        'Sei alla settimana ',
        el('b', { text: String(prg.settimanaCorrente(p) + 1) }),
        '.',
      ]),

      el('div', { class: 'modal__actions' }, [
        el('button', {
          class: 'btn btn--ghost', text: 'Riavvia ciclo',
          'on:click': async () => {
            const ok = await confirmModal({
              title: 'Far ripartire il ciclo?',
              message: 'Le settimane ricominciano da oggi: progressione e scarichi si riazzerano. Gli allenamenti registrati restano.',
              confirmLabel: 'Riavvia',
            });
            if (!ok) return;
            store.riavviaCiclo(id);
            close();
            toast('Ciclo riavviato', 'ok');
            location.hash = '#/schede';
            window.dispatchEvent(new HashChangeEvent('hashchange'));
          },
        }),
        el('button', {
          class: 'btn btn--primary', text: 'Salva',
          'on:click': () => {
            store.saveGroup({
              id,
              name: nome.value.trim() || g.name,
              progression: {
                ...p,
                model: modello.value,
                everyWeeks: Math.max(1, parseNum(ogni.value) || 1),
                percent: Math.max(0, Math.min(10, parseNum(perc.value) || 0)),
                deloadEveryWeeks: Math.max(0, parseNum(ogniScarico.value) || 0),
                deloadVolumePct: tagliVolume.leggi(),
                deloadLoadPct: tagliCarico.leggi(),
                autoDeload: autoOn.checked,
                stalloDopo: Math.max(1, Math.min(10, parseNum(stalloDopo.value) || 2)),
                stalloTaglioPct: Math.max(1, Math.min(50, parseNum(stalloTaglio.value) || 10)),
              },
            });
            close();
            toast('Gruppo aggiornato', 'ok');
            location.hash = '#/schede';
            window.dispatchEvent(new HashChangeEvent('hashchange'));
          },
        }),
      ]),

      el('button', {
        class: 'gruppo__sciogli', type: 'button', style: 'margin-top:14px',
        'on:click': async () => {
          const ok = await confirmModal({
            title: 'Eliminare il gruppo?',
            message: 'Le schede che contiene non vengono cancellate: restano fra quelle senza gruppo.',
            confirmLabel: 'Elimina gruppo', danger: true,
          });
          if (!ok) return;
          store.deleteGroup(id);
          close();
          toast('Gruppo eliminato');
          location.hash = '#/schede';
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        },
      }, ['Elimina il gruppo']),
    );

    aggiornaModello();
    return frag;
  });
}

/** Riquadro nell'editor della scheda per assegnarla a un gruppo. */
function selettoreGruppo(scheda, dopo) {
  const gruppi = store.getGroups();
  if (!gruppi.length) {
    return el('div', { class: 'panel mt' }, [
      el('p', { class: 'faint', style: 'margin:0;font-size:13px' }, [
        'Questa scheda non è in nessun gruppo. I gruppi raccolgono gli ',
        'allenamenti di un periodo e gestiscono progressione e scarichi.',
      ]),
      el('button', {
        class: 'btn btn--sm', style: 'margin-top:10px', 'on:click': nuovoGruppo,
      }, [icon('plus', 15), 'Crea un gruppo']),
    ]);
  }

  const sel = el('select', { class: 'select' });
  sel.append(el('option', { value: '', text: 'Nessun gruppo' }));
  for (const g of gruppi) sel.append(el('option', { value: g.id, text: g.name }));
  sel.value = scheda.groupId || '';
  sel.addEventListener('change', () => {
    store.saveRoutine({ ...scheda, groupId: sel.value || null });
    toast(sel.value ? 'Scheda spostata nel gruppo' : 'Scheda tolta dal gruppo', 'ok');
    dopo();
  });

  return el('div', { class: 'panel mt' }, [
    el('label', { class: 'field', style: 'margin:0' }, [
      el('span', { text: 'Gruppo' }), sel,
    ]),
  ]);
}

export async function nuovoGruppo() {
  const nome = await promptModal({
    title: 'Nuovo gruppo',
    message: 'Un gruppo raccoglie gli allenamenti di un periodo, per esempio «Forza periodo 1».',
    label: 'Nome', placeholder: 'es. Forza periodo 1', confirmLabel: 'Crea',
  });
  if (!nome) return;
  store.saveGroup({ name: nome });
  toast('Gruppo creato', 'ok');
  location.hash = '#/schede';
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/* --- Editor --------------------------------------------------------------- */

export function renderRoutine(root, id) {
  const scheda = store.getRoutine(id);
  if (!scheda) {
    root.append(backLink('#/schede', 'Schede'), emptyState({ title: 'Scheda non trovata' }));
    return;
  }
  scheda.blocks = scheda.blocks || [];

  const ridisegna = () => { root.replaceChildren(); renderRoutine(root, id); };

  root.append(backLink('#/schede', 'Schede'));

  const nEs = store.itemsDi(scheda).length;
  root.append(
    el('div', { class: 'between page-head' }, [
      el('div', { style: 'min-width:0' }, [
        el('h1', { text: scheda.name }),
        el('p', {
          text: [
            // La settimana del ciclo va vista anche da qui: e' il contesto in
            // cui stai per allenarti, non un dettaglio del gruppo.
            contestoSettimana(scheda),
            nEs ? `${plural(nEs, 'esercizio', 'esercizi')} · ${plural(serieTotali(scheda), 'serie', 'serie')}` : 'Ancora vuota',
          ].filter(Boolean).join(' · '),
        }),
      ]),
      el('button', {
        class: 'btn btn--ghost btn--icon', 'aria-label': 'Rinomina scheda',
        'on:click': async () => {
          const nome = await promptModal({ title: 'Rinomina scheda', label: 'Nome', value: scheda.name });
          if (!nome) return;
          store.saveRoutine({ ...scheda, name: nome });
          ridisegna();
        },
      }, [icon('edit', 18)]),
    ]),
  );

  if (nEs) {
    root.append(
      el('button', {
        class: 'btn btn--primary btn--block',
        'on:click': () => avviaDaScheda(scheda),
      }, [icon('play', 18), 'Inizia questo allenamento']),
    );
  }

  root.append(selettoreGruppo(scheda, ridisegna));

  const lista = el('div', { class: 'list mt' });

  scheda.blocks.forEach((b, bi) => {
    const card = tec.aGiri(b.type)
      ? cardGruppo(scheda, b, bi, ridisegna)
      : cardSingolo(scheda, b, bi, ridisegna);
    card.classList.add('dnd-blocco');
    lista.append(card);
  });

  if (scheda.blocks.length > 1) {
    rendiOrdinabile(lista, {
      selettore: '.dnd-blocco',
      onRiordina: (da, a) => { store.riordinaBlocchi(id, da, a); ridisegna(); },
    });
  }

  if (!scheda.blocks.length) {
    lista.append(
      emptyState({
        iconName: 'dumbbell',
        title: 'Scheda vuota',
        text: 'Aggiungi esercizi dal catalogo, poi puoi unirli in superserie o circuiti.',
        action: el('a', { class: 'btn btn--primary', href: '#/esercizi', text: 'Vai al catalogo' }),
      }),
    );
  }

  root.append(lista);

  // Unire esercizi in un gruppo ha senso solo se ce ne sono almeno due
  // sciolti: altrimenti il pulsante prometterebbe qualcosa di impossibile.
  const singoliDisponibili = scheda.blocks.filter((b) => !tec.aGiri(b.type)).length;

  root.append(
    el('div', { class: 'cluster mt' }, [
      el('a', { class: 'btn btn--ghost', href: '#/esercizi' }, [icon('plus', 16), 'Aggiungi esercizi']),
      el('button', {
        class: 'btn btn--ghost',
        'on:click': () => modificaEsercizioCustom(null, (exId) => {
          // Appena creato lo metto subito nella scheda: e' il motivo per cui
          // lo si crea da qui invece che dal catalogo.
          const ex = data.getExercise(exId);
          scheda.blocks.push({
            id: uid(), type: 'single', rounds: 3, restInside: 0, restAfter: 90,
            items: [{
              exId, name: data.nome(ex), mediaId: null,
              mode: modes.modoSuggerito(ex), technique: null, progression: null,
              perLato: data.eUnilaterale(ex),
              sets: 3, reps: '8-12', time: 45, rest: 90,
            }],
          });
          store.saveRoutine(scheda);
          toast('Esercizio creato e aggiunto', 'ok');
          ridisegna();
        }),
      }, [icon('edit', 16), 'Crea esercizio']),
      singoliDisponibili >= 2
        ? el('button', {
          class: 'btn btn--ghost',
          'on:click': () => creaGruppo(scheda, ridisegna),
        }, [icon('link', 16), 'Unisci in gruppo'])
        : null,
      el('button', {
        class: 'btn btn--ghost',
        'on:click': async () => {
          const nome = await promptModal({
            title: 'Duplica scheda',
            message: 'Utile per ripartire dal mesociclo precedente e ritoccarlo.',
            label: 'Nome della copia', value: `${scheda.name} — v2`, confirmLabel: 'Duplica',
          });
          if (!nome) return;
          const nuovo = store.duplicateRoutine(id, nome);
          toast('Scheda duplicata', 'ok');
          location.hash = `#/schede/${nuovo}`;
        },
      }, [icon('copy', 16), 'Duplica']),
      el('button', {
        class: 'btn btn--ghost',
        'on:click': () => {
          store.setArchived(id, !scheda.archived);
          toast(scheda.archived ? 'Scheda ripristinata' : 'Scheda archiviata', 'ok');
          location.hash = '#/schede';
        },
      }, [icon(scheda.archived ? 'up' : 'archive', 16), scheda.archived ? 'Ripristina' : 'Archivia']),
      el('button', {
        class: 'btn btn--danger',
        'on:click': async () => {
          const ok = await confirmModal({
            title: 'Eliminare la scheda?',
            message: `"${scheda.name}" verrà rimossa. Gli allenamenti già registrati nel diario restano.`,
            confirmLabel: 'Elimina', danger: true,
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

/* --- Schede dei blocchi ---------------------------------------------------- */

function cardSingolo(scheda, b, bi, ridisegna) {
  const item = b.items[0];
  return el('div', { class: 'row', style: 'cursor:default' }, [
    maniglia(),
    el('div', { class: 'row__thumb' }, [data.miniatura(item.exId, item.mediaId, item.name)]),
    el('div', { class: 'row__main' }, [
      el('div', { class: 'row__title', text: item.name }),
      el('div', { class: 'row__sub', text: descriviVoce(item) }),
    ]),
    controlliBlocco(scheda, bi, ridisegna, () => modificaVoce(scheda, bi, 0, ridisegna)),
  ]);
}

function cardGruppo(scheda, b, bi, ridisegna) {
  const def = tec.blocco(b.type);
  return el('div', { class: 'gruppo' }, [
    el('div', { class: 'gruppo__head' }, [
      el('div', {}, [
        el('span', { class: 'gruppo__tipo', text: def.nome }),
        el('span', { class: 'gruppo__meta', text: `${b.rounds} giri · recupero ${b.restAfter}s` }),
      ]),
      el('div', { class: 'cluster', style: 'flex-wrap:nowrap;gap:4px' }, [
        el('button', {
          class: 'btn btn--ghost btn--sm', 'aria-label': 'Impostazioni gruppo',
          'on:click': () => modificaGruppo(scheda, bi, ridisegna),
        }, [icon('cog', 15)]),
        ...frecce(scheda, bi, ridisegna),
      ]),
    ]),
    // L'ordine dentro un gruppo decide la sequenza di esecuzione a ogni
    // giro, quindi anche qui si trascina.
    (() => {
      const dentro = el('div', { class: 'gruppo__items' }, b.items.map((item, ii) =>
        el('div', { class: 'row', style: 'cursor:default' }, [
          maniglia(),
          el('div', { class: 'row__thumb' }, [data.miniatura(item.exId, item.mediaId, item.name)]),
          el('div', { class: 'row__main' }, [
            el('div', { class: 'row__title', text: data.nomeDi(item.exId, item.name) }),
            el('div', { class: 'row__sub', text: descriviVoce(item, b) }),
          ]),
          el('button', {
            class: 'btn btn--ghost btn--sm', 'aria-label': 'Modifica',
            'on:click': () => modificaVoce(scheda, bi, ii, ridisegna),
          }, [icon('edit', 15)]),
        ]),
      ));
      if (b.items.length > 1) {
        rendiOrdinabile(dentro, {
          selettore: '.row',
          onRiordina: (da, a) => {
            store.riordinaDentroBlocco(scheda.id, bi, da, a);
            ridisegna();
          },
        });
      }
      return dentro;
    })(),
    el('button', {
      class: 'gruppo__sciogli', type: 'button',
      'on:click': () => {
        // Sciogliere rimette ogni esercizio per conto suo, dove stava.
        const singoli = b.items.map((item) => ({
          id: uid(), type: 'single', rounds: 3, restInside: 0,
          restAfter: item.rest ?? 90, items: [item],
        }));
        scheda.blocks.splice(bi, 1, ...singoli);
        store.saveRoutine(scheda);
        toast('Gruppo sciolto');
        ridisegna();
      },
    }, ['Sciogli il gruppo']),
  ]);
}

function frecce(scheda, bi, ridisegna) {
  return [
    el('button', {
      class: 'btn btn--ghost btn--sm', 'aria-label': 'Sposta su', disabled: bi === 0,
      'on:click': () => { spostaBlocco(scheda, bi, -1); ridisegna(); },
    }, ['↑']),
    el('button', {
      class: 'btn btn--ghost btn--sm', 'aria-label': 'Sposta giù',
      disabled: bi === scheda.blocks.length - 1,
      'on:click': () => { spostaBlocco(scheda, bi, 1); ridisegna(); },
    }, ['↓']),
  ];
}

function controlliBlocco(scheda, bi, ridisegna, onModifica) {
  return el('div', { class: 'cluster', style: 'flex-wrap:nowrap;gap:4px' }, [
    ...frecce(scheda, bi, ridisegna),
    el('button', {
      class: 'btn btn--ghost btn--sm', 'aria-label': 'Modifica', 'on:click': onModifica,
    }, [icon('edit', 15)]),
  ]);
}

function spostaBlocco(scheda, i, delta) {
  const j = i + delta;
  if (j < 0 || j >= scheda.blocks.length) return;
  [scheda.blocks[i], scheda.blocks[j]] = [scheda.blocks[j], scheda.blocks[i]];
  store.saveRoutine(scheda);
}

/** Riga di riepilogo di una voce, adattata a modalita' e tecnica. */
function descriviVoce(item, blocco = null) {
  const m = modes.modo(item.mode);
  const obiettivo = m.campi.includes('seconds') ? `${item.time ?? 45}s` : item.reps;
  const parti = [
    blocco ? obiettivo : `${item.sets} × ${obiettivo}`,
    !blocco && item.rest ? `recupero ${item.rest}s` : null,
    m.id === modes.MODO_DEFAULT ? null : m.breve,
    item.technique ? tec.descriviTecnica(item.technique) : null,
  ];
  return parti.filter(Boolean).join(' · ');
}

/* --- Creazione di un gruppo ------------------------------------------------ */

function creaGruppo(scheda, dopo) {
  const candidati = scheda.blocks
    .map((b, i) => ({ b, i }))
    .filter(({ b }) => !tec.aGiri(b.type));

  modal((close) => {
    const scelti = new Set();
    const frag = document.createDocumentFragment();

    const tipo = el('select', { class: 'select' });
    for (const t of Object.values(tec.BLOCCHI)) {
      if (t.id === 'single') continue;
      tipo.append(el('option', { value: t.id, text: t.nome }));
    }
    tipo.value = 'superset';

    const giri = numField({ class: 'input', value: '3' }, { decimali: false });
    const recInterno = numField({ class: 'input', value: '0' }, { decimali: false });
    const recDopo = numField({ class: 'input', value: '120' }, { decimali: false });

    const spiega = el('p', { class: 'faint', style: 'margin:-6px 0 14px;font-size:12.5px' });
    const avviso = el('p', { class: 'faint', style: 'margin:10px 0 0;font-size:12.5px' });

    const conferma = el('button', { class: 'btn btn--primary', text: 'Crea gruppo', disabled: true });

    const aggiorna = () => {
      const def = tec.blocco(tipo.value);
      spiega.textContent = def.descrizione;
      const n = scelti.size;
      const ok = n >= def.min && n <= def.max;
      conferma.disabled = !ok;
      avviso.textContent = ok
        ? ''
        : `${def.nome} richiede da ${def.min} a ${def.max} esercizi: ne hai scelti ${n}.`;
    };
    tipo.addEventListener('change', aggiorna);

    const lista = el('div', { class: 'list', style: 'max-height:40vh;overflow-y:auto' });
    for (const { b, i } of candidati) {
      const item = b.items[0];
      const chk = el('input', { type: 'checkbox', class: 'switch__input' });
      chk.addEventListener('change', () => {
        if (chk.checked) scelti.add(i); else scelti.delete(i);
        aggiorna();
      });
      lista.append(
        el('label', { class: 'row', style: 'cursor:pointer' }, [
          chk,
          el('span', { class: 'switch__track', style: 'flex:0 0 auto' },
            [el('span', { class: 'switch__knob' })]),
          el('div', { class: 'row__main' }, [
            el('div', { class: 'row__title', text: data.nomeDi(item.exId, item.name) }),
            el('div', { class: 'row__sub', text: descriviVoce(item) }),
          ]),
        ]),
      );
    }

    frag.append(
      el('h2', { class: 'modal__title', text: 'Unisci in un gruppo' }),
      el('p', { class: 'modal__sub', text: 'Gli esercizi scelti si eseguiranno di fila, giro dopo giro.' }),
      el('label', { class: 'field' }, [el('span', { text: 'Tipo' }), tipo]),
      spiega,
      el('div', { class: 'filters' }, [
        el('label', { class: 'field' }, [el('span', { text: 'Giri' }), giri]),
        el('label', { class: 'field' }, [el('span', { text: 'Pausa tra esercizi (s)' }), recInterno]),
        el('label', { class: 'field' }, [el('span', { text: 'Recupero fine giro (s)' }), recDopo]),
      ]),
      el('p', { class: 'eyebrow', style: 'margin:10px 0 8px', text: 'Quali esercizi' }),
      lista,
      avviso,
      el('div', { class: 'modal__actions' }, [
        el('button', { class: 'btn btn--ghost', text: 'Annulla', 'on:click': close }),
        conferma,
      ]),
    );

    conferma.addEventListener('click', () => {
      const indici = [...scelti].sort((a, b2) => a - b2);
      const items = indici.map((i) => scheda.blocks[i].items[0]);
      const nuovo = {
        id: uid(),
        type: tipo.value,
        rounds: Math.max(1, parseNum(giri.value) || 3),
        restInside: Math.max(0, parseNum(recInterno.value) || 0),
        restAfter: Math.max(0, parseNum(recDopo.value) || 120),
        items,
      };
      // Il gruppo prende il posto del primo esercizio scelto, gli altri
      // spariscono dalla loro posizione: cosi' l'ordine resta prevedibile.
      for (let k = indici.length - 1; k >= 1; k--) scheda.blocks.splice(indici[k], 1);
      scheda.blocks.splice(indici[0], 1, nuovo);
      store.saveRoutine(scheda);
      close();
      toast('Gruppo creato', 'ok');
      dopo();
    });

    aggiorna();
    return frag;
  });
}

function modificaGruppo(scheda, bi, dopo) {
  const b = scheda.blocks[bi];
  modal((close) => {
    const tipo = el('select', { class: 'select' });
    for (const t of Object.values(tec.BLOCCHI)) {
      if (t.id === 'single') continue;
      tipo.append(el('option', { value: t.id, text: t.nome }));
    }
    tipo.value = b.type;

    const giri = numField({ class: 'input', value: String(b.rounds) }, { decimali: false });
    const recInterno = numField({ class: 'input', value: String(b.restInside) }, { decimali: false });
    const recDopo = numField({ class: 'input', value: String(b.restAfter) }, { decimali: false });

    const frag = document.createDocumentFragment();
    frag.append(
      el('h2', { class: 'modal__title', text: 'Impostazioni del gruppo' }),
      el('p', { class: 'modal__sub', text: b.items.map((i) => i.name).join(' + ') }),
      el('label', { class: 'field' }, [el('span', { text: 'Tipo' }), tipo]),
      el('div', { class: 'filters' }, [
        el('label', { class: 'field' }, [el('span', { text: 'Giri' }), giri]),
        el('label', { class: 'field' }, [el('span', { text: 'Pausa tra esercizi (s)' }), recInterno]),
        el('label', { class: 'field' }, [el('span', { text: 'Recupero fine giro (s)' }), recDopo]),
      ]),
      el('div', { class: 'modal__actions' }, [
        el('button', { class: 'btn btn--ghost', text: 'Annulla', 'on:click': close }),
        el('button', {
          class: 'btn btn--primary', text: 'Salva',
          'on:click': () => {
            b.type = tipo.value;
            b.rounds = Math.max(1, parseNum(giri.value) || 3);
            b.restInside = Math.max(0, parseNum(recInterno.value) || 0);
            b.restAfter = Math.max(0, parseNum(recDopo.value) || 120);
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

/* --- Modifica di un esercizio ---------------------------------------------- */

function modificaVoce(scheda, bi, ii, dopo) {
  const b = scheda.blocks[bi];
  const item = b.items[ii];
  const inGruppo = tec.aGiri(b.type);

  modal((close) => {
    const serie = numField({ class: 'input', value: String(item.sets ?? 3) }, { decimali: false });
    const ripetizioni = el('input', { class: 'input', type: 'text', value: item.reps });
    const durata = numField({ class: 'input', value: String(item.time ?? 45) }, { decimali: false });
    const recupero = numField({ class: 'input', value: String(item.rest ?? 90) }, { decimali: false });
    const recuperoDopo = numField({ class: 'input', value: String(item.restNext ?? item.rest ?? 90) }, { decimali: false });

    const selModo = el('select', { class: 'select' });
    for (const m of Object.values(modes.MODI)) {
      selModo.append(el('option', { value: m.id, text: m.nome }));
    }
    selModo.value = item.mode || modes.MODO_DEFAULT;

    const campoRip = el('label', { class: 'field' }, [el('span', { text: 'Ripetizioni' }), ripetizioni]);
    const campoDur = el('label', { class: 'field' }, [el('span', { text: 'Secondi' }), durata]);
    const campoSerie = el('label', { class: 'field' }, [el('span', { text: 'Serie' }), serie]);
    const campoRec = el('label', { class: 'field' }, [el('span', { text: 'Recupero tra le serie (s)' }), recupero]);
    const campoRecDopo = el('label', { class: 'field' }, [el('span', { text: 'Recupero prima del prossimo esercizio (s)' }), recuperoDopo]);
    const spiegaModo = el('p', { class: 'faint', style: 'margin:-6px 0 14px;font-size:12.5px' });

    // Dentro un gruppo serie e recupero li detta il blocco: mostrarli qui
    // farebbe credere di poterli cambiare per il singolo esercizio.
    campoSerie.hidden = inGruppo;
    campoRec.hidden = inGruppo;
    campoRecDopo.hidden = inGruppo;

    const aggiornaModo = () => {
      const m = modes.modo(selModo.value);
      campoRip.hidden = !m.campi.includes('reps');
      campoDur.hidden = !m.campi.includes('seconds');
      spiegaModo.textContent = m.descrizione;
    };
    selModo.addEventListener('change', aggiornaModo);

    /* --- Progressione, eventualmente diversa da quella del gruppo --- */

    const gruppoScheda = scheda.groupId ? store.getGroup(scheda.groupId) : null;
    const progGruppo = prg.normalizza(gruppoScheda?.progression);

    const selProg = el('select', { class: 'select' });
    selProg.append(el('option', {
      value: '',
      text: gruppoScheda
        ? `Come il gruppo (${prg.MODELLI[progGruppo.model]?.nome || '—'})`
        : 'Nessuna',
    }));
    for (const m of Object.values(prg.MODELLI)) {
      selProg.append(el('option', { value: m.id, text: m.nome }));
    }
    selProg.value = item.progression?.model || '';

    const progOgni = numField({ class: 'input', value: String(item.progression?.everyWeeks ?? progGruppo.everyWeeks) }, { decimali: false });
    const progPerc = numField({ class: 'input', value: String(item.progression?.percent ?? progGruppo.percent) });
    const campiProg = el('div', { class: 'filters' }, [
      el('label', { class: 'field' }, [el('span', { text: 'Ogni quante settimane' }), progOgni]),
      el('label', { class: 'field' }, [el('span', { text: 'Aumento %' }), progPerc]),
    ]);
    const spiegaProg = el('p', { class: 'faint', style: 'margin:-6px 0 12px;font-size:12.5px' });

    const aggiornaProg = () => {
      const scelto = selProg.value;
      campiProg.hidden = scelto !== 'percent';
      const ex = data.getExercise(item.exId);
      const passo = prg.incrementoPer(ex?.e);
      spiegaProg.textContent = scelto
        ? `${prg.MODELLI[scelto]?.descrizione || ''} Incremento minimo per questo attrezzo: ${passo} kg.`
        : 'Segue le impostazioni del gruppo.';
    };
    selProg.addEventListener('change', aggiornaProg);

    /* --- Tecnica di intensita' --- */

    const selTec = el('select', { class: 'select' });
    selTec.append(el('option', { value: '', text: 'Nessuna' }));
    for (const t of Object.values(tec.TECNICHE)) {
      selTec.append(el('option', { value: t.id, text: t.nome }));
    }
    selTec.value = item.technique?.kind || '';

    const spiegaTec = el('p', { class: 'faint', style: 'margin:-6px 0 12px;font-size:12.5px' });
    const paramBox = el('div', { class: 'filters' });
    let valoriTec = item.technique ? { ...item.technique } : null;

    const disegnaParametri = () => {
      paramBox.replaceChildren();
      const def = tec.tecnica(selTec.value);
      spiegaTec.textContent = def ? def.descrizione : '';
      if (!def) { valoriTec = null; return; }
      if (!valoriTec || valoriTec.kind !== def.id) valoriTec = tec.parametriDefault(def.id);

      for (const p of def.parametri) {
        let campo;
        if (p.tipo === 'scelta') {
          campo = el('select', { class: 'select' });
          for (const [v, testo] of p.opzioni) campo.append(el('option', { value: v, text: testo }));
          campo.value = valoriTec[p.chiave];
          campo.addEventListener('change', () => { valoriTec[p.chiave] = campo.value; });
        } else if (p.tipo === 'testo') {
          campo = el('input', { class: 'input', type: 'text', value: valoriTec[p.chiave] });
          campo.addEventListener('input', () => { valoriTec[p.chiave] = campo.value; });
        } else {
          campo = numField({ class: 'input', value: String(valoriTec[p.chiave]) }, { decimali: false });
          campo.addEventListener('input', () => {
            valoriTec[p.chiave] = Math.min(p.max, Math.max(p.min, parseNum(campo.value) || p.def));
          });
        }
        paramBox.append(el('label', { class: 'field' }, [el('span', { text: p.etichetta }), campo]));
      }
    };
    selTec.addEventListener('change', disegnaParametri);

    const frag = document.createDocumentFragment();
    frag.append(
      el('h2', { class: 'modal__title', text: 'Modifica esercizio' }),
      el('p', { class: 'modal__sub', text: data.nomeDi(item.exId, item.name) }),

      el('label', { class: 'field' }, [el('span', { text: 'Come si misura' }), selModo]),
      spiegaModo,
      el('div', { class: 'filters' }, [campoSerie, campoRip, campoDur, campoRec]),
      campoRecDopo,

      el('p', { class: 'eyebrow', style: 'margin:18px 0 8px', text: 'Progressione' }),
      el('label', { class: 'field' }, [selProg]),
      spiegaProg,
      campiProg,

      el('p', { class: 'eyebrow', style: 'margin:18px 0 8px', text: 'Tecnica di intensità' }),
      el('label', { class: 'field' }, [selTec]),
      spiegaTec,
      paramBox,

      el('div', { class: 'modal__actions' }, [
        el('button', {
          class: 'btn btn--danger', text: 'Rimuovi',
          'on:click': () => {
            b.items.splice(ii, 1);
            // Un gruppo senza abbastanza esercizi non e' piu' un gruppo.
            if (b.items.length === 0) scheda.blocks.splice(bi, 1);
            else if (inGruppo && b.items.length < tec.blocco(b.type).min) {
              b.type = tec.tipoPerQuantita(b.items.length);
            }
            store.saveRoutine(scheda);
            close();
            dopo();
          },
        }),
        el('button', {
          class: 'btn btn--primary', text: 'Salva',
          'on:click': () => {
            item.mode = selModo.value;
            if (!inGruppo) {
              item.sets = Math.max(1, parseNum(serie.value) || 1);
              item.rest = Math.max(0, parseNum(recupero.value) || 0);
              item.restNext = Math.max(0, parseNum(recuperoDopo.value) || 0);
            }
            item.reps = ripetizioni.value.trim() || '8-12';
            item.time = Math.max(1, parseNum(durata.value) || 45);
            item.technique = valoriTec;
            item.progression = selProg.value
              ? {
                model: selProg.value,
                everyWeeks: Math.max(1, parseNum(progOgni.value) || 1),
                percent: Math.max(0, Math.min(10, parseNum(progPerc.value) || 0)),
              }
              : null;
            store.saveRoutine(scheda);
            close();
            dopo();
          },
        }),
      ]),
    );

    aggiornaModo();
    aggiornaProg();
    disegnaParametri();
    return frag;
  });
}

/** Avvia una sessione, avvisando se ce n'e' gia' una aperta. */
export async function avviaDaScheda(scheda) {
  if (store.getActive()) {
    const ok = await confirmModal({
      title: 'Allenamento già in corso',
      message: 'Iniziandone uno nuovo perderai quello non salvato. Vuoi continuare?',
      confirmLabel: 'Inizia comunque', danger: true,
    });
    if (!ok) return;
  }
  store.startSession(scheda);
  location.hash = '#/allena';
}
