/*
 * Impostazioni, con al centro il backup dei dati.
 *
 * I dati vivono solo in questo browser: nessun account, nessun server. Di
 * conseguenza "Esporta" non e' una funzione accessoria ma l'unico modo per
 * non perdere tutto svuotando la cache o cambiando telefono. Per questo sta
 * in cima e non in fondo.
 */

import {
  el, icon, toast, modal, confirmModal, plural, fmtDate, numField, parseNum,
} from '../ui.js';
import * as store from '../store.js';
import * as audio from '../audio.js';
import * as schermo from '../wakelock.js';
import * as corpo from '../corpo.js';
import * as installa from '../installa.js';
import * as scambio from '../scambio.js';
import { chiediConferma, riquadroAnnulla } from './ricevi.js';
import { apriAiutoAggiornamento, mostraStorico } from '../update.js';
import { VERSIONE } from '../changelog.js';
import { mostraGuida } from '../guida.js';
import { creditFooter } from './catalog.js';

export function renderSettings(root) {
  const stato = store.getState();
  const impostazioni = store.getSettings();

  // Le impostazioni si aprono dall'ingranaggio e non hanno una linguetta in
  // basso che le rappresenti: senza questo si resta senza una via d'uscita
  // ovvia. Torna dove eri, o agli esercizi se sei arrivato da fuori.
  const indietro = el('button', { class: 'backlink', type: 'button' }, [
    icon('back', 16), 'Indietro',
  ]);
  indietro.addEventListener('click', () => {
    if (history.length > 1) history.back();
    else location.hash = '#/esercizi';
  });

  root.append(
    indietro,
    el('div', { class: 'page-head' }, [
      el('h1', { text: 'Impostazioni' }),
      el('p', { text: 'Backup, preferenze e gestione dei dati' }),
    ]),
  );

  /* --- Backup ------------------------------------------------------------- */

  root.append(
    el('div', { class: 'section' }, [
      el('div', { class: 'section__head' }, [el('h2', { text: 'I tuoi dati' })]),
      el('div', { class: 'panel' }, [
        el('p', { class: 'muted', style: 'margin:0 0 4px;font-size:14px' }, [
          'Hai ',
          el('b', { text: plural(stato.routines.length, 'scheda', 'schede') }),
          ' e ',
          el('b', { text: plural(stato.sessions.length, 'allenamento', 'allenamenti') }),
          ' salvati in questo browser.',
        ]),
        el('p', { class: 'faint', style: 'margin:0 0 16px;font-size:13px' }, [
          'Niente viene inviato a un server. Se svuoti i dati di navigazione o ',
          'cambi dispositivo, sparisce tutto: esporta ogni tanto un backup.',
        ]),
        el('div', { class: 'cluster' }, [
          el('button', {
            class: 'btn btn--primary',
            'on:click': () => {
              try {
                store.scaricaBackup();
                toast('Backup scaricato', 'ok');
              } catch (err) {
                toast(err.message, 'err');
              }
            },
          }, [icon('down', 16), 'Esporta backup']),
          el('button', {
            class: 'btn',
            'on:click': () => avviaImport(),
          }, [icon('up', 16), 'Importa backup']),
        ]),
        // Su iPhone, con il sito aggiunto alla schermata Home, il download di
        // un file puo' non partire: senza questa via di scampo il backup
        // sarebbe irraggiungibile proprio nel modo d'uso principale.
        el('details', { class: 'altro' }, [
          el('summary', { text: 'Il download non parte? Usa testo' }),
          el('div', { class: 'cluster', style: 'margin-top:12px' }, [
            el('button', {
              class: 'btn btn--sm',
              'on:click': copiaBackup,
            }, ['Copia backup negli appunti']),
            el('button', {
              class: 'btn btn--sm',
              'on:click': () => avviaImport('testo'),
            }, ['Incolla backup']),
          ]),
        ]),
      ]),
    ]),
  );

  /* --- Preferenze --------------------------------------------------------- */

  const recupero = el('input', {
    class: 'input', type: 'number', min: '0', max: '600', step: '15',
    value: String(impostazioni.restDefault), inputmode: 'numeric',
  });
  recupero.addEventListener('change', () => {
    const v = Math.max(0, Math.min(600, Number(recupero.value) || 0));
    recupero.value = String(v);
    store.setSettings({ restDefault: v });
    toast('Preferenza salvata', 'ok');
  });

  // Acceso di default: e' il comportamento che risolve il problema senza che
  // nessuno debba sapere che l'opzione esiste.
  const schermoAttivo = impostazioni.schermoAcceso !== false;
  const intSchermo = el('input', { type: 'checkbox', class: 'switch__input' });
  intSchermo.checked = schermoAttivo;
  intSchermo.disabled = !schermo.disponibile();
  intSchermo.addEventListener('change', () => {
    store.setSettings({ schermoAcceso: intSchermo.checked });
    // Se sto guardando le impostazioni con un allenamento aperto, la modifica
    // deve valere adesso e non al prossimo avvio.
    if (intSchermo.checked && store.getActive()) schermo.attiva(); else schermo.disattiva();
    toast(intSchermo.checked ? 'Lo schermo resterà acceso' : 'Lo schermo si bloccherà come sempre', 'ok');
  });

  /* --- Profilo: quello che serve alle stime del corpo --------------------- */

  const prof = { ...impostazioni.profilo };
  const salvaProfilo = () => store.setSettings({ profilo: { ...prof } });

  const sesso = el('select', { class: 'select' });
  sesso.append(el('option', { value: 'M', text: 'Uomo' }), el('option', { value: 'F', text: 'Donna' }));
  sesso.value = prof.sesso === 'F' ? 'F' : 'M';
  sesso.addEventListener('change', () => { prof.sesso = sesso.value; salvaProfilo(); });

  const nascita = el('input', { class: 'input', type: 'date', value: prof.dataNascita || '' });
  nascita.addEventListener('change', () => { prof.dataNascita = nascita.value; salvaProfilo(); });

  const altezza = numField({ class: 'input', value: prof.altezza ? String(prof.altezza) : '', placeholder: 'cm' }, { decimali: false });
  altezza.addEventListener('input', () => { prof.altezza = parseNum(altezza.value) || null; salvaProfilo(); });

  const attivita = el('select', { class: 'select' });
  for (const l of corpo.LIVELLI_ATTIVITA) {
    attivita.append(el('option', { value: String(l.v), text: `${l.nome} — ${l.nota}` }));
  }
  attivita.value = String(prof.attivita || 1.375);
  attivita.addEventListener('change', () => { prof.attivita = Number(attivita.value); salvaProfilo(); });

  const protocollo = el('select', { class: 'select' });
  for (const p of Object.values(corpo.PROTOCOLLI)) {
    protocollo.append(el('option', { value: p.id, text: p.nome }));
  }
  protocollo.value = impostazioni.protocolloPliche || corpo.PROTOCOLLO_DEFAULT;
  const notaProtocollo = el('p', { class: 'faint', style: 'margin:-6px 0 0;font-size:12.5px' });
  const aggiornaProtocollo = () => {
    notaProtocollo.textContent = corpo.PROTOCOLLI[protocollo.value]?.nota || '';
  };
  protocollo.addEventListener('change', () => {
    store.setSettings({ protocolloPliche: protocollo.value });
    aggiornaProtocollo();
  });
  aggiornaProtocollo();

  const ricorda = numField({ class: 'input', value: String(impostazioni.ricordaPesoOgni ?? 7) }, { decimali: false });
  ricorda.addEventListener('input', () => {
    store.setSettings({ ricordaPesoOgni: Math.max(0, Math.min(90, parseNum(ricorda.value) || 0)) });
  });

  const ptOn = el('input', { type: 'checkbox', class: 'switch__input' });
  ptOn.checked = impostazioni.modalitaPT === true;
  ptOn.addEventListener('change', () => {
    store.setSettings({ modalitaPT: ptOn.checked });
    toast(ptOn.checked ? 'Modalità allenatore attiva' : 'Modalità allenatore disattivata', 'ok');
    // La voce in alto compare o sparisce subito, senza ricaricare.
    const voce = document.querySelector('.topbar__atleti');
    if (voce) voce.hidden = !ptOn.checked;
  });

  const sforzoOn = el('input', { type: 'checkbox', class: 'switch__input' });
  sforzoOn.checked = impostazioni.sforzo === 'rpe';
  sforzoOn.addEventListener('change', () => {
    store.setSettings({ sforzo: sforzoOn.checked ? 'rpe' : 'off' });
    toast(sforzoOn.checked ? 'Sforzo percepito attivo' : 'Sforzo percepito disattivato', 'ok');
  });

  const suonoAttivo = impostazioni.sound !== false;
  const interruttore = el('input', { type: 'checkbox', class: 'switch__input' });
  interruttore.checked = suonoAttivo;
  interruttore.addEventListener('change', () => {
    store.setSettings({ sound: interruttore.checked });
    if (interruttore.checked) audio.provaSuono();
    toast(interruttore.checked ? 'Suono attivato' : 'Suono disattivato', 'ok');
  });

  const annulla = riquadroAnnulla(() => location.reload());

  root.append(
    annulla || el('span', { hidden: true }),
    sezioneInstallazione(),

    el('div', { class: 'section' }, [
      el('div', { class: 'section__head' }, [el('h2', { text: 'Alleni altre persone?' })]),
      el('div', { class: 'panel' }, [
        el('label', { class: 'switch' }, [
          ptOn,
          el('span', { class: 'switch__track' }, [el('span', { class: 'switch__knob' })]),
          el('span', {}, [
            el('b', { text: 'Modalità allenatore' }),
            el('small', { class: 'faint', style: 'display:block;font-size:12.5px;margin-top:2px' },
              ['Aggiunge la sezione «Atleti» in alto, per seguire chi alleni e preparargli le programmazioni. Non cambia niente dei tuoi dati e delle tue schede.']),
          ]),
        ]),
        el('p', { class: 'faint', style: 'margin:14px 0 0;font-size:12.5px' }, [
          'Se non alleni nessuno lasciala spenta: non ti perdi niente. ',
          'I dati degli atleti restano su questo dispositivo, in un archivio separato dal tuo, e hanno un backup a parte.',
        ]),
      ]),
    ]),

    el('div', { class: 'section' }, [
      el('div', { class: 'section__head' }, [el('h2', { text: 'Il tuo profilo' })]),
      el('div', { class: 'panel' }, [
        el('p', { class: 'faint', style: 'margin:0 0 14px;font-size:13px' }, [
          'Serve alle stime della sezione Corpo: senza questi dati le formule non possono girare. ',
          el('b', { text: 'Restano su questo dispositivo' }),
          ', come tutto il resto — non vengono spediti da nessuna parte.',
        ]),
        el('div', { class: 'filters' }, [
          el('label', { class: 'field' }, [el('span', { text: 'Sesso' }), sesso]),
          el('label', { class: 'field' }, [el('span', { text: 'Data di nascita' }), nascita]),
          el('label', { class: 'field' }, [el('span', { text: 'Altezza (cm)' }), altezza]),
        ]),
        el('p', { class: 'faint', style: 'margin:-6px 0 14px;font-size:12.5px' }, [
          'Il sesso e l’età entrano nelle equazioni con coefficienti diversi: senza, il risultato non sarebbe approssimato ma sbagliato.',
        ]),
        el('label', { class: 'field', style: 'margin-bottom:14px' }, [
          el('span', { text: 'Quanto ti muovi' }), attivita,
        ]),
        el('label', { class: 'field' }, [el('span', { text: 'Metodo per le pliche' }), protocollo]),
        notaProtocollo,
        el('label', { class: 'field', style: 'margin:18px 0 0;max-width:260px' }, [
          el('span', { text: 'Ricordami di pesarmi ogni (giorni)' }), ricorda,
        ]),
        el('p', { class: 'faint', style: 'margin:6px 0 0;font-size:12.5px' }, [
          '0 per non ricevere nessun promemoria. Il conto parte dall’ultima pesata, non dall’ultimo avviso.',
        ]),
      ]),
    ]),

    el('div', { class: 'section' }, [
      el('div', { class: 'section__head' }, [el('h2', { text: 'Preferenze' })]),
      el('div', { class: 'panel' }, [
        el('label', { class: 'field', style: 'margin:0 0 18px;max-width:220px' }, [
          el('span', { text: 'Recupero predefinito (secondi)' }),
          recupero,
        ]),
        el('p', { class: 'faint', style: 'margin:-12px 0 18px;font-size:13px' },
          ['Usato quando aggiungi un esercizio senza specificare il recupero.']),

        el('label', { class: 'switch' }, [
          intSchermo,
          el('span', { class: 'switch__track' }, [el('span', { class: 'switch__knob' })]),
          el('span', {}, [
            el('b', { text: 'Schermo acceso durante l\'allenamento' }),
            el('small', { class: 'faint', style: 'display:block;font-size:12.5px;margin-top:2px' }, [
              schermo.disponibile()
                ? 'Il telefono non si blocca mentre ti alleni, così non devi sbloccarlo fra una serie e l\'altra. Si spegne da sé appena finisci.'
                : 'Questo browser non permette di tenere acceso lo schermo. Su iPhone serve iOS 16.4 o più recente.',
            ]),
          ]),
        ]),

        el('label', { class: 'switch', style: 'margin-top:16px' }, [
          interruttore,
          el('span', { class: 'switch__track' }, [el('span', { class: 'switch__knob' })]),
          el('span', {}, [
            el('b', { text: 'Suono del timer' }),
            el('small', { class: 'faint', style: 'display:block;font-size:12.5px;margin-top:2px' },
              ['Un bip al secondo verso la fine, poi il segnale di fine recupero.']),
          ]),
        ]),

        el('label', { class: 'switch', style: 'margin-top:16px' }, [
          sforzoOn,
          el('span', { class: 'switch__track' }, [el('span', { class: 'switch__knob' })]),
          el('span', {}, [
            el('b', { text: 'Sforzo percepito (RPE)' }),
            el('small', { class: 'faint', style: 'display:block;font-size:12.5px;margin-top:2px' },
              ['Sull\'ultima serie di ogni esercizio compare un campo da 6 a 10: quanto era pesante. Non influenza né i carichi proposti né i massimali, è solo un appunto su come è andata.']),
          ]),
        ]),

        cursoreConteggio(),

        !audio.disponibile()
          ? el('p', { class: 'faint', style: 'margin:12px 0 0;font-size:12.5px' },
            ['Questo browser non supporta l\'audio sintetizzato.'])
          : el('div', { class: 'cluster', style: 'margin-top:12px' }, [
            el('button', {
              class: 'btn btn--sm', text: 'Ascolta l\'anteprima',
              'on:click': () => audio.provaSuono(store.getSettings().countdown ?? 10),
            }),
          ]),

        el('p', { class: 'faint', style: 'margin:12px 0 0;font-size:12.5px' },
          ['Su iPhone l\'interruttore fisico del silenzioso zittisce anche questo suono: ' +
           'è una limitazione di iOS, non un difetto del sito.']),
      ]),
    ]),
  );

  /* --- Installazione ------------------------------------------------------ */

/**
 * Invito a installare l'app sul dispositivo.
 *
 * Non e' un vezzo: i dati vivono in localStorage, e i browser sono molto piu'
 * restii a cancellare quelli di un sito installato che quelli di una scheda
 * fra le tante. Aggiungerla alla schermata Home e' la cosa che protegge di
 * piu' gli allenamenti registrati, subito dopo il backup.
 */
function sezioneInstallazione() {
  if (installa.giaInstallata()) {
    return el('div', { class: 'section' }, [
      el('div', { class: 'section__head' }, [el('h2', { text: 'App installata' })]),
      el('div', { class: 'panel' }, [
        el('p', { class: 'faint', style: 'margin:0;font-size:13.5px' }, [
          'Stai usando Palestra come app installata: si apre a schermo intero, funziona senza rete, ',
          'e i tuoi dati sono meno esposti alle pulizie automatiche del browser rispetto a una scheda qualsiasi.',
        ]),
      ]),
    ]);
  }

  const bottone = el('button', {
    class: 'btn btn--primary', hidden: !installa.puoInstallare(),
    'on:click': async () => {
      const fatto = await installa.installa();
      if (fatto) toast('App installata', 'ok');
    },
  }, [icon('down', 16), 'Installa l\'app']);

  // L'evento del browser puo' arrivare dopo che la pagina e' gia' disegnata.
  installa.osservaInstallabilita((disponibile) => { bottone.hidden = !disponibile; });

  const s = installa.situazione();

  return el('div', { class: 'section' }, [
    el('div', { class: 'section__head' }, [el('h2', { text: 'Installa l\'app' })]),
    el('div', { class: 'panel' }, [
      el('p', { class: 'faint', style: 'margin:0 0 12px;font-size:13.5px' }, [
        'Aggiunta alla schermata Home, Palestra si apre a schermo intero come un\'app vera e funziona anche senza rete. ',
        el('b', { text: 'E i tuoi dati sono più al sicuro' }),
        ': i browser cancellano molto più volentieri i dati di una scheda che quelli di un\'app installata.',
      ]),
      s.soloSafari
        ? el('p', { class: 'nota-dato nota-dato--blocco', style: 'margin-bottom:12px' }, [
          'Stai usando iPhone o iPad con un browser diverso da Safari. Su questi dispositivi solo Safari '
          + 'può installare davvero un sito come app: apri Palestra in Safari e segui le istruzioni qui sotto.',
        ])
        : null,
      el('div', { class: 'cluster' }, [
        bottone,
        el('button', {
          class: 'btn btn--ghost', text: 'Come si fa',
          'on:click': guidaInstallazione,
        }),
      ]),
    ]),
  ]);
}

function guidaInstallazione() {
  modal((close) => {
    const frag = document.createDocumentFragment();
    frag.append(
      el('h2', { class: 'modal__title', text: 'Installare Palestra' }),
      el('p', { class: 'muted' }, [
        'Cambia da browser a browser. La prima voce dovrebbe essere la tua; se non lo è, cerca la tua più sotto.',
      ]),
      ...installa.istruzioniOrdinate().map((i, k) => el('details', {
        class: 'guida-inst', open: k === 0,
      }, [
        el('summary', { text: i.nome }),
        el('ol', { class: 'guida-inst__passi' }, i.passi.map((t) => el('li', { text: t }))),
        i.nota ? el('p', { class: 'nota-dato', text: i.nota }) : null,
      ])),
      el('p', { class: 'faint', style: 'margin:16px 0 0;font-size:12.5px' }, [
        'Installandola non cambia niente dei tuoi dati: restano gli stessi, sullo stesso dispositivo. ',
        'Se poi la rimuovi dalla schermata Home, però, alcuni sistemi cancellano anche i dati salvati: ',
        el('b', { text: 'esporta un backup prima di disinstallarla' }),
        '.',
      ]),
      el('div', { class: 'modal__actions' }, [
        el('button', { class: 'btn btn--primary', text: 'Ho capito', 'on:click': close }),
      ]),
    );
    return frag;
  });
}

/* --- Spazio occupato ---------------------------------------------------- */

  root.append(
    el('div', { class: 'section' }, [
      el('div', { class: 'section__head' }, [el('h2', { text: 'Spazio occupato' })]),
      el('div', { class: 'panel' }, [
        el('p', { class: 'muted', style: 'margin:0;font-size:14px' },
          [`I tuoi dati pesano ${pesoDati()}. Il limite del browser è tipicamente 5 MB: ` +
           `bastano per anni di allenamenti.`]),
      ]),
    ]),
  );

  /* --- Zona pericolosa ---------------------------------------------------- */

  root.append(
    el('div', { class: 'section' }, [
      el('div', { class: 'section__head' }, [el('h2', { text: 'Cancella tutto' })]),
      el('div', { class: 'panel' }, [
        el('p', { class: 'faint', style: 'margin:0 0 14px;font-size:13px' },
          ['Rimuove schede, allenamenti e preferenze da questo browser. Non è reversibile.']),
        el('button', {
          class: 'btn btn--danger',
          'on:click': async () => {
            const ok = await confirmModal({
              title: 'Cancellare tutti i dati?',
              message: 'Schede e allenamenti verranno eliminati definitivamente. Se non hai un backup, esportalo prima.',
              confirmLabel: 'Cancella tutto',
              danger: true,
            });
            if (!ok) return;
            store.cancellaTutto();
            toast('Dati cancellati');
            location.hash = '#/esercizi';
          },
        }, [icon('trash', 16), 'Cancella tutti i dati']),
      ]),
    ]),
  );

  /* --- Info --------------------------------------------------------------- */

  root.append(
    el('div', { class: 'section' }, [
      el('div', { class: 'section__head' }, [el('h2', { text: 'Informazioni' })]),
      el('div', { class: 'panel' }, [
        el('p', { class: 'muted', style: 'margin:0 0 14px;font-size:14px;line-height:1.7' }, [
          'Sito statico: funziona senza account e senza connessione una volta caricato. ',
          'Aggiungilo alla schermata Home per usarlo come un\'app a tutto schermo.',
        ]),
        // Se il sito resta bloccato su una versione vecchia, il banner non
        // basta: serve un modo per arrivare alla pulizia forzata a mano.
        el('p', { class: 'faint', style: 'margin:0 0 12px;font-size:13px' }, [
          'Versione installata: ', el('b', { text: VERSIONE }),
        ]),
        el('div', { class: 'cluster' }, [
          el('button', { class: 'btn btn--sm', 'on:click': mostraGuida },
            ['Rivedi la guida']),
          el('button', { class: 'btn btn--sm', 'on:click': mostraStorico },
            ['Cosa è cambiato']),
          el('button', { class: 'btn btn--sm', 'on:click': apriAiutoAggiornamento },
            ['Il sito non si aggiorna?']),
        ]),
      ]),
    ]),
    creditFooter(),
  );
}

