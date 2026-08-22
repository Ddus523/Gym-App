/*
 * La sezione del corpo: peso, pliche, circonferenze, stime.
 *
 * Una scelta editoriale attraversa tutta questa vista: la TENDENZA sta in
 * primo piano, il valore assoluto in secondo. Non e' timidezza. Le equazioni
 * antropometriche sono regressioni su popolazioni, e su un singolo individuo
 * l'errore puo' arrivare a qualche punto percentuale; ma quell'errore e'
 * sistematico, quindi si semplifica quasi del tutto quando si confrontano due
 * misurazioni fatte con lo stesso metodo. Detto altrimenti: "sei al 14,3%" e'
 * un numero fragile, "sei sceso di 1,2 punti in otto settimane" e' un numero
 * solido. L'interfaccia deve dire la verita' su quale dei due e' quale.
 */

import {
  el, icon, toast, modal, confirmModal, emptyState, numField, parseNum,
  fmtDateShort, fmtNum, debounce,
} from '../ui.js';
import * as store from '../store.js';
import * as corpo from '../corpo.js';
import { graficoLinea } from '../chart.js';

const oggiISO = () => new Date().toISOString().slice(0, 10);

/**
 * L'avvertenza su come va letto un numero.
 *
 * Sempre attaccata al dato, mai relegata a un piede di pagina: un'avvertenza
 * che sta lontano dal numero che qualifica non la legge nessuno.
 */
const nota = (testo, classe = '') =>
  el('p', { class: `nota-dato ${classe}` }, [testo]);

/** Etichetta breve accanto a un valore stimato, per distinguerlo da una misura. */
const bollinoStima = (titolo) => el('span', {
  class: 'bollino-stima', title: titolo, text: 'stima',
});

/** Il profilo serve alle equazioni: senza, si registra ma non si stima. */
const profilo = () => {
  const p = store.getSettings().profilo || {};
  return { ...p, eta: corpo.eta(p.dataNascita) };
};

const puoStimare = () => {
  const p = profilo();
  return !!(p.eta && p.altezza);
};

/* --- Vista ----------------------------------------------------------------- */

export function renderCorpo(root) {
  const misure = store.getMisure();

  root.append(
    el('div', { class: 'between page-head' }, [
      el('div', { style: 'min-width:0' }, [
        el('h1', { text: 'Corpo' }),
        el('p', { text: 'Peso, pliche e circonferenze nel tempo' }),
      ]),
      el('button', {
        class: 'btn btn--primary btn--sm',
        'on:click': () => apriMisurazione(null, () => ridisegna(root)),
      }, [icon('plus', 16), 'Misura']),
    ]),
  );

  if (!puoStimare()) root.append(avvisoProfilo());

  if (!misure.length) {
    root.append(emptyState({
      iconName: 'chart',
      title: 'Nessuna misurazione',
      text: 'Registra peso, pliche e circonferenze: da due misurazioni in poi qui compare come ti stai muovendo nel tempo.',
      action: el('button', {
        class: 'btn btn--primary', text: 'Prima misurazione',
        'on:click': () => apriMisurazione(null, () => ridisegna(root)),
      }),
    }));
    return;
  }

  root.append(riquadroTendenze(), grafici(), elenco(root));
}

function ridisegna(root) {
  root.replaceChildren();
  renderCorpo(root);
}

/* --- Il profilo mancante --------------------------------------------------- */

function avvisoProfilo() {
  return el('div', { class: 'panel avviso' }, [
    el('b', { text: 'Manca il profilo' }),
    el('p', { class: 'faint', style: 'margin:6px 0 10px;font-size:13.5px' }, [
      'Le formule per grasso, massa magra e fabbisogno hanno bisogno di ',
      el('b', { text: 'sesso, data di nascita e altezza' }),
      '. Senza, puoi registrare tutto lo stesso ma non compare nessuna stima.',
    ]),
    el('a', { class: 'btn btn--sm', href: '#/impostazioni', text: 'Compila il profilo' }),
  ]);
}

/* --- Tendenze: il pezzo forte della schermata ------------------------------ */

function serie(chiave) {
  const p = profilo();
  return store.getMisureCronologiche().map((m) => {
    if (chiave === 'peso') return { data: m.data, valore: Number(m.peso) || null };
    if (chiave === 'grasso') {
      return {
        data: m.data,
        valore: corpo.grassoPercentuale({
          pliche: m.pliche,
          protocollo: store.getSettings().protocolloPliche || corpo.PROTOCOLLO_DEFAULT,
          eta: p.eta, sesso: p.sesso,
        }),
      };
    }
    return { data: m.data, valore: Number(m.circonferenze?.[chiave]) || null };
  });
}

