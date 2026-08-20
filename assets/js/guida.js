/*
 * Guida introduttiva.
 *
 * Compare una volta sola a chi apre l'app senza dati dentro, ed e' sempre
 * richiamabile dalle impostazioni. Si puo' chiudere in qualsiasi momento:
 * nessuno deve sentirsi in trappola alla prima apertura.
 *
 * Le illustrazioni sono mini-riproduzioni dell'interfaccia disegnate qui in
 * HTML e CSS, non fotografie. Costano zero byte, seguono il tema scuro, e
 * soprattutto non invecchiano come uno screenshot: quando cambiamo l'app si
 * ritocca una riga invece di rifare le catture.
 */

import { el, icon, bloccaScorrimento, sbloccaScorrimento } from './ui.js';

const CHIAVE_VISTA = 'palestra.guidaVista';

/* --- Mini-riproduzioni ------------------------------------------------------ */

const schermo = (...figli) => el('div', { class: 'guida-schermo' }, figli);

/** Barra delle linguette, con una accesa. */
function miniTabbar(attiva = 0) {
  const voci = [
    ['Esercizi', 'dumbbell'], ['Schede', 'book'], ['Allena', 'plus'],
    ['Diario', 'calendar'], ['Statistiche', 'chart'],
  ];
  return el('div', { class: 'guida-tabbar' }, voci.map(([nome, ic], i) =>
    el('div', { class: `guida-tab ${i === attiva ? 'is-on' : ''}` }, [
      icon(ic, 16), el('span', { text: nome }),
    ]),
  ));
}

/** Riga di serie con peso, ripetizioni e spunta. */
const miniSerie = (n, peso, reps, fatta = false) =>
  el('div', { class: `guida-serie ${fatta ? 'is-on' : ''}` }, [
    el('span', { class: 'guida-serie__n', text: String(n) }),
    el('span', { class: 'guida-campo', text: peso }),
    el('span', { class: 'guida-campo', text: reps }),
    el('span', { class: 'guida-spunta' }, [icon('check', 13)]),
  ]);

/** Finta card di esercizio del catalogo. */
const miniCard = (nome, sotto) =>
  el('div', { class: 'guida-card' }, [
    el('div', { class: 'guida-card__media' }),
    el('div', { class: 'guida-card__nome', text: nome }),
    el('div', { class: 'guida-card__sotto', text: sotto }),
  ]);

/** Riga di elenco con maniglia. */
const miniRiga = (titolo, sotto, opzioni = {}) =>
  el('div', { class: `guida-riga ${opzioni.evidenzia ? 'is-on' : ''}` }, [
    opzioni.maniglia ? el('span', { class: 'guida-grip' }, [
      el('i'), el('i'), el('i'),
    ]) : null,
    el('div', { style: 'min-width:0;flex:1' }, [
      el('div', { class: 'guida-riga__t', text: titolo }),
      sotto ? el('div', { class: 'guida-riga__s', text: sotto }) : null,
    ]),
    opzioni.badge ? el('span', { class: 'guida-badge', text: opzioni.badge }) : null,
  ]);

/* --- Le schermate ----------------------------------------------------------- */

