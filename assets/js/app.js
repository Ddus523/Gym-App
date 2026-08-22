/*
 * Avvio e navigazione.
 *
 * Router a hash (#/…) invece che History API: su GitHub Pages non c'e' modo
 * di configurare un fallback lato server, quindi con i path veri un refresh
 * su /schede darebbe 404. Con l'hash il sito resta un file statico solo.
 */

import { el, toast } from './ui.js';
import * as data from './data.js';
import * as store from './store.js';
import * as audio from './audio.js';
import { osservaAggiornamenti, mostraNovitaSeNuove } from './update.js';
import { mostraGuidaSePrimaVolta } from './guida.js';
import { promemoriaPeso } from './views/corpo.js';
import { renderCatalog, renderExercise } from './views/catalog.js';
import { renderRoutines, renderRoutine } from './views/routines.js';
import { renderSession, setRerender } from './views/session.js';
import { renderHistory, renderSessionDetail } from './views/history.js';
import { renderStats } from './views/stats.js';
import { renderSettings } from './views/settings.js';
import { renderAllenatore } from './views/allenatore.js';

const vista = document.getElementById('view');
const boot = document.getElementById('boot');
const tabbar = document.querySelector('.tabbar');
const topbar = document.querySelector('.topbar');
const resume = document.querySelector('.topbar__resume');

let cleanup = null;   // funzione di smontaggio restituita dalla vista corrente

/* --- Tabella delle rotte -------------------------------------------------- */

const rotte = [
  { re: /^\/esercizi$/,          tab: 'esercizi',    run: (r) => renderCatalog(r) },
  { re: /^\/esercizi\/(.+)$/,    tab: 'esercizi',    run: (r, m) => renderExercise(r, m[1]) },
  { re: /^\/schede$/,            tab: 'schede',      run: (r) => renderRoutines(r) },
  { re: /^\/schede\/(.+)$/,      tab: 'schede',      run: (r, m) => renderRoutine(r, m[1]) },
  { re: /^\/allena$/,            tab: 'allena',      run: (r) => renderSession(r) },
  { re: /^\/diario$/,            tab: 'diario',      run: (r) => renderHistory(r) },
  { re: /^\/diario\/(.+)$/,      tab: 'diario',      run: (r, m) => renderSessionDetail(r, m[1]) },
  { re: /^\/statistiche$/,       tab: 'statistiche', run: (r) => renderStats(r) },
  { re: /^\/impostazioni$/,      tab: '',            run: (r) => renderSettings(r) },
  { re: /^\/atleti$/,            tab: '',            run: (r) => renderAllenatore(r) },
];

function percorsoCorrente() {
  const h = location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : '/esercizi';
}

async function naviga() {
  cleanup?.();
  cleanup = null;

  const percorso = percorsoCorrente();
  const rotta = rotte.find((x) => x.re.test(percorso));

  vista.replaceChildren();

  if (!rotta) {
    vista.append(
      el('div', { class: 'page-head' }, [
        el('h1', { text: 'Pagina non trovata' }),
        el('p', { text: percorso }),
      ]),
      el('a', { class: 'btn btn--primary', href: '#/esercizi', text: 'Torna agli esercizi' }),
    );
    evidenziaTab('');
    return;
  }

  evidenziaTab(rotta.tab);

  try {
    const risultato = await rotta.run(vista, percorso.match(rotta.re));
    if (typeof risultato === 'function') cleanup = risultato;
  } catch (err) {
    console.error(err);
    vista.replaceChildren(
      el('div', { class: 'page-head' }, [
        el('h1', { text: 'Qualcosa è andato storto' }),
        el('p', { text: err.message || 'Errore imprevisto.' }),
      ]),
      el('a', { class: 'btn btn--primary', href: '#/esercizi', text: 'Torna agli esercizi' }),
    );
  }

  aggiornaBadgeSessione();

  // Un cambio di rotta riporta in cima. Unica eccezione: la griglia del
  // catalogo, che ripristina da sola la posizione da cui eri partito.
  if (percorso !== '/esercizi') window.scrollTo(0, 0);
}

