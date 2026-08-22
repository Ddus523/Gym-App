/*
 * Banner degli aggiornamenti.
 *
 * Il service worker non prende il controllo da solo: quando arriva una
 * versione nuova resta in attesa e qui compare un banner. Subentrare di
 * nascosto mentre l'utente sta registrando una serie gli cambierebbe i file
 * sotto i piedi, e soprattutto non gli lascerebbe modo di esportare un
 * backup prima.
 *
 * Sui dati: schede e allenamenti vivono in localStorage, che con la cache
 * del sito non c'entra niente. Nessuna delle operazioni qui dentro li tocca
 * — nemmeno "Forza aggiornamento completo", che svuota solo la CacheStorage.
 * L'invito al backup e' comunque in evidenza: se poi si passa alla pulizia
 * manuale dal browser, quella si' che puo' portarsi via tutto.
 */

import { el, icon, toast, bloccaScorrimento, sbloccaScorrimento } from './ui.js';
import * as store from './store.js';
import { VERSIONE, NOVITA, novitaDi } from './changelog.js';

let bannerAperto = false;

/* --- Aggancio al service worker -------------------------------------------- */

export function osservaAggiornamenti() {
  if (!('serviceWorker' in navigator)) return;
  if (!location.protocol.startsWith('http')) return;

  // Un solo ascoltatore, registrato subito: quando la versione nuova prende
  // il controllo la pagina si ricarica. Il flag evita ricariche doppie.
  let ricaricando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (ricaricando) return;
    ricaricando = true;
    window.location.reload();
  });

  // ATTENZIONE, qui c'era un baco che e' costato tre versioni di banner mai
  // comparsi: la registrazione stava dentro un ascoltatore su 'load'. Ma
  // osservaAggiornamenti() viene chiamata in fondo all'avvio, dopo aver
  // atteso il catalogo e il primo disegno — quando 'load' e' scoccato da un
  // pezzo. Un ascoltatore aggiunto dopo che l'evento e' passato non parte
  // mai, quindi register() non veniva mai chiamata e nessuno controllava se
  // ci fosse una versione in attesa.
  //
  // Il sito si aggiornava lo stesso, perche' il service worker gia'
  // installato serve i file dalla rete prima che dalla cache: cambiava il
  // contenuto senza che nessuno lo annunciasse.
  //
  // Adesso si parte subito, e se per qualche motivo siamo ancora in
  // caricamento si aspetta 'load' davvero.
  const appena = (fn) => {
    if (document.readyState === 'complete') fn();
    else window.addEventListener('load', fn, { once: true });
  };

  appena(async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js');

      // Un controllo esplicito subito dopo la registrazione. Il browser ne
      // fa uno per conto suo, ma con tempi che non decidiamo noi: sull'app
      // aggiunta alla schermata Home puo' passare piu' di un giorno.
      reg.update().catch(() => {});

      // Caso 1: l'aggiornamento era gia' pronto da una visita precedente.
      if (reg.waiting && navigator.serviceWorker.controller) {
        mostraBanner(reg.waiting);
      }

      // Caso 2: arriva mentre l'app e' aperta.
      reg.addEventListener('updatefound', () => {
        const nuovo = reg.installing;
        nuovo?.addEventListener('statechange', () => {
          if (nuovo.state === 'installed' && navigator.serviceWorker.controller) {
            mostraBanner(nuovo);
          }
        });
      });

      // Ricontrolla quando si torna sull'app. Serve soprattutto alla versione
      // aggiunta alla schermata Home, che resta aperta per giorni senza mai
      // essere ricaricata davvero.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    } catch {
      // In locale su file:// la registrazione non riesce: e' normale.
    }
  });
}

/* --- Banner ---------------------------------------------------------------- */

/**
 * Mostra il banner. `nuovoWorker` puo' essere null: in quel caso "Aggiorna
 * ora" si limita a ricaricare, che e' la cosa giusta quando il service
 * worker non e' disponibile.
 */
