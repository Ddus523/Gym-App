/*
 * Installazione dell'app sul dispositivo.
 *
 * Palestra e' un sito, ma aggiunta alla schermata Home diventa a tutti gli
 * effetti un'app: si apre a schermo intero senza la barra del browser, ha la
 * sua icona, e funziona anche senza rete. Il guadagno vero, pero', e' un
 * altro: i dati stanno in localStorage, e i browser sono molto piu' restii a
 * cancellare quelli di un sito INSTALLATO che quelli di una scheda qualsiasi.
 *
 * Il modo di installarla cambia da browser a browser, e su iPhone e' una cosa
 * sola con una regola sola: solo Safari. Per questo qui dentro ci sono due
 * strade — il pulsante vero dove il browser lo permette, le istruzioni
 * scritte dove non lo permette.
 */

/* --- Il pulsante vero, dove esiste ----------------------------------------- */

/*
 * Chrome, Edge, Brave e Opera (desktop e Android) lanciano un evento poco
 * prima di poter installare. Va intercettato SUBITO e messo da parte: se non
 * lo si trattiene, il browser lo consuma e il pulsante non si puo' piu'
 * mostrare fino al prossimo caricamento.
 */
let invito = null;
const ascoltatori = new Set();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    invito = e;
    ascoltatori.forEach((fn) => fn(true));
  });
  window.addEventListener('appinstalled', () => {
    invito = null;
    ascoltatori.forEach((fn) => fn(false));
  });
}

/** Vero se il browser puo' installare l'app con un pulsante. */
export const puoInstallare = () => !!invito;

/** Avvisa quando la disponibilita' cambia: l'evento puo' arrivare tardi. */
export function osservaInstallabilita(fn) {
  ascoltatori.add(fn);
  return () => ascoltatori.delete(fn);
}

/**
 * Chiede al browser di installare. Ritorna true se l'utente ha accettato.
 * L'invito e' usa e getta: dopo va buttato via, anche se rifiutato.
 */
export async function installa() {
  if (!invito) return false;
  const e = invito;
  invito = null;
  ascoltatori.forEach((fn) => fn(false));
  try {
    e.prompt();
    const esito = await e.userChoice;
    return esito?.outcome === 'accepted';
  } catch {
    return false;
  }
}

/* --- Riconoscimento della situazione --------------------------------------- */

/** Vero se l'app e' gia' aperta come app installata e non come scheda. */
export function giaInstallata() {
  if (typeof window === 'undefined') return false;
  // `standalone` e' la versione di Safari su iOS, che non conosce display-mode.
  if (window.navigator.standalone === true) return true;
  return window.matchMedia?.('(display-mode: standalone)').matches === true
    || window.matchMedia?.('(display-mode: window-controls-overlay)').matches === true;
}

const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent);

/**
 * Che dispositivo e che browser, per mostrare le istruzioni giuste per primo.
 *
 * Il riconoscimento da user agent e' notoriamente inaffidabile, quindi non
 * decide nulla di importante: serve solo a mettere in cima le istruzioni piu'
 * probabili. Tutte le altre restano visibili sotto.
 */
