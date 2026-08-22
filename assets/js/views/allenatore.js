/*
 * L'elenco degli atleti.
 *
 * Ordinato per BISOGNO e non per nome: con venti clienti un elenco
 * alfabetico dice chi sono, questo dice cosa fare oggi. In cima chi non ti
 * ha ancora mandato niente, poi chi non si allena da troppo, poi chi sta
 * finendo il blocco e va riprogrammato.
 *
 * Pensato per schermo largo — chi programma lo fa al computer — ma deve
 * reggere sul telefono, perche' il telefono ce l'hai sempre dietro.
 */

import {
  el, icon, toast, modal, confirmModal, emptyState, plural,
  fmtRelativeDay, fmtDate, numField, parseNum,
} from '../ui.js';
import * as store from '../store.js';
import * as atleti from '../atleti.js';
import * as corpo from '../corpo.js';
import * as scambio from '../scambio.js';

export async function renderAllenatore(root) {
  root.append(el('div', { class: 'between page-head' }, [
    el('div', { style: 'min-width:0' }, [
      el('h1', { text: 'I miei atleti' }),
      el('p', { text: 'In cima chi ha più bisogno di te' }),
    ]),
    el('button', {
      class: 'btn btn--primary btn--sm',
      'on:click': () => nuovoAtleta(() => ridisegna(root)),
    }, [icon('plus', 16), 'Nuovo atleta']),
  ]));

  if (!atleti.disponibile()) {
    root.append(el('div', { class: 'panel avviso' }, [
      el('b', { text: 'Archivio non disponibile' }),
      el('p', { class: 'faint', style: 'margin:6px 0 0;font-size:13px' }, [
        'Questo browser non permette di archiviare gli atleti. Succede con la navigazione privata di alcuni browser: riprova in una finestra normale.',
      ]),
    ]));
    return;
  }

  let lista;
  try {
    lista = await atleti.tutti();
  } catch (err) {
    root.append(el('div', { class: 'panel avviso' }, [
      el('b', { text: 'Archivio non leggibile' }),
      el('p', { class: 'faint', style: 'margin:6px 0 0;font-size:13px', text: err.message }),
    ]));
    return;
  }

  if (!lista.length) {
    root.append(emptyState({
      iconName: 'body',
      title: 'Nessun atleta',
      text: 'Aggiungi chi segui: puoi importare il file che ti ha mandato, oppure crearlo da zero e preparargli il primo mesociclo.',
      action: el('button', {
        class: 'btn btn--primary', text: 'Nuovo atleta',
        'on:click': () => nuovoAtleta(() => ridisegna(root)),
      }),
    }));
    return;
  }

  const ordinati = atleti.ordinaPerBisogno(lista);
  root.append(
    el('div', { class: 'atleti' }, ordinati.map((a) => riga(a, root))),
    piePagina(lista.length),
  );
}

function ridisegna(root) {
  root.replaceChildren();
  renderAllenatore(root);
}

/* --- Una riga dell'elenco --------------------------------------------------- */

