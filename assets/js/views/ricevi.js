/*
 * Ricevere una programmazione dall'allenatore.
 *
 * Sta nell'app di tutti e non dietro la modalita' allenatore: chi riceve una
 * scheda e' un atleta normale, e non deve accendere niente per poterla
 * aprire.
 *
 * La schermata ha un compito solo, ed e' delicato: far vedere la conseguenza
 * PRIMA che accada. Importare una programmazione manda in archivio tutto
 * quello che l'atleta ha adesso, e nessuno deve scoprirlo dopo.
 */

import {
  el, icon, toast, modal, plural, fmtDate,
} from '../ui.js';
import * as store from '../store.js';
import * as scambio from '../scambio.js';

/*
 * `DocumentFragment.append(null)` non ignora il null: lo converte nella
 * stringa "null" e la stampa a schermo. Il nostro `el()` filtra i figli
 * nulli, ma qui si appende al frammento direttamente.
 */
const aggiungi = (frag, ...figli) => frag.append(...figli.filter(Boolean));

/**
 * Mostra cosa succederebbe, e chiede conferma.
 *
 * `dopo` viene chiamata a cose fatte, per ridisegnare quello che serve.
 */
export function chiediConferma(obj, dopo = () => {}) {
  let prog;
  try {
    prog = scambio.validaProgrammazione(obj);
  } catch (err) {
    toast(err.message, 'err');
    return;
  }

  const a = store.anteprimaProgrammazione(prog);

  modal((close) => {
    const frag = document.createDocumentFragment();

    const conferma = el('button', {
      class: 'btn btn--primary',
      text: a.giaImportata ? 'Importa di nuovo' : 'Conferma',
      'on:click': () => {
        let esito;
        try {
          esito = store.applicaProgrammazione(prog);
        } catch (err) {
          toast(err.message || 'Importazione fallita', 'err');
          return;
        }
        close();
        avvisoRiuscita(esito, dopo);
      },
    });

    aggiungi(
      frag,
      el('h2', { class: 'modal__title', text: 'Nuova programmazione' }),
      el('p', { class: 'modal__sub' }, [
        `Da ${a.da}`,
        prog.creatoIl ? `, preparata il ${fmtDate(prog.creatoIl)}` : '',
        '.',
      ]),

      a.giaImportata
        ? el('div', { class: 'ricevi-attenzione' }, [
          icon('alert', 15),
          el('span', {}, ['Questa programmazione risulta già importata. Se confermi, ne avrai due copie.']),
        ])
        : null,

      /* Cosa entra */
      el('p', { class: 'eyebrow', style: 'margin:18px 0 8px', text: 'Cosa ricevi' }),
      el('div', { class: 'ricevi-blocco' }, [
        a.gruppo ? el('p', { class: 'ricevi-titolo', text: a.gruppo }) : null,
        el('ul', { class: 'ricevi-elenco' }, a.schede.map((n) => el('li', { text: n }))),
        a.misure
          ? el('p', { class: 'ricevi-nota' }, [
            `Più ${plural(a.misure, 'misurazione presa', 'misurazioni prese')} dal tuo allenatore, che si aggiungono alle tue.`,
          ])
          : null,
      ]),

      /* Cosa si sposta: la parte che non deve sorprendere nessuno */
      a.daArchiviare.length
        ? el('div', {}, [
          el('p', { class: 'eyebrow', style: 'margin:18px 0 8px', text: 'Cosa si sposta' }),
          el('div', { class: 'ricevi-blocco is-sposta' }, [
            el('p', { class: 'ricevi-nota' }, [
              plural(a.daArchiviare.length, 'scheda che usi adesso andrà', 'schede che usi adesso andranno'),
              ' in archivio:',
            ]),
            el('ul', { class: 'ricevi-elenco' }, a.daArchiviare.map((n) => el('li', { text: n }))),
            el('p', { class: 'ricevi-nota' }, [
              'Restano consultabili e puoi riattivarle quando vuoi. ',
              el('b', { text: 'I tuoi allenamenti registrati non vengono toccati' }),
              ': questo file non li contiene nemmeno.',
            ]),
          ]),
        ])
        : null,

      el('p', { class: 'faint', style: 'margin:16px 0 0;font-size:12.5px' }, [
        'Le settimane del nuovo blocco ripartono da oggi. Subito dopo potrai annullare, finché non ti alleni.',
      ]),

      el('div', { class: 'modal__actions' }, [
        el('button', { class: 'btn btn--ghost', text: 'Annulla', 'on:click': close }),
        conferma,
      ]),
    );
    return frag;
  });
}

/** Dopo l'importazione: cosa e' successo, e la via d'uscita. */
function avvisoRiuscita(esito, dopo) {
  modal((close) => {
    const frag = document.createDocumentFragment();
    aggiungi(
      frag,
      el('h2', { class: 'modal__title', text: 'Programmazione attiva' }),
      el('p', { class: 'muted' }, [
        esito.gruppo ? `«${esito.gruppo}» ` : '',
        `con ${plural(esito.schede, 'scheda', 'schede')}. `,
        esito.archiviate ? `${plural(esito.archiviate, 'scheda precedente è finita', 'schede precedenti sono finite')} in archivio. ` : '',
        esito.misure ? `${plural(esito.misure, 'misurazione aggiunta', 'misurazioni aggiunte')}.` : '',
      ]),
      el('div', { class: 'modal__actions' }, [
        el('button', {
          class: 'btn btn--ghost', text: 'Annulla l’importazione',
          'on:click': () => {
            if (store.annullaProgrammazione()) {
              toast('Importazione annullata', 'ok');
            } else {
              toast('Non è più annullabile', 'err');
            }
            close();
            dopo();
          },
        }),
        el('button', {
          class: 'btn btn--primary', text: 'Va bene',
          'on:click': () => { close(); dopo(); },
        }),
      ]),
      el('p', { class: 'faint', style: 'margin:14px 0 0;font-size:12.5px' }, [
        'Puoi annullare anche più tardi, dalle impostazioni, finché non registri il primo allenamento con la programmazione nuova.',
      ]),
    );
    return frag;
  });
}

/**
 * Il riquadro nelle impostazioni per annullare a freddo.
 *
 * Ritorna null quando non c'e' niente da annullare, cosi' non occupa spazio
 * nel caso normale.
 */
export function riquadroAnnulla(dopo = () => {}) {
  const u = store.ultimaImportazione();
  if (!u || !store.siPuoAnnullare()) return null;

  return el('div', { class: 'section' }, [
    el('div', { class: 'section__head' }, [el('h2', { text: 'Programmazione ricevuta' })]),
    el('div', { class: 'panel' }, [
      el('p', { class: 'faint', style: 'margin:0 0 12px;font-size:13.5px' }, [
        `Hai importato una programmazione da ${u.da} il ${fmtDate(u.quando)}. `,
        'Puoi ancora tornare a com’era prima: le schede archiviate tornano attive e quelle nuove spariscono.',
      ]),
      el('button', {
        class: 'btn btn--sm',
        text: 'Torna alla programmazione precedente',
        'on:click': () => {
          if (store.annullaProgrammazione()) {
            toast('Tornato alla programmazione precedente', 'ok');
          } else {
            toast('Non è più annullabile: ti sei già allenato', 'err');
          }
          dopo();
        },
      }),
      el('p', { class: 'faint', style: 'margin:10px 0 0;font-size:12px' }, [
        'Questa possibilità sparisce appena registri il primo allenamento con la programmazione nuova.',
      ]),
    ]),
  ]);
}