export function situazione() {
  const s = ua();
  // Su iPad recente Safari si dichiara desktop: il tocco lo smaschera.
  const iOS = /iPad|iPhone|iPod/.test(s)
    || (/Macintosh/.test(s) && typeof document !== 'undefined' && 'ontouchend' in document);
  const android = /Android/.test(s);

  let browser = 'altro';
  if (/EdgA?\//.test(s)) browser = 'edge';
  else if (/Brave\//.test(s) || (typeof navigator !== 'undefined' && navigator.brave)) browser = 'brave';
  else if (/OPR\/|Opera/.test(s)) browser = 'opera';
  else if (/Firefox\/|FxiOS/.test(s)) browser = 'firefox';
  else if (/CriOS|Chrome\//.test(s)) browser = 'chrome';
  else if (/Safari\//.test(s)) browser = 'safari';

  return {
    iOS,
    android,
    desktop: !iOS && !android,
    browser,
    // Su iPhone e iPad solo Safari installa davvero: e' una regola del
    // sistema, non una mancanza degli altri browser.
    soloSafari: iOS && browser !== 'safari',
  };
}

/* --- Istruzioni ------------------------------------------------------------ */

/**
 * Le istruzioni per ogni combinazione. `chiave` serve a ordinarle mettendo
 * in cima quella che con ogni probabilita' riguarda chi sta leggendo.
 */
export const ISTRUZIONI = [
  {
    chiave: 'ios-safari',
    nome: 'iPhone e iPad — Safari',
    passi: [
      'Apri il sito in Safari (non in un altro browser).',
      'Tocca il pulsante Condividi, il quadrato con la freccia verso l’alto.',
      'Scorri l’elenco e tocca «Aggiungi a Home».',
      'Conferma con «Aggiungi» in alto a destra.',
    ],
    nota: 'Su iPhone e iPad è l’unico modo: il sistema permette di installare '
      + 'un sito come app soltanto a Safari. Gli altri browser possono creare '
      + 'un collegamento, ma si riapre dentro il browser.',
  },
  {
    chiave: 'android-chrome',
    nome: 'Android — Chrome, Brave, Edge, Opera',
    passi: [
      'Tocca il menu con i tre puntini, in alto a destra.',
      'Scegli «Installa app», oppure «Aggiungi a schermata Home».',
      'Conferma con «Installa».',
    ],
    nota: 'Se compare il pulsante «Installa l’app» qui sopra, fa la stessa cosa in un tocco.',
  },
  {
    chiave: 'android-firefox',
    nome: 'Android — Firefox',
    passi: [
      'Tocca il menu con i tre puntini.',
      'Scegli «Aggiungi a schermata Home».',
      'Conferma.',
    ],
  },
  {
    chiave: 'desktop-chrome',
    nome: 'Computer — Chrome, Brave, Edge, Opera',
    passi: [
      'Guarda in fondo alla barra degli indirizzi: c’è un’icona a forma di schermo con una freccia.',
      'Cliccala e conferma «Installa».',
      'In alternativa, dal menu ⋮ cerca la voce «Installa Palestra».',
    ],
    nota: 'L’app si apre in una finestra sua, senza barra degli indirizzi, e compare fra i programmi.',
  },
  {
    chiave: 'desktop-safari',
    nome: 'Mac — Safari',
    passi: [
      'Dal menu in alto scegli File.',
      'Clicca «Aggiungi al Dock».',
      'Conferma il nome e clicca «Aggiungi».',
    ],
    nota: 'Serve macOS Sonoma o più recente. Sulle versioni precedenti Safari non lo permette.',
  },
  {
    chiave: 'desktop-firefox',
    nome: 'Computer — Firefox',
    passi: [
      'Firefox su computer non può installare i siti come app.',
      'Puoi aggiungere il sito ai segnalibri e tenerlo aperto in una scheda.',
      'Se ti serve l’app vera, usa Chrome, Brave, Edge o Safari.',
    ],
    nota: 'Non è un limite di questo sito: Firefox su desktop ha tolto quella funzione.',
  },
];

/** Le istruzioni con quella più probabile in cima. */
export function istruzioniOrdinate() {
  const s = situazione();
  let prima = 'desktop-chrome';
  if (s.iOS) prima = 'ios-safari';
  else if (s.android) prima = s.browser === 'firefox' ? 'android-firefox' : 'android-chrome';
  else if (s.browser === 'safari') prima = 'desktop-safari';
  else if (s.browser === 'firefox') prima = 'desktop-firefox';

  return [...ISTRUZIONI].sort((a, b) =>
    (a.chiave === prima ? -1 : 0) - (b.chiave === prima ? -1 : 0));
}