function riga(a, root) {
  const r = atleti.riepilogo(a);
  const eta = corpo.eta(a.profilo?.dataNascita);

  // Lo stato e' la ragione per cui questa riga sta dove sta: senza, l'ordine
  // sembrerebbe arbitrario.
  let stato = { classe: 'ok', testo: '' };
  if (r.mancante) {
    stato = { classe: 'attesa', testo: 'Non ti ha ancora mandato i dati' };
  } else if (r.giorniFermo === null) {
    stato = { classe: 'attesa', testo: 'Nessun allenamento registrato' };
  } else if (r.giorniFermo >= 14) {
    stato = { classe: 'fermo', testo: `Fermo da ${r.giorniFermo} giorni` };
  } else if (r.aFineBlocco) {
    stato = { classe: 'blocco', testo: 'Fine blocco: da riprogrammare' };
  } else if (r.giorniFermo >= 7) {
    stato = { classe: 'blocco', testo: `Ultimo allenamento ${r.giorniFermo} giorni fa` };
  } else {
    stato = { classe: 'ok', testo: `In pari · ${fmtRelativeDay(r.ultimaSessione)}` };
  }

  return el('button', {
    class: `atleta is-${stato.classe}`, type: 'button',
    'on:click': () => toast('La pagina dell’atleta arriva col prossimo pezzo'),
  }, [
    el('div', { class: 'atleta__testa' }, [
      el('span', { class: 'atleta__nome', text: a.nome || 'Senza nome' }),
      a.alias ? el('span', { class: 'atleta__alias', text: a.alias }) : null,
    ]),
    el('p', { class: 'atleta__stato', text: stato.testo }),
    el('div', { class: 'atleta__dati' }, [
      r.gruppo
        ? el('span', {}, [r.gruppo, r.settimana !== null ? ` · sett. ${r.settimana + 1}` : ''])
        : el('span', { class: 'faint', text: 'nessun mesociclo' }),
      el('span', { class: 'num' }, [plural(r.allenamenti, 'allenamento', 'allenamenti')]),
      r.ultimoPeso
        ? el('span', { class: 'num', text: `${String(r.ultimoPeso.peso).replace('.', ',')} kg` })
        : null,
      eta ? el('span', { class: 'faint', text: `${eta} anni` }) : null,
    ]),
  ]);
}

function piePagina(quanti) {
  return el('p', { class: 'faint', style: 'margin:18px 0 0;font-size:12.5px' }, [
    `${plural(quanti, 'atleta seguito', 'atleti seguiti')}. `,
    'I loro dati stanno in un archivio separato dal tuo, su questo dispositivo: ',
    el('b', { text: 'non vengono spediti da nessuna parte' }),
    '. Hanno un backup a parte, nelle impostazioni.',
  ]);
}

/* --- Nuovo atleta ----------------------------------------------------------- */

/**
 * Due strade dallo stesso pulsante: chi usa gia' l'app manda un file, chi
 * comincia adesso va creato a mano. Sono i due casi reali, e obbligare tutti
 * al primo renderebbe goffo il giro iniziale con un cliente nuovo.
 */
function nuovoAtleta(dopo) {
  modal((close) => {
    const frag = document.createDocumentFragment();
    frag.append(
      el('h2', { class: 'modal__title', text: 'Nuovo atleta' }),
      el('p', { class: 'modal__sub', text: 'Come lo aggiungiamo?' }),
      el('div', { class: 'scelte' }, [
        el('button', {
          class: 'scelta', type: 'button',
          'on:click': () => { close(); daFile(dopo); },
        }, [
          el('b', { text: 'Importa il suo file' }),
          el('span', { text: 'Usa già Palestra e ti ha mandato il backup. Arrivano schede, allenamenti e misure.' }),
        ]),
        el('button', {
          class: 'scelta', type: 'button',
          'on:click': () => { close(); daZero(dopo); },
        }, [
          el('b', { text: 'Crealo da zero' }),
          el('span', { text: 'Cliente nuovo: metti nome e dati, poi gli prepari il primo mesociclo da mandargli.' }),
        ]),
      ]),
    );
    return frag;
  });
}

function daFile(dopo) {
  const input = el('input', {
    type: 'file', accept: 'application/json,.json', style: 'display:none',
  });
  document.body.append(input);

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;

    let contenuto;
    try {
      contenuto = JSON.parse(await file.text());
    } catch {
      toast('Il file non è un JSON valido', 'err');
      return;
    }
    if (scambio.riconosci(contenuto) !== 'backup') {
      toast('Non sembra il backup di un atleta', 'err');
      return;
    }

    const d = contenuto.data || contenuto;
    // Il nome non c'e' nel backup: l'app non lo chiede a nessuno. Lo mette
    // l'allenatore, ed e' anche l'occasione per l'alias.
    datiAnagrafici({
      titolo: 'Chi è?',
      profilo: d.settings?.profilo || {},
      anteprima: scambio.descriviContenuto(d),
    }, async (campi) => {
      try {
        const base = atleti.nuovo({ ...campi, profilo: d.settings?.profilo || {} });
        await atleti.salva(atleti.conDatiRicevuti(base, contenuto));
        toast('Atleta aggiunto', 'ok');
        dopo();
      } catch (err) {
        toast(err.message || 'Non riesco a salvare', 'err');
      }
    });
  });

  input.click();
}