function riquadroTendenze() {
  const box = el('div', { class: 'tendenze' });

  const carta = (titolo, chiave, unita, avvertenza, decimali = 1) => {
    const punti = serie(chiave);
    const t = corpo.tendenza(punti);
    const ultimo = [...punti].reverse().find((x) => Number.isFinite(x.valore));
    if (!ultimo) return null;

    const fmt = (v) => v.toFixed(decimali).replace('.', ',');
    const segno = t && t.delta > 0 ? '+' : (t && t.delta < 0 ? '−' : '');
    const verso = t ? (t.delta < 0 ? 'giu' : (t.delta > 0 ? 'su' : '')) : '';

    return el('div', { class: 'tendenza' }, [
      el('p', { class: 'tendenza__t', text: titolo }),
      // Grande la variazione, piccolo il valore assoluto: e' il contrario di
      // come si fa di solito, ed e' voluto.
      t
        ? el('p', { class: `tendenza__d is-${verso}` },
          [`${segno}${fmt(Math.abs(t.delta))}${unita}`])
        : el('p', { class: 'tendenza__d is-poco', text: '—' }),
      el('p', { class: 'tendenza__sub' }, [
        t
          ? `in ${t.settimane} settiman${t.settimane === 1 ? 'a' : 'e'} · adesso ${fmt(ultimo.valore)}${unita}`
          : `${fmt(ultimo.valore)}${unita} · serve una seconda misurazione`,
      ]),
      nota(avvertenza),
    ]);
  };

  const carte = [
    carta('Peso', 'peso', ' kg', corpo.NOTE.peso),
    puoStimare() ? carta('Massa grassa', 'grasso', '%', corpo.NOTE.grasso) : null,
    carta('Vita', 'vita', ' cm', corpo.NOTE.circonferenza),
  ].filter(Boolean);

  box.append(...carte);
  if (!carte.length) return el('div');

  const stime = riquadroStime();
  return el('div', {}, [box, stime].filter(Boolean));
}

/**
 * Il dettaglio delle stime sull'ultima misurazione.
 *
 * Sta sotto le tendenze e non sopra, e dice a chiare lettere che sono stime.
 */
function riquadroStime() {
  if (!puoStimare()) return null;
  const ultima = store.getMisure()[0];
  if (!ultima) return null;

  const p = profilo();
  const protocollo = store.getSettings().protocolloPliche || corpo.PROTOCOLLO_DEFAULT;
  const bf = corpo.grassoPercentuale({ pliche: ultima.pliche, protocollo, eta: p.eta, sesso: p.sesso });
  const masse = corpo.masseDa(ultima.peso, bf);
  const tdee = corpo.fabbisogno({
    peso: ultima.peso, altezza: p.altezza, eta: p.eta, sesso: p.sesso, attivita: p.attivita,
  });
  const bmr = corpo.metabolismoBasale({ peso: ultima.peso, altezza: p.altezza, eta: p.eta, sesso: p.sesso });

  if (bf === null && tdee === null) return null;

  const righe = [];
  if (bf !== null) {
    const classe = corpo.classifica(bf, p.eta, p.sesso);
    righe.push(['Massa grassa', `${bf.toFixed(1).replace('.', ',')}%${classe ? ` · ${classe}` : ''}`, corpo.NOTE.grasso]);
    if (masse) {
      // Due righe non possono chiamarsi entrambe "massa grassa": una e' la
      // percentuale, l'altra i chili che ne derivano.
      righe.push(['Di cui grasso', `${masse.grassa.toFixed(1).replace('.', ',')} kg`, corpo.NOTE.grasso]);
      righe.push(['Massa magra', `${masse.magra.toFixed(1).replace('.', ',')} kg`, corpo.NOTE.magra]);
    }
  }
  if (bmr !== null) righe.push(['Metabolismo basale', `${fmtNum(bmr)} kcal`, corpo.NOTE.metabolismo]);
  if (tdee !== null) righe.push(['Fabbisogno giornaliero', `${fmtNum(tdee)} kcal`, corpo.NOTE.metabolismo]);

  const confronto = corpo.confrontoProtocolli({ pliche: ultima.pliche, eta: p.eta, sesso: p.sesso });

  return el('details', { class: 'stime' }, [
    el('summary', { text: `Le stime del ${fmtDateShort(ultima.data)}` }),
    // La stessa avvertenza ripetuta su righe consecutive diventa rumore che
    // si impara a saltare: si scrive una volta sola per gruppo di righe che
    // la condividono, e le altre restano marcate dal bollino.
    el('div', { class: 'stime__elenco' },
      righe.map(([k, v, avvertenza], i) => el('div', { class: 'stime__riga' }, [
        el('div', { class: 'stime__testa' }, [
          el('span', { class: 'stime__k' }, [k, bollinoStima(avvertenza)]),
          el('span', { class: 'stime__v num', text: v }),
        ]),
        avvertenza !== righe[i - 1]?.[2] ? nota(avvertenza) : null,
      ]))),

    confronto.length > 1
      ? el('div', { class: 'stime__protocolli' }, [
        el('p', { class: 'eyebrow', style: 'margin:14px 0 6px', text: 'Se usassi un altro metodo' }),
        ...confronto.map((c) => el('div', { class: 'stime__prot' }, [
          el('span', { class: c.id === protocollo ? 'is-scelto' : '', text: c.nome }),
          el('span', { class: 'num', text: `${c.valore.toFixed(1).replace('.', ',')}%` }),
        ])),
        el('p', { class: 'faint', style: 'margin:8px 0 0;font-size:12px' }, [
          'Sono metodi diversi, non uno giusto e gli altri sbagliati. Durnin-Womersley è tarato sulla popolazione generale e su chi si allena tende a dare qualche punto in più.',
        ]),
      ])
      : null,

    el('p', { class: 'faint stime__avviso' }, [
      el('b', { text: 'Perché in cima trovi la variazione e non il valore. ' }),
      corpo.NOTE.tendenza,
      ' Vale però a una condizione: usare sempre lo stesso metodo e gli stessi punti di rilevazione.',
    ]),
  ]);
}

