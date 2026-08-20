/*
 * Riordino per trascinamento, pensato prima per il dito.
 *
 * Perche' non il drag-and-drop nativo del web: su iOS Safari non esiste.
 * Un'app che si riordina col mouse e non fa niente sul telefono sarebbe
 * inutile proprio dove serve. Qui si usano i Pointer Events, che trattano
 * dito e mouse allo stesso modo.
 *
 * Il problema vero sul telefono e' che trascinare e scorrere la pagina sono
 * lo stesso gesto. Si risolve su due fronti:
 *
 *   MANIGLIA          una zona dedicata con `touch-action: none`: da li' il
 *                     dito trascina e la pagina non scorre. Il resto della
 *                     riga resta toccabile e scorrevole.
 *
 *   PRESSIONE LUNGA   su tutta la riga: si aspetta che il dito stia fermo
 *                     per mezzo secondo. Se nel frattempo si muove, era uno
 *                     scorrimento e si lascia perdere. Una volta partito il
 *                     trascinamento si blocca lo scorrimento con
 *                     preventDefault su touchmove.
 */

/**
 * La cattura del puntatore e' un miglioramento, non un requisito: gli eventi
 * li ascoltiamo comunque sul documento. Puo' pero' lanciare un'eccezione se
 * il puntatore non e' piu' attivo — capita quando il gesto viene interrotto
 * prima che scatti la pressione lunga — e senza questa protezione
 * l'eccezione interromperebbe l'attivazione lasciando il trascinamento
 * morto sul nascere.
 */
function catturaPuntatore(elemento, pointerId) {
  try { elemento.setPointerCapture?.(pointerId); } catch { /* pazienza */ }
}

const SOGLIA_MOVIMENTO = 8;     // px oltre i quali la pressione lunga e' scorrimento
const ATTESA_PRESSIONE = 450;   // ms di dito fermo per far partire il trascinamento
const BORDO_SCORRIMENTO = 70;   // px dal bordo entro cui la pagina scorre da sola
const VELOCITA_SCORRIMENTO = 12;

/**
 * Rende ordinabile una lista.
 *
 * @param contenitore  elemento che contiene le righe
 * @param selettore    selettore CSS delle righe trascinabili
 * @param onRiordina   (da, a) => void, chiamato al rilascio se l'ordine cambia
 * @returns funzione di smontaggio
 */