/**
 * Cursore per la durata del conto alla rovescia.
 *
 * A 0 suona solo la fine del recupero. Sopra, parte un bip al secondo negli
 * ultimi N secondi: serve per alzarsi e mettersi in posizione prima che
 * scada, senza dover guardare lo schermo.
 */
function cursoreConteggio() {
  const valore = store.getSettings().countdown ?? 10;

  const etichetta = el('span', { class: 'slider__val num' });
  const mostra = (v) => {
    etichetta.textContent = Number(v) === 0 ? 'solo fine' : `${v} s`;
  };

  const cursore = el('input', {
    type: 'range', class: 'slider', min: '0', max: '30', step: '1',
    value: String(valore), 'aria-label': 'Secondi di conto alla rovescia',
  });

  mostra(valore);
  cursore.addEventListener('input', () => mostra(cursore.value));
  cursore.addEventListener('change', () => {
    const v = Math.max(0, Math.min(30, Number(cursore.value) || 0));
    store.setSettings({ countdown: v });
    if (v > 0 && store.getSettings().sound !== false) audio.provaSuono(v);
  });

  return el('div', { class: 'slider-row', style: 'margin-top:16px' }, [
    el('div', { class: 'between' }, [
      el('span', { class: 'slider__lbl', text: 'Bip da quanti secondi prima' }),
      etichetta,
    ]),
    cursore,
  ]);
}