function daZero(dopo) {
  datiAnagrafici({ titolo: 'Nuovo atleta', profilo: {}, chiediProfilo: true }, async (campi) => {
    try {
      await atleti.salva(atleti.nuovo(campi));
      toast('Atleta creato', 'ok');
      dopo();
    } catch (err) {
      toast(err.message || 'Non riesco a salvare', 'err');
    }
  });
}

/** Nome, alias e — quando serve — i dati che servono alle stime del corpo. */
function datiAnagrafici({ titolo, profilo = {}, chiediProfilo = false, anteprima = null }, salva) {
  modal((close) => {
    const frag = document.createDocumentFragment();

    const nome = el('input', { class: 'input', type: 'text', placeholder: 'Nome e cognome' });
    const alias = el('input', { class: 'input', type: 'text', placeholder: 'come lo chiami tu' });
    const note = el('textarea', { class: 'input', rows: '2', placeholder: 'Note tue su questo atleta' });

    const sesso = el('select', { class: 'select' });
    sesso.append(el('option', { value: 'M', text: 'Uomo' }), el('option', { value: 'F', text: 'Donna' }));
    sesso.value = profilo.sesso === 'F' ? 'F' : 'M';
    const nascita = el('input', { class: 'input', type: 'date', value: profilo.dataNascita || '' });
    const altezza = numField({ class: 'input', value: profilo.altezza ? String(profilo.altezza) : '', placeholder: 'cm' }, { decimali: false });

    frag.append(
      el('h2', { class: 'modal__title', text: titolo }),

      anteprima
        ? el('div', { class: 'ricevi-blocco', style: 'margin-bottom:16px' }, [
          el('p', { class: 'ricevi-nota', text: 'Il file contiene:' }),
          el('ul', { class: 'ricevi-elenco' }, anteprima.voci.map((v) => el('li', { text: v }))),
        ])
        : null,

      el('label', { class: 'field' }, [el('span', { text: 'Nome' }), nome]),
      el('label', { class: 'field' }, [el('span', { text: 'Alias (facoltativo)' }), alias]),
      el('p', { class: 'faint', style: 'margin:-6px 0 14px;font-size:12.5px' }, [
        'Serve quando hai due persone che si chiamano uguale: nell’elenco compare accanto al nome.',
      ]),

      chiediProfilo
        ? el('div', {}, [
          el('p', { class: 'eyebrow', style: 'margin:14px 0 8px', text: 'Per le stime del corpo' }),
          el('div', { class: 'filters' }, [
            el('label', { class: 'field' }, [el('span', { text: 'Sesso' }), sesso]),
            el('label', { class: 'field' }, [el('span', { text: 'Data di nascita' }), nascita]),
            el('label', { class: 'field' }, [el('span', { text: 'Altezza (cm)' }), altezza]),
          ]),
          el('p', { class: 'faint', style: 'margin:-6px 0 0;font-size:12.5px' }, [
            'Puoi lasciarli in bianco: li riceverai dal suo file quando te lo manderà.',
          ]),
        ])
        : null,

      el('label', { class: 'field', style: 'margin-top:14px' }, [el('span', { text: 'Note' }), note]),

      el('div', { class: 'modal__actions' }, [
        el('button', { class: 'btn btn--ghost', text: 'Annulla', 'on:click': close }),
        el('button', {
          class: 'btn btn--primary', text: 'Salva',
          'on:click': () => {
            if (!nome.value.trim()) { toast('Serve almeno il nome', 'err'); return; }
            close();
            salva({
              nome: nome.value,
              alias: alias.value,
              note: note.value,
              profilo: chiediProfilo
                ? { sesso: sesso.value, dataNascita: nascita.value, altezza: parseNum(altezza.value) || null }
                : profilo,
            });
          },
        }),
      ]),
    );
    return frag;
  });
}
