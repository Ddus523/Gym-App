/*
 * Schermo sempre acceso durante l'allenamento.
 *
 * Fra una serie e l'altra passano minuti: senza questo il telefono si blocca
 * e al ritorno devi sbloccarlo e ritrovare il segno. Safari lo supporta da
 * iOS 16.4, Chrome da tempo; dove non c'e' non succede niente di male, si
 * torna semplicemente al comportamento di prima.
 *
 * Il blocco viene RILASCIATO dal sistema ogni volta che la pagina finisce in
 * secondo piano, e non torna da solo: per questo c'e' l'ascoltatore su
 * visibilitychange, che lo riprende quando torni sull'app.
 */

let sentinella = null;   // WakeLockSentinel attivo, se c'e'
let voluto = false;      // se l'app *vorrebbe* lo schermo acceso adesso
let ascolta = false;

export const disponibile = () => 'wakeLock' in navigator;

/** Vero se in questo momento il blocco e' davvero attivo. */
export const attivo = () => !!sentinella && !sentinella.released;

async function prendi() {
  if (!voluto || !disponibile() || attivo()) return;
  if (document.visibilityState !== 'visible') return;
  try {
    sentinella = await navigator.wakeLock.request('screen');
    // Il sistema puo' rilasciarlo per conto suo (batteria scarica, per
    // esempio): azzero il riferimento cosi' il prossimo tentativo riprova.
    sentinella.addEventListener('release', () => { sentinella = null; });
  } catch {
    // Rifiutato: succede se la batteria e' quasi finita, o se la pagina non
    // e' in primo piano. Non e' un errore da mostrare a nessuno.
    sentinella = null;
  }
}

function alRitorno() {
  if (document.visibilityState === 'visible') prendi();
}

/** Chiede di tenere lo schermo acceso. Ripetibile senza danni. */
export function attiva() {
  voluto = true;
  if (!ascolta) {
    document.addEventListener('visibilitychange', alRitorno);
    ascolta = true;
  }
  prendi();
}

/** Lascia che lo schermo si spenga di nuovo. Ripetibile senza danni. */
export function disattiva() {
  voluto = false;
  if (ascolta) {
    document.removeEventListener('visibilitychange', alRitorno);
    ascolta = false;
  }
  const s = sentinella;
  sentinella = null;
  s?.release?.().catch(() => {});
}