function evidenziaTab(nome) {
  for (const a of tabbar.querySelectorAll('a')) {
    a.classList.toggle('is-active', a.dataset.tab === nome);
  }
}

function aggiornaBadgeSessione() {
  const attiva = store.getActive();
  const suPaginaAllena = percorsoCorrente() === '/allena';
  resume.hidden = !attiva || suPaginaAllena;

  // Il collegamento agli atleti compare solo con la modalita' allenatore
  // accesa: per tutti gli altri non deve esistere niente in piu'.
  const atleti = document.querySelector('.topbar__atleti');
  if (atleti) atleti.hidden = store.getSettings().modalitaPT !== true;
}

/* --- Avvio ---------------------------------------------------------------- */

async function avvia() {
  try {
    await data.loadIndex();
    // Gli esercizi creati dall'utente entrano nella stessa lista del
    // catalogo, altrimenti resterebbero fuori da ricerca e filtri.
    data.impostaPersonalizzati(store.getCustomExercises());
    store.subscribe((st) => data.impostaPersonalizzati(st.customExercises));

    // v7: adesso il catalogo sa dire da solo cosa e' a corpo libero e cosa si
    // fa un lato per volta. Le schede create prima non lo sapevano, quindi
    // vengono allineate qui — una volta sola, e solo ora che il catalogo e'
    // caricato: prima non avrebbe saputo rispondere.
    store.allineaModalita();
  } catch (err) {
    boot.replaceChildren(
      el('p', { class: 'boot__text', style: 'max-width:34ch;text-align:center;line-height:1.6' }, [
        'Non riesco a caricare il catalogo esercizi. ',
        'Se hai aperto il file con un doppio clic, serve un server locale: ',
        el('code', { text: 'python3 -m http.server' }),
      ]),
    );
    console.error(err);
    return;
  }

  setRerender(naviga);

  // Su iPhone l'audio si attiva solo dentro un gesto dell'utente: aggancio
  // il primo tocco, altrimenti il bip di fine recupero non suonerebbe mai.
  audio.preparaSblocco();

  // Si apre su Allena e non piu' sul catalogo: chi si allena con una scheda
  // ha bisogno del catalogo di rado, e della domanda "cosa tocca oggi" ogni volta.
  if (!location.hash) location.hash = '#/allena';

  window.addEventListener('hashchange', naviga);
  store.subscribe(aggiornaBadgeSessione);

  await naviga();

  boot.classList.add('is-gone');
  setTimeout(() => boot.remove(), 350);
  topbar.hidden = false;
  vista.hidden = false;
  tabbar.hidden = false;

  data.prefetchDetails();

  // Registra il service worker e sorveglia le versioni nuove: se ne arriva
  // una, compare il banner con l'invito al backup.
  osservaAggiornamenti();

  // Se la versione e' cambiata dall'ultima visita, il riepilogo delle
  // novita' compare una volta sola.
  // La guida ha la precedenza sul riepilogo delle novita': chi arriva la
  // prima volta non ha novita' da leggere, ha un'app da capire.
  const st = store.getState();
  const haDati = st.routines.length > 0 || st.sessions.length > 0;
  if (!haDati) {
    mostraGuidaSePrimaVolta(haDati);
    return;
  }
  mostraNovitaSeNuove();

  // Il promemoria della pesata non deve mai accavallarsi al riquadro delle
  // novita': se c'e' quello, aspetta il prossimo avvio.
  if (!document.querySelector('.update-overlay')) promemoriaPeso();
}

// Se l'utente chiude la pagina con un allenamento aperto, avvisalo: i dati
// sono gia' salvati, ma senza avviso sembra di aver perso tutto.
window.addEventListener('beforeunload', (e) => {
  if (store.getActive()) {
    e.preventDefault();
    e.returnValue = '';
  }
});

avvia();