const PASSI = [
  {
    titolo: 'Benvenuto',
    testo: 'Un catalogo di 1324 esercizi con animazioni e istruzioni in italiano, e un diario per registrare quello che fai. Tutto resta sul tuo telefono: nessun account, nessuna registrazione.',
    figura: () => schermo(
      el('div', { class: 'guida-eroe' }, [icon('dumbbell', 40)]),
      el('div', { class: 'guida-griglia' }, [
        miniCard('Panca piana', 'Pettorali'),
        miniCard('Squat', 'Quadricipiti'),
      ]),
    ),
  },
  {
    titolo: 'Le cinque sezioni',
    testo: 'In basso trovi tutto: Esercizi per il catalogo, Schede per i tuoi allenamenti, Allena per registrare, Diario per rivedere, Statistiche per i progressi.',
    figura: () => schermo(
      el('p', { class: 'guida-nota', text: 'La sezione aperta è evidenziata in verde.' }),
      miniTabbar(1),
    ),
  },
  {
    titolo: 'Trova un esercizio',
    testo: 'Cerca per nome, in italiano o in inglese. Oppure filtra per zona del corpo, attrezzo e muscolo — e puoi sceglierne più di uno insieme, per esempio manubri e cavi.',
    figura: () => schermo(
      el('div', { class: 'guida-cerca' }, [icon('search', 14), el('span', { text: 'panca' })]),
      el('div', { class: 'guida-chips' }, [
        el('span', { class: 'guida-chip is-on', text: 'Manubri' }),
        el('span', { class: 'guida-chip is-on', text: 'Cavi' }),
        el('span', { class: 'guida-chip', text: 'Bilanciere' }),
      ]),
      el('div', { class: 'guida-griglia' }, [
        miniCard('Panca piana', 'con bilanciere'),
        miniCard('Croci', 'ai cavi'),
      ]),
    ),
  },
  {
    titolo: 'Crea una scheda',
    testo: 'Da Schede tocca «Nuova» e dalle il nome. Poi apri un esercizio dal catalogo e usa «Aggiungi a una scheda»: scegli serie, ripetizioni e recuperi. Manca un esercizio? Puoi crearlo tu.',
    figura: () => schermo(
      el('div', { class: 'guida-titolo-finto' }, [
        el('span', { text: 'Schede' }),
        el('span', { class: 'guida-bottone', text: '+ Nuova' }),
      ]),
      miniRiga('Spinta', '4 esercizi · 12 serie'),
      miniRiga('Tirata', '5 esercizi · 15 serie'),
    ),
  },
  {
    titolo: 'I gruppi e le settimane',
    testo: 'Un gruppo raccoglie gli allenamenti di un periodo, per esempio «Forza periodo 1». Ti dice a che settimana sei, quando hai fatto ciascuno l\'ultima volta e quale tocca adesso. Può anche alzare i carichi da solo e gestire la settimana di scarico.',
    figura: () => schermo(
      el('div', { class: 'guida-gruppo' }, [
        el('div', { class: 'guida-gruppo__t', text: 'FORZA PERIODO 1' }),
        el('div', { class: 'guida-gruppo__m', text: 'settimana 3 · +2,5% ogni 2 sett.' }),
        miniRiga('Spinta', 'ultima volta lunedì', { maniglia: true }),
        miniRiga('Tirata', 'mai svolta', { maniglia: true, evidenzia: true, badge: 'tocca a questa' }),
      ]),
    ),
  },
  {
    titolo: 'Allenati',
    testo: 'Le serie partono già compilate con i pesi dell\'ultima volta: correggi solo ciò che cambia e tocca la spunta. Scrivendo il peso nella prima serie, le altre si allineano da sole.',
    figura: () => schermo(
      el('div', { class: 'guida-blocco' }, [
        el('div', { class: 'guida-blocco__t', text: 'Panca piana con bilanciere' }),
        el('div', { class: 'guida-intest' }, [
          el('span', { text: '#' }), el('span', { text: 'PESO' }),
          el('span', { text: 'RIP.' }), el('span', {}),
        ]),
        miniSerie(1, '62,5', '10', true),
        miniSerie(2, '62,5', '10', true),
        miniSerie(3, '62,5', '10'),
      ]),
    ),
  },
  {
    titolo: 'Il recupero suona',
    testo: 'Appena spunti una serie parte il timer. Negli ultimi secondi senti un bip, così non devi guardare lo schermo. Ogni esercizio ha due tempi: uno tra le serie e uno prima di passare al successivo, e li imposti tu.',
    figura: () => schermo(
      el('div', { class: 'guida-timer' }, [
        el('span', { class: 'guida-timer__t', text: '1:28' }),
        el('span', { class: 'guida-timer__b' }, [el('i')]),
      ]),
      el('p', { class: 'guida-nota', text: 'Dalle impostazioni scegli da quanti secondi far partire i bip.' }),
    ),
  },
  {
    titolo: 'Trascina per riordinare',
    testo: 'Tieni premuto su una riga, oppure usa la maniglia a sinistra, e trascinala dove vuoi. Funziona con gli allenamenti dentro un gruppo e con gli esercizi dentro una scheda.',
    figura: () => schermo(
      miniRiga('Panca piana', '4 × 8-12', { maniglia: true }),
      miniRiga('Croci ai cavi', '3 × 12', { maniglia: true, evidenzia: true }),
      miniRiga('Dip', '3 × max', { maniglia: true }),
      el('p', { class: 'guida-nota', text: 'Restano anche le frecce su e giù, se preferisci.' }),
    ),
  },
  {
    titolo: 'Salva i tuoi dati',
    testo: 'Schede e allenamenti stanno solo in questo browser: se svuoti i dati di navigazione o cambi telefono, spariscono. Da Impostazioni esporta ogni tanto un backup, e con «Importa» lo rimetti su un altro dispositivo.',
    figura: () => schermo(
      el('div', { class: 'guida-azioni' }, [
        el('span', { class: 'guida-bottone', text: '↓ Esporta backup' }),
        el('span', { class: 'guida-bottone guida-bottone--ghost', text: '↑ Importa backup' }),
      ]),
      el('p', { class: 'guida-nota', text: 'Il file contiene schede, allenamenti e impostazioni.' }),
    ),
  },
];