function pesoDati() {
  try {
    const byte = new Blob([JSON.stringify(store.esporta())]).size;
    if (byte < 1024) return `${byte} byte`;
    if (byte < 1024 * 1024) return `${(byte / 1024).toFixed(0)} KB`;
    return `${(byte / 1024 / 1024).toFixed(1)} MB`;
  } catch {
    return 'poco';
  }
}

/* --- Esportazione via appunti --------------------------------------------- */

async function copiaBackup() {
  const testo = JSON.stringify(store.esporta());
  try {
    await navigator.clipboard.writeText(testo);
    toast('Backup copiato negli appunti', 'ok');
    return;
  } catch {
    // clipboard bloccata (contesto non sicuro o permesso negato): mostro il
    // testo cosi' l'utente puo' selezionarlo e copiarlo a mano.
  }
  modal((close) => {
    const area = el('textarea', { class: 'textarea', rows: '8', readonly: true });
    area.value = testo;
    const frag = document.createDocumentFragment();
    frag.append(
      el('h2', { class: 'modal__title', text: 'Copia il backup' }),
      el('p', { class: 'modal__sub', text: 'Selezione tutto e copia, poi incollalo in una nota o in un file.' }),
      area,
      el('div', { class: 'modal__actions' }, [
        el('button', { class: 'btn btn--primary btn--block', text: 'Chiudi', 'on:click': close }),
      ]),
    );
    setTimeout(() => { area.focus(); area.select(); }, 50);
    return frag;
  });
}