/* --- Grafici --------------------------------------------------------------- */

function grafici() {
  const box = el('div', {});
  const disegna = (titolo, chiave, unita) => {
    const punti = serie(chiave).filter((x) => Number.isFinite(x.valore));
    if (punti.length < 2) return;
    box.append(el('div', { class: 'panel', style: 'margin-bottom:14px' }, [
      el('p', { class: 'eyebrow', style: 'margin:0 0 10px', text: titolo }),
      graficoLinea(punti.map((x) => ({
        x: new Date(x.data),
        y: Math.round(x.valore * 10) / 10,
        etichetta: `${fmtDateShort(x.data)}: ${x.valore.toFixed(1).replace('.', ',')}${unita}`,
      })), { unita: '' }),
    ]));
  };

  disegna('Peso', 'peso', ' kg');
  if (puoStimare()) disegna('Massa grassa stimata', 'grasso', '%');
  disegna('Vita', 'vita', ' cm');
  return box;
}

/* --- Elenco ---------------------------------------------------------------- */

let mostraTutte = false;

function elenco(root) {
  const p = profilo();
  const protocollo = store.getSettings().protocolloPliche || corpo.PROTOCOLLO_DEFAULT;

  // Con la pesata quotidiana l'elenco diventa lunghissimo in fretta: se ne
  // mostrano le ultime, il resto sta dietro un tocco.
  const tutte = store.getMisure();
  const QUANTE = 12;
  const visibili = mostraTutte ? tutte : tutte.slice(0, QUANTE);

  return el('div', { class: 'section' }, [
    el('div', { class: 'between section__head' }, [
      el('h2', { text: 'Misurazioni' }),
      el('span', { class: 'faint', style: 'font-size:12.5px', text: `${tutte.length} in tutto` }),
    ]),
    el('div', { class: 'list' }, visibili.map((m) => {
      const bf = corpo.grassoPercentuale({ pliche: m.pliche, protocollo, eta: p.eta, sesso: p.sesso });
      const quante = Object.keys(m.pliche || {}).length;
      return el('button', {
        class: 'row row--btn', type: 'button',
        'on:click': () => apriMisurazione(m.id, () => ridisegna(root)),
      }, [
        el('div', { class: 'row__main' }, [
          el('div', { class: 'row__title', text: fmtDateShort(m.data) }),
          el('div', {
            class: 'row__sub',
            text: [
              m.peso ? `${String(m.peso).replace('.', ',')} kg` : null,
              quante ? `${quante} pliche` : null,
              Object.keys(m.circonferenze || {}).length ? 'circonferenze' : null,
            ].filter(Boolean).join(' · ') || 'vuota',
          }),
        ]),
        el('div', {
          class: 'row__side num faint',
          text: bf !== null ? `${bf.toFixed(1).replace('.', ',')}%` : '',
        }),
      ]);
    })),
    tutte.length > QUANTE && !mostraTutte
      ? el('button', {
        class: 'btn btn--ghost btn--block', style: 'margin-top:10px',
        text: `Mostra tutte (${tutte.length})`,
        'on:click': () => { mostraTutte = true; ridisegna(root); },
      })
      : null,
  ]);
}

