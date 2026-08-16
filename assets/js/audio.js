/*
 * Suoni del timer di recupero.
 *
 * I bip sono sintetizzati con Web Audio invece di caricare file audio: non
 * aggiungono un byte al sito, funzionano offline e non hanno latenza di
 * caricamento al primo utilizzo.
 *
 * Vincoli su iPhone, entrambi di sistema e non aggirabili dal codice:
 *   - l'AudioContext nasce "sospeso" e si sblocca solo dentro un gesto
 *     dell'utente. Per questo `preparaSblocco()` aggancia il primo tocco.
 *   - l'interruttore fisico del silenzioso zittisce comunque l'audio del web.
 *
 * Su Safari iOS `navigator.vibrate` non esiste, quindi la vibrazione non e'
 * un ripiego utilizzabile: o suona, o niente.
 */

let ctx = null;
let sbloccato = false;

function contesto() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

/**
 * Aggancia un listener "una tantum" al primo gesto dell'utente per creare e
 * sbloccare l'AudioContext. Va chiamato all'avvio: senza, il primo bip di
 * fine recupero non suonerebbe mai su iPhone.
 */
export function preparaSblocco() {
  if (sbloccato) return;
  const sblocca = () => {
    const c = contesto();
    if (!c) return;
    // Un suono di durata zero: basta a portare il contesto in stato "running".
    c.resume?.();
    const osc = c.createOscillator();
    const gain = c.createGain();
    gain.gain.value = 0;
    osc.connect(gain).connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + 0.01);
    sbloccato = true;
    rimuovi();
  };
  const rimuovi = () => {
    for (const ev of ['pointerdown', 'touchstart', 'keydown']) {
      document.removeEventListener(ev, sblocca);
    }
  };
  for (const ev of ['pointerdown', 'touchstart', 'keydown']) {
    document.addEventListener(ev, sblocca, { once: true, passive: true });
  }
}

export const disponibile = () => !!(window.AudioContext || window.webkitAudioContext);

/** Un singolo tono. `quando` e' uno scostamento in secondi da adesso. */
function tono({ freq, durata = 0.09, quando = 0, volume = 0.28, forma = 'sine' }) {
  const c = contesto();
  if (!c) return;
  if (c.state === 'suspended') c.resume?.();

  const t0 = c.currentTime + quando;
  const osc = c.createOscillator();
  const gain = c.createGain();

  osc.type = forma;
  osc.frequency.setValueAtTime(freq, t0);

  // Attacco e rilascio morbidi: un gain a gradino produce un "click" secco.
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.008);
  gain.gain.setValueAtTime(volume, t0 + durata - 0.02);
  gain.gain.linearRampToValueAtTime(0, t0 + durata);

  osc.connect(gain).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + durata + 0.02);
}

/** Bip breve del conto alla rovescia (ultimi secondi). */
export function bipConto() {
  tono({ freq: 880, durata: 0.08, volume: 0.22 });
}

/** Segnale di fine recupero: due toni, il secondo piu' alto e piu' lungo. */
export function bipFine() {
  tono({ freq: 880, durata: 0.1, volume: 0.26 });
  tono({ freq: 1320, durata: 0.34, quando: 0.13, volume: 0.3 });
}

/**
 * Anteprima nelle impostazioni.
 *
 * Riproduce la coda del recupero come suonera' davvero, ma compressa: con un
 * conto alla rovescia da 30 secondi nessuno resterebbe ad ascoltare mezzo
 * minuto di bip, quindi oltre i cinque ne fa sentire solo gli ultimi.
 */
export function provaSuono(secondi = 3) {
  const quanti = Math.min(Math.max(0, Number(secondi) || 0), 5);
  const passo = 0.45;

  for (let i = 0; i < quanti; i++) {
    tono({ freq: 880, durata: 0.08, quando: i * passo, volume: 0.22 });
  }
  const fine = quanti * passo;
  tono({ freq: 880, durata: 0.1, quando: fine, volume: 0.26 });
  tono({ freq: 1320, durata: 0.34, quando: fine + 0.13, volume: 0.3 });
}