/* --- Importazione --------------------------------------------------------- */

/** `sorgente` vale 'file' (predefinito) oppure 'testo'. */
function avviaImport(sorgente = 'file') {
  if (sorgente === 'testo') return importaDaTesto();
  return scegliFileImport();
}

function importaDaTesto() {
  modal((close) => {
    const area = el('textarea', {
      class: 'textarea', rows: '8',
      placeholder: 'Incolla qui il contenuto del backup…',
    });
    const frag = document.createDocumentFragment();
    frag.append(
      el('h2', { class: 'modal__title', text: 'Incolla il backup' }),
      el('p', { class: 'modal__sub', text: 'Incolla il testo copiato in precedenza.' }),
      area,
      el('div', { class: 'modal__actions' }, [
        el('button', { class: 'btn btn--ghost', text: 'Annulla', 'on:click': close }),
        el('button', {
          class: 'btn btn--primary', text: 'Continua',
          'on:click': () => {
            let contenuto;
            try {
              contenuto = JSON.parse(area.value);
            } catch {
              toast('Il testo incollato non è un JSON valido', 'err');
              return;
            }
            // Anche qui puo' arrivare una programmazione invece di un backup.
            const tipo = scambio.riconosci(contenuto);
            if (tipo === scambio.TIPO_PROGRAMMAZIONE) {
              close();
              chiediConferma(contenuto, () => location.reload());
              return;
            }
            const d = contenuto.data || contenuto;
            if (!Array.isArray(d.routines) || !Array.isArray(d.sessions)) {
              toast('Non sembra un backup di questa app', 'err');
              return;
            }
            close();
            chiediModalita(contenuto, d);
          },
        }),
      ]),
    );
    return frag;
  });
}