/* --- Presentazione ---------------------------------------------------------- */

export function mostraGuida() {
  let i = 0;

  const overlay = el('div', { class: 'guida' });
  const chiudi = () => {
    overlay.remove();
    sbloccaScorrimento();
    try { localStorage.setItem(CHIAVE_VISTA, '1'); } catch { /* niente */ }
  };

  const figura = el('div', { class: 'guida-figura' });
  const titolo = el('h2', { class: 'guida-h' });
  const testo = el('p', { class: 'guida-p' });
  const puntini = el('div', { class: 'guida-puntini' });
  const indietro = el('button', { class: 'btn btn--ghost btn--sm', text: 'Indietro' });
  const avanti = el('button', { class: 'btn btn--primary' });

  function disegna() {
    const p = PASSI[i];
    figura.replaceChildren(p.figura());
    titolo.textContent = p.titolo;
    testo.textContent = p.testo;
    indietro.disabled = i === 0;
    avanti.textContent = i === PASSI.length - 1 ? 'Inizia' : 'Avanti';
    puntini.replaceChildren(...PASSI.map((_, k) =>
      el('span', { class: `guida-punto ${k === i ? 'is-on' : ''}` })));
  }

  const vai = (delta) => {
    const nuovo = i + delta;
    if (nuovo < 0) return;
    if (nuovo >= PASSI.length) { chiudi(); return; }
    i = nuovo;
    disegna();
  };

  indietro.addEventListener('click', () => vai(-1));
  avanti.addEventListener('click', () => vai(1));

  // Scorrimento laterale: e' il gesto che tutti provano su una presentazione.
  let xIniziale = null;
  const corpo = el('div', { class: 'guida-corpo' }, [figura, titolo, testo]);
  corpo.addEventListener('pointerdown', (e) => { xIniziale = e.clientX; });
  corpo.addEventListener('pointerup', (e) => {
    if (xIniziale === null) return;
    const dx = e.clientX - xIniziale;
    xIniziale = null;
    if (Math.abs(dx) > 50) vai(dx < 0 ? 1 : -1);
  });

  overlay.append(
    el('div', { class: 'guida-box' }, [
      el('button', {
        class: 'guida-salta', type: 'button', text: 'Salta', 'on:click': chiudi,
      }),
      corpo,
      puntini,
      el('div', { class: 'guida-nav' }, [indietro, avanti]),
    ]),
  );

  disegna();
  document.body.append(overlay);
  bloccaScorrimento();
}

/**
 * Mostra la guida solo a chi arriva davvero per la prima volta.
 *
 * Il criterio e' "nessun dato dentro": chi ha gia' schede o allenamenti ha
 * imparato da solo e non va interrotto. Resta comunque nelle impostazioni.
 */
export function mostraGuidaSePrimaVolta(haDati) {
  let vista = null;
  try { vista = localStorage.getItem(CHIAVE_VISTA); } catch { return; }
  if (vista || haDati) return;
  mostraGuida();
}