export function rendiOrdinabile(contenitore, { selettore, onRiordina }) {
  let riga = null;          // la riga che si sta trascinando
  let righe = [];           // tutte le righe, all'inizio del trascinamento
  let indicePartenza = 0;
  let puntatoreY0 = 0;      // dove stava il dito quando e' partito
  let dy = 0;               // di quanto si e' spostato da allora
  let ultimoY = 0;
  let timerPressione = null;
  let partenza = null;      // { x, y } del pointerdown
  let attivo = false;
  let scorrimento = null;

  const bloccaScorrimento = (e) => { if (attivo) e.preventDefault(); };

  // Gli ascoltatori sul documento vivono solo per la durata del gesto: la
  // vista si ridisegna a ogni riordino, e lasciarli attaccati per sempre ne
  // accumulerebbe una copia a ogni ridisegno.
  function attaccaGesto() {
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', concludi);
    document.addEventListener('pointercancel', concludi);
  }
  function staccaGesto() {
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', concludi);
    document.removeEventListener('pointercancel', concludi);
  }

  function avvia(elemento, e) {
    riga = elemento;
    righe = [...contenitore.querySelectorAll(selettore)];
    indicePartenza = righe.indexOf(riga);
    if (indicePartenza < 0) return;

    const r = riga.getBoundingClientRect();
    // Si tiene solo la distanza percorsa dal dito: la posizione assoluta si
    // ricava da quella. Misurare ogni volta il rettangolo dell'elemento
    // sarebbe sbagliato, perche' quel rettangolo comprende gia' lo
    // spostamento applicato e il valore si sommerebbe a se stesso.
    puntatoreY0 = e.clientY;
    dy = 0;
    ultimoY = e.clientY;
    attivo = true;
    void r;

    riga.classList.add('dnd-attiva');
    document.body.classList.add('dnd-in-corso');
    riga.style.height = `${r.height}px`;

    // Da qui in poi il dito non deve piu' scorrere la pagina.
    document.addEventListener('touchmove', bloccaScorrimento, { passive: false });
    navigator.vibrate?.(15);
    muovi(e.clientY);
  }

  function muovi(clientY) {
    if (!riga) return;
    dy = clientY - puntatoreY0;
    riga.style.transform = `translateY(${dy}px)`;

    // Chi sta sotto il dito? Se e' un'altra riga, ci si scambia di posto.
    for (const altra of righe) {
      if (altra === riga) continue;
      const ra = altra.getBoundingClientRect();
      if (clientY <= ra.top || clientY >= ra.bottom) continue;

      const sotto = clientY > ra.top + ra.height / 2;
      const rif = sotto ? altra.nextSibling : altra;
      if (rif === riga) break;

      const primaDi = riga.getBoundingClientRect().top;
      contenitore.insertBefore(riga, rif);
      // Cambiando posto nel DOM la riga salta: sposto il punto di partenza
      // della stessa quantita', cosi' sotto il dito resta dov'era.
      const dopoDi = riga.getBoundingClientRect().top;
      puntatoreY0 += dopoDi - primaDi;
      dy = clientY - puntatoreY0;
      riga.style.transform = `translateY(${dy}px)`;
      break;
    }

    // Vicino ai bordi la pagina scorre da sola, altrimenti le liste lunghe
    // sarebbero impossibili da riordinare.
    const vh = window.innerHeight;
    clearInterval(scorrimento);
    if (clientY < BORDO_SCORRIMENTO) {
      scorrimento = setInterval(() => window.scrollBy(0, -VELOCITA_SCORRIMENTO), 16);
    } else if (clientY > vh - BORDO_SCORRIMENTO) {
      scorrimento = setInterval(() => window.scrollBy(0, VELOCITA_SCORRIMENTO), 16);
    }
  }

  function concludi() {
    clearTimeout(timerPressione);
    clearInterval(scorrimento);
    document.removeEventListener('touchmove', bloccaScorrimento);
    staccaGesto();

    if (riga && attivo) {
      riga.classList.remove('dnd-attiva');
      riga.style.transform = '';
      riga.style.height = '';

      const finali = [...contenitore.querySelectorAll(selettore)];
      const indiceArrivo = finali.indexOf(riga);
      if (indiceArrivo >= 0 && indiceArrivo !== indicePartenza) {
        onRiordina?.(indicePartenza, indiceArrivo);
      }
    }

    document.body.classList.remove('dnd-in-corso');
    riga = null;
    attivo = false;
    partenza = null;
  }

  function onDown(e) {
    if (e.button != null && e.button !== 0) return;   // solo tasto sinistro
    const elemento = e.target.closest(selettore);
    if (!elemento || !contenitore.contains(elemento)) return;

    partenza = { x: e.clientX, y: e.clientY };
    attaccaGesto();
    const daManiglia = !!e.target.closest('[data-dnd-maniglia]');

    if (daManiglia) {
      // La maniglia ha touch-action:none: si parte subito.
      e.preventDefault();
      catturaPuntatore(elemento, e.pointerId);
      avvia(elemento, e);
      return;
    }

    // Altrimenti pressione lunga: si aspetta che il dito stia fermo.
    timerPressione = setTimeout(() => {
      catturaPuntatore(elemento, e.pointerId);
      avvia(elemento, e);
    }, ATTESA_PRESSIONE);
  }

  function onMove(e) {
    if (!attivo) {
      // Prima dell'attivazione un movimento significa "sto scorrendo".
      if (partenza && timerPressione) {
        const dx = Math.abs(e.clientX - partenza.x);
        const dy = Math.abs(e.clientY - partenza.y);
        if (dx > SOGLIA_MOVIMENTO || dy > SOGLIA_MOVIMENTO) {
          clearTimeout(timerPressione);
          timerPressione = null;
        }
      }
      return;
    }
    ultimoY = e.clientY;
    muovi(e.clientY);
  }

  contenitore.addEventListener('pointerdown', onDown);

  return () => {
    contenitore.removeEventListener('pointerdown', onDown);
    staccaGesto();
    clearTimeout(timerPressione);
    clearInterval(scorrimento);
  };
}

/** Maniglia standard: tre righe orizzontali. */
export function maniglia() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const y of [8, 12, 16]) {
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l.setAttribute('x1', '6'); l.setAttribute('x2', '18');
    l.setAttribute('y1', String(y)); l.setAttribute('y2', String(y));
    svg.append(l);
  }
  const b = document.createElement('span');
  b.className = 'dnd-maniglia';
  b.setAttribute('data-dnd-maniglia', '');
  b.setAttribute('aria-label', 'Trascina per riordinare');
  b.append(svg);
  return b;
}