export function mostraBanner(nuovoWorker) {
  if (bannerAperto) return;
  bannerAperto = true;

  const chiudi = () => {
    banner.remove();
    bannerAperto = false;
    document.body.classList.remove('con-banner');
    document.body.style.removeProperty('--banner-h');
  };

  const aggiorna = el('button', { class: 'btn btn--primary btn--sm' }, ['Aggiorna ora']);
  aggiorna.addEventListener('click', () => {
    aggiorna.disabled = true;
    aggiorna.textContent = 'Aggiornamento…';
    // Chiede alla versione in attesa di subentrare: al cambio di controllo
    // l'ascoltatore globale ricarica.
    nuovoWorker?.postMessage('skipWaiting');
    // Rete di sicurezza: se il cambio di controllo non arriva, ricarico lo
    // stesso. Meglio una ricarica in piu' di un pulsante che sembra morto.
    setTimeout(() => window.location.reload(), 2500);
  });

  const banner = el('div', { class: 'update-banner', role: 'status' }, [
    el('div', { class: 'update-banner__testo' }, [
      el('b', { text: 'Nuova versione disponibile' }),
      el('span', { text: 'Prima di aggiornare conviene esportare un backup.' }),
    ]),
    el('div', { class: 'update-banner__azioni' }, [
      el('button', {
        class: 'btn btn--sm',
        'on:click': () => {
          try {
            store.scaricaBackup();
            toast('Backup scaricato', 'ok');
          } catch (err) {
            toast(err.message || 'Backup non riuscito', 'err');
          }
        },
      }, [icon('down', 15), 'Backup']),
      aggiorna,
      el('button', {
        class: 'update-banner__x', type: 'button', 'aria-label': 'Chiudi',
        'on:click': chiudi,
      }, [icon('close', 16)]),
    ]),
    el('button', {
      class: 'update-banner__aiuto', type: 'button',
      text: 'Problemi con l\'aggiornamento?',
      'on:click': mostraAiuto,
    }),
  ]);

  document.body.append(banner);

  // Il banner e' fisso in alto: senza compensare, coprirebbe il titolo della
  // pagina. Misuro l'altezza vera invece di indovinarla, perche' cambia col
  // testo che va a capo sugli schermi stretti.
  const compensa = () => {
    document.body.style.setProperty('--banner-h', `${banner.offsetHeight}px`);
  };
  compensa();
  document.body.classList.add('con-banner');
  new ResizeObserver(compensa).observe(banner);
}

/* --- Aiuto e pulizia forzata ----------------------------------------------- */

function mostraAiuto() {
  const overlay = el('div', { class: 'update-overlay' });
  const chiudi = () => { overlay.remove(); sbloccaScorrimento(); };

  const forza = el('button', { class: 'btn btn--primary btn--block' },
    ['Forza aggiornamento completo']);

  forza.addEventListener('click', async () => {
    forza.disabled = true;
    forza.textContent = 'Pulizia in corso…';
    try {
      // 1. Via i service worker registrati: al ricaricamento se ne installa
      //    uno nuovo partendo da zero.
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      // 2. Svuota SOLO la CacheStorage, cioe' i file del sito. localStorage,
      //    dove stanno schede e allenamenti, non viene toccato.
      if ('caches' in window) {
        const chiavi = await caches.keys();
        await Promise.all(chiavi.map((k) => caches.delete(k)));
      }
    } catch {
      // Anche se la pulizia fallisce a meta', ricaricare aiuta comunque.
    }
    // Query unica: costringe il browser a riscaricare l'HTML invece di
    // ripescarlo dalla propria cache interna, che non e' la CacheStorage.
    const url = new URL(window.location.href);
    url.searchParams.set('agg', Date.now().toString(36));
    window.location.replace(url.toString());
  });

  overlay.append(
    el('div', { class: 'update-modal' }, [
      el('h2', { text: 'Di solito basta «Aggiorna ora»' }),
      el('p', { class: 'muted' }, [
        'I tuoi dati — schede, allenamenti, statistiche — ',
        el('b', { text: 'non c\'entrano con l\'aggiornamento' }),
        ' e restano al loro posto: sono salvati separatamente dalla cache del sito.',
      ]),
      el('p', { class: 'muted' }, [
        'Se dopo «Aggiorna ora» il sito resta su una versione vecchia, usa il ',
        'pulsante qui sotto: svuota la cache e riscarica tutto da zero, ',
        el('b', { text: 'senza toccare i tuoi dati' }),
        '.',
      ]),
      forza,
      el('button', {
        class: 'btn btn--ghost btn--block', style: 'margin-top:10px',
        text: 'Chiudi', 'on:click': chiudi,
      }),
      el('p', { class: 'faint', style: 'margin:16px 0 0;font-size:12.5px' }, [
        'Se anche così non bastasse e dovessi svuotare la cache a mano dalle ',
        'impostazioni del browser, ',
        el('b', { text: 'esporta prima un backup' }),
        ': quella procedura può cancellare anche i dati salvati.',
      ]),
      el('details', { class: 'altro' }, [
        el('summary', { text: 'Svuotare la cache manualmente' }),
        el('div', { class: 'guide' }, [
          guida('Safari (iPhone)', [
            'Impostazioni → Safari',
            'Avanzate → Dati dei siti web',
            'Cerca il sito e tocca Elimina',
            'Riapri la pagina',
          ]),
          guida('Safari (Mac)', [
            'Safari → Impostazioni → Avanzate',
            'Gestisci dati siti web…',
            'Cerca il sito e clicca Rimuovi',
            'Ricarica la pagina',
          ]),
          guida('Chrome / Edge', [
            'Menu ⋮ → Altri strumenti → Cancella dati di navigazione',
            'Spunta «Immagini e file memorizzati nella cache»',
            'Cancella dati',
            'Ricarica la pagina',
          ]),
        ]),
      ]),
    ]),
  );

  overlay.addEventListener('click', (e) => { if (e.target === overlay) chiudi(); });
  document.body.append(overlay);
  bloccaScorrimento();
}