/* --- Inserimento ----------------------------------------------------------- */

function apriMisurazione(id, dopo) {
  const esistente = id ? store.getMisura(id) : null;
  const p = profilo();

  modal((close) => {
    const frag = document.createDocumentFragment();

    const dataCampo = el('input', {
      class: 'input', type: 'date', value: esistente?.data || oggiISO(),
    });
    const pesoCampo = numField({
      class: 'input', value: esistente?.peso != null ? String(esistente.peso) : '',
      placeholder: 'kg',
    });

    const campiPliche = {};
    const campiCirc = {};
    const avvisi = el('div', { class: 'sospetti' });

    const raccogli = () => ({
      data: dataCampo.value,
      peso: parseNum(pesoCampo.value),
      pliche: Object.fromEntries(Object.entries(campiPliche)
        .map(([k, i]) => [k, parseNum(i.value)]).filter(([, v]) => v > 0)),
      circonferenze: Object.fromEntries(Object.entries(campiCirc)
        .map(([k, i]) => [k, parseNum(i.value)]).filter(([, v]) => v > 0)),
    });

    // Il controllo dei valori sospetti gira mentre scrivi, non al salvataggio:
    // una plica battuta male va vista subito, con il plicometro ancora in mano.
    const controlla = debounce(() => {
      const prec = store.misuraPrecedenteA(dataCampo.value, id);
      const fuori = corpo.valoriSospetti(raccogli(), prec);
      avvisi.replaceChildren();
      if (!fuori.length) return;
      avvisi.append(
        el('p', { class: 'sospetti__t' }, [icon('alert', 14), 'Valori molto diversi dalla volta scorsa']),
        ...fuori.map((f) => el('p', { class: 'sospetti__r' }, [
          `${f.etichetta}: da ${String(f.prima).replace('.', ',')} a ${String(f.adesso).replace('.', ',')}`,
        ])),
        el('p', { class: 'sospetti__n' }, [
          'Può essere giusto, ma di solito è una misura presa male o un numero battuto storto. Ricontrolla prima di salvare.',
        ]),
      );
    }, 400);

    const campo = (def, dove) => {
      const inp = numField({ class: 'input', value: '', placeholder: def.unita });
      const iniziale = esistente?.[dove]?.[def.id];
      if (iniziale != null) inp.value = String(iniziale).replace('.', ',');
      inp.addEventListener('input', controlla);
      (dove === 'pliche' ? campiPliche : campiCirc)[def.id] = inp;
      return el('label', { class: 'misura-campo' }, [
        el('span', { class: 'misura-campo__n', text: def.nome }),
        inp,
        el('span', { class: 'misura-campo__d', text: def.dove }),
      ]);
    };

    pesoCampo.addEventListener('input', controlla);

    frag.append(
      el('h2', { class: 'modal__title', text: esistente ? 'Modifica misurazione' : 'Nuova misurazione' }),

      el('div', { class: 'filters' }, [
        el('label', { class: 'field' }, [el('span', { text: 'Data' }), dataCampo]),
        el('label', { class: 'field' }, [el('span', { text: 'Peso (kg)' }), pesoCampo]),
      ]),
      el('p', { class: 'faint', style: 'margin:-6px 0 6px;font-size:12.5px' }, [
        'Il peso più confrontabile si prende ',
        el('b', { text: 'la mattina, dopo la prima minzione' }),
        ', a digiuno e senza vestiti.',
      ]),
      nota(corpo.NOTE.peso, 'nota-dato--blocco'),

      avvisi,

      el('p', { class: 'eyebrow', style: 'margin:18px 0 8px', text: 'Pliche (mm)' }),
      el('p', { class: 'faint', style: 'margin:-4px 0 6px;font-size:12.5px' }, [
        'Pinza sempre sul lato destro, con il muscolo rilassato, e leggi dopo due secondi. Compila tutti i siti del metodo che usi.',
      ]),
      nota(corpo.NOTE.plica, 'nota-dato--blocco'),
      el('div', { class: 'misura-griglia' }, corpo.PLICHE.map((d) => campo(d, 'pliche'))),

      el('p', { class: 'eyebrow', style: 'margin:22px 0 8px', text: 'Circonferenze (cm)' }),
      nota(corpo.NOTE.circonferenza, 'nota-dato--blocco'),
      el('div', { class: 'misura-griglia' }, corpo.CIRCONFERENZE.map((d) => campo(d, 'circonferenze'))),

      el('div', { class: 'modal__actions' }, [
        esistente
          ? el('button', {
            class: 'btn btn--danger', text: 'Elimina',
            'on:click': async () => {
              const ok = await confirmModal({
                title: 'Eliminare la misurazione?',
                message: `Quella del ${fmtDateShort(esistente.data)}. Non si può annullare.`,
                confirmLabel: 'Elimina', danger: true,
              });
              if (!ok) return;
              store.deleteMisura(esistente.id);
              close();
              toast('Misurazione eliminata');
              dopo();
            },
          })
          : null,
        el('button', {
          class: 'btn btn--primary', text: 'Salva',
          'on:click': () => {
            const m = raccogli();
            if (!m.data) { toast('Serve una data', 'err'); return; }
            if (!m.peso && !Object.keys(m.pliche).length && !Object.keys(m.circonferenze).length) {
              toast('Non c’è niente da salvare', 'err');
              return;
            }
            store.saveMisura({ ...m, id: esistente?.id, note: esistente?.note || '' });
            close();
            toast('Misurazione salvata', 'ok');
            dopo();
          },
        }),
      ]),

      p.eta
        ? null
        : el('p', { class: 'faint', style: 'margin:14px 0 0;font-size:12.5px' }, [
          'Senza data di nascita e altezza nel profilo, i numeri vengono salvati ma non viene stimato niente.',
        ]),
    );
    return frag;
  });
}