function scegliFileImport() {
  const input = el('input', { type: 'file', accept: 'application/json,.json', style: 'display:none' });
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

    // Due file diversi arrivano dallo stesso pulsante: un backup completo,
    // oppure una programmazione mandata dall'allenatore. Distinguerli qui
    // evita di chiedere all'utente una cosa che il file sa gia' dire.
    const tipo = scambio.riconosci(contenuto);
    if (tipo === scambio.TIPO_PROGRAMMAZIONE) {
      chiediConferma(contenuto, () => location.reload());
      return;
    }
    if (tipo !== 'backup') {
      toast('Non sembra un file di questa app', 'err');
      return;
    }

    chiediModalita(contenuto, contenuto.data || contenuto);
  });

  input.click();
}

/** Chiede se unire o sostituire, poi esegue. */
function chiediModalita(contenuto, d) {
  modal((close) => {
      const frag = document.createDocumentFragment();
      const esportatoIl = contenuto.exportedAt
        ? `Esportato il ${fmtDate(contenuto.exportedAt)}.`
        : '';

      frag.append(
        el('h2', { class: 'modal__title', text: 'Importare il backup?' }),
        el('p', { class: 'modal__sub' }, [
          `Il file contiene ${plural(d.routines.length, 'scheda', 'schede')} e ` +
          `${plural(d.sessions.length, 'allenamento', 'allenamenti')}. ${esportatoIl}`,
        ]),
        el('div', { class: 'stack' }, [
          el('button', {
            class: 'btn btn--primary btn--block',
            'on:click': () => esegui('merge', close),
          }, ['Unisci ai dati esistenti']),
          el('button', {
            class: 'btn btn--danger btn--block',
            'on:click': async () => {
              const ok = await confirmModal({
                title: 'Sostituire tutto?',
                message: 'I dati attualmente in questo browser verranno rimpiazzati da quelli del file.',
                confirmLabel: 'Sostituisci',
                danger: true,
              });
              if (ok) esegui('replace', close);
            },
          }, ['Sostituisci tutto']),
          el('button', { class: 'btn btn--ghost btn--block', text: 'Annulla', 'on:click': close }),
        ]),
        el('p', { class: 'faint', style: 'margin:14px 0 0;font-size:12.5px' }, [
          '"Unisci" aggiunge solo ciò che non hai già, confrontando gli identificativi: ',
          'importare due volte lo stesso file non crea doppioni.',
        ]),
      );
      return frag;

      function esegui(modo, chiudi) {
        try {
          const r = store.importa(contenuto, modo);
          chiudi();
          toast(
            modo === 'replace'
              ? 'Dati sostituiti'
              : (r.routines + r.sessions === 0
                ? 'Avevi già tutto: niente da aggiungere'
                : `Importati: ${plural(r.routines, 'scheda', 'schede')}, ` +
                  `${plural(r.sessions, 'allenamento', 'allenamenti')}`),
            'ok',
          );
          location.hash = '#/impostazioni';
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        } catch (err) {
          toast(err.message || 'Importazione fallita', 'err');
        }
      }
  });
}