const guida = (nome, passi) => el('div', { class: 'guide__box' }, [
  el('h4', { text: nome }),
  el('ol', {}, passi.map((p) => el('li', { text: p }))),
]);

/* --- Riquadro delle novita' ------------------------------------------------ */

const CHIAVE_VISTA = 'palestra.versioneVista';

/**
 * Mostra le novita' una volta sola, quando la versione cambia.
 *
 * Al primissimo avvio non mostra niente: chi apre l'app per la prima volta
 * non ha bisogno di sapere cosa e' cambiato rispetto a un passato che non ha
 * vissuto. Segna solo la versione come vista.
 */
export function mostraNovitaSeNuove() {
  let vista = null;
  try { vista = localStorage.getItem(CHIAVE_VISTA); } catch { return; }

  if (vista === VERSIONE) return;
  try { localStorage.setItem(CHIAVE_VISTA, VERSIONE); } catch { /* niente */ }
  if (!vista) return;   // prima installazione

  mostraNovita(novitaDi(VERSIONE));
}

/** Riquadro con le novita' di una versione. */
export function mostraNovita(voce) {
  const overlay = el('div', { class: 'update-overlay' });
  const chiudi = () => { overlay.remove(); sbloccaScorrimento(); };

  overlay.append(
    el('div', { class: 'update-modal' }, [
      el('p', { class: 'eyebrow', text: `Versione ${voce.versione}` }),
      el('h2', { text: voce.titolo }),
      el('ul', { class: 'novita' }, voce.voci.map((t) => el('li', { text: t }))),
      el('button', {
        class: 'btn btn--primary btn--block', text: 'Ho capito', 'on:click': chiudi,
      }),
      el('button', {
        class: 'btn btn--ghost btn--block', style: 'margin-top:10px',
        text: 'Vedi le versioni precedenti',
        'on:click': () => { chiudi(); mostraStorico(); },
      }),
    ]),
  );
  overlay.addEventListener('click', (e) => { if (e.target === overlay) chiudi(); });
  document.body.append(overlay);
  bloccaScorrimento();
}

/** Elenco completo, per chi vuole ripercorrere cosa e' cambiato nel tempo. */
export function mostraStorico() {
  const overlay = el('div', { class: 'update-overlay' });
  const chiudi = () => { overlay.remove(); sbloccaScorrimento(); };

  overlay.append(
    el('div', { class: 'update-modal' }, [
      el('h2', { text: 'Cosa è cambiato' }),
      ...NOVITA.map((n) => el('div', { class: 'novita-blocco' }, [
        el('p', { class: 'eyebrow', text: `${n.versione} · ${n.titolo}` }),
        el('ul', { class: 'novita' }, n.voci.map((t) => el('li', { text: t }))),
      ])),
      el('button', {
        class: 'btn btn--primary btn--block', text: 'Chiudi', 'on:click': chiudi,
      }),
    ]),
  );
  overlay.addEventListener('click', (e) => { if (e.target === overlay) chiudi(); });
  document.body.append(overlay);
  bloccaScorrimento();
}

/* --- Uso manuale dalle impostazioni ---------------------------------------- */

export const apriAiutoAggiornamento = mostraAiuto;