/* --- Promemoria della pesata ----------------------------------------------- */

/**
 * Ricorda di pesarsi, se e' passato abbastanza tempo dall'ultima volta.
 *
 * Il conto parte dall'ultima PESATA, non dall'ultimo avviso: se ti sei pesato
 * ieri di tua iniziativa, ricordartelo domani sarebbe insensato.
 *
 * Il momento della pesata non e' un dettaglio da manuale: il peso oscilla di
 * un chilo o due nell'arco della giornata per acqua e contenuto intestinale,
 * quindi due misure prese a ore diverse non sono confrontabili e la curva
 * diventa rumore. Per questo l'avviso dice anche QUANDO pesarsi.
 */
export function promemoriaPeso() {
  if (!store.vaRicordatoIlPeso()) return;
  store.segnaPromemoriaPeso();

  const ultimo = store.ultimoPeso();
  modal((close) => {
    const frag = document.createDocumentFragment();
    frag.append(
      el('h2', { class: 'modal__title', text: 'Ti sei pesato di recente?' }),
      el('p', { class: 'muted' }, [
        ultimo
          ? `L’ultima pesata risulta del ${fmtDateShort(ultimo.data)}. Una misura ogni tanto basta a vedere una tendenza.`
          : 'Non risulta nessuna pesata. Il peso da solo, senza pliche, è già sufficiente a vedere come ti stai muovendo.',
      ]),
      el('div', { class: 'panel', style: 'margin:14px 0' }, [
        el('b', { text: 'Quando pesarsi' }),
        el('p', { class: 'faint', style: 'margin:6px 0 0;font-size:13px;line-height:1.55' }, [
          'La mattina, ',
          el('b', { text: 'dopo la prima minzione' }),
          ', a digiuno e senza vestiti. Nell’arco della giornata il peso oscilla di un chilo o due per acqua e digestione: ',
          'misure prese a ore diverse non sono confrontabili fra loro.',
        ]),
      ]),
      el('div', { class: 'modal__actions' }, [
        el('button', {
          class: 'btn btn--ghost', text: 'Più tardi', 'on:click': close,
        }),
        el('button', {
          class: 'btn btn--primary', text: 'Registra adesso',
          'on:click': () => { close(); apriMisurazione(null, () => {}); },
        }),
      ]),
      el('p', { class: 'faint', style: 'margin:14px 0 0;font-size:12px' }, [
        'Ogni quanto chiedertelo si decide nelle impostazioni, e si può spegnere del tutto.',
      ]),
    );
    return frag;
  });
}

/** Usata dal promemoria: apre direttamente la registrazione del peso. */
export const apriNuovaMisurazione = (dopo = () => {}) => apriMisurazione(null, dopo);
