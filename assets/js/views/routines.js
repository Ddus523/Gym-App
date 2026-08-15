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
  plural, numField, parseNum, uid,
} from '../ui.js';
import * as modes from '../modes.js';
import * as tec from '../techniques.js';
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
      el('button', { class: 'btn btn--primary btn--sm', 'on:click': nuovaScheda },
        [icon('plus', 16), 'Nuova']),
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

  root.append(el('div', { class: 'list' }, schede.map(rigaScheda)));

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
          text: nEs
            ? `${plural(nEs, 'esercizio', 'esercizi')} · ${plural(serieTotali(scheda), 'serie', 'serie')}`
            : 'Ancora vuota',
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

  const lista = el('div', { class: 'list mt' });

  scheda.blocks.forEach((b, bi) => {
    lista.append(
      tec.aGiri(b.type)
        ? cardGruppo(scheda, b, bi, ridisegna)
        : cardSingolo(scheda, b, bi, ridisegna),
    );
  });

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
    el('div', { class: 'row__thumb' }, [
      el('img', { src: data.thumbUrlFor(item.exId, item.mediaId), alt: '', loading: 'lazy', decoding: 'async' }),
    ]),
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
    el('div', { class: 'gruppo__items' }, b.items.map((item, ii) =>
      el('div', { class: 'row', style: 'cursor:default' }, [
        el('div', { class: 'row__thumb' }, [
          el('img', { src: data.thumbUrlFor(item.exId, item.mediaId), alt: '', loading: 'lazy', decoding: 'async' }),
        ]),
        el('div', { class: 'row__main' }, [
          el('div', { class: 'row__title', text: data.nomeDi(item.exId, item.name) }),
          el('div', { class: 'row__sub', text: descriviVoce(item, b) }),
        ]),
        el('button', {
          class: 'btn btn--ghost btn--sm', 'aria-label': 'Modifica',
          'on:click': () => modificaVoce(scheda, bi, ii, ridisegna),
        }, [icon('edit', 15)]),
      ]),
    )),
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

    const selModo = el('select', { class: 'select' });
    for (const m of Object.values(modes.MODI)) {
      selModo.append(el('option', { value: m.id, text: m.nome }));
    }
    selModo.value = item.mode || modes.MODO_DEFAULT;

    const campoRip = el('label', { class: 'field' }, [el('span', { text: 'Ripetizioni' }), ripetizioni]);
    const campoDur = el('label', { class: 'field' }, [el('span', { text: 'Secondi' }), durata]);
    const campoSerie = el('label', { class: 'field' }, [el('span', { text: 'Serie' }), serie]);
    const campoRec = el('label', { class: 'field' }, [el('span', { text: 'Recupero (s)' }), recupero]);
    const spiegaModo = el('p', { class: 'faint', style: 'margin:-6px 0 14px;font-size:12.5px' });

    // Dentro un gruppo serie e recupero li detta il blocco: mostrarli qui
    // farebbe credere di poterli cambiare per il singolo esercizio.
    campoSerie.hidden = inGruppo;
    campoRec.hidden = inGruppo;

    const aggiornaModo = () => {
      const m = modes.modo(selModo.value);
      campoRip.hidden = !m.campi.includes('reps');
      campoDur.hidden = !m.campi.includes('seconds');
      spiegaModo.textContent = m.descrizione;
    };
    selModo.addEventListener('change', aggiornaModo);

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
            }
            item.reps = ripetizioni.value.trim() || '8-12';
            item.time = Math.max(1, parseNum(durata.value) || 45);
            item.technique = valoriTec;
            store.saveRoutine(scheda);
            close();
            dopo();
          },
        }),
      ]),
    );

    aggiornaModo();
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
