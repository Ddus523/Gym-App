/*
 * Grafici SVG minimi, disegnati a mano.
 *
 * Niente librerie: servono due forme sole (barre e spezzata) e una libreria
 * di grafici peserebbe piu' di tutto il resto del sito messo insieme.
 */

const NS = 'http://www.w3.org/2000/svg';

const nodo = (nome, attrs = {}) => {
  const n = document.createElementNS(NS, nome);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

/**
 * Spezzata con punti, per una grandezza che evolve nel tempo.
 *
 * `punti`: [{ x: Date|numero, y: numero, etichetta: string }]
 * L'asse x e' proporzionale al tempo reale, non all'indice: due allenamenti a
 * un mese di distanza non devono sembrare consecutivi.
 */
export function graficoLinea(punti, { altezza = 150, unita = '' } = {}) {
  const W = 320, H = altezza;
  const padL = 34, padR = 8, padT = 12, padB = 22;

  const svg = nodo('svg', {
    viewBox: `0 0 ${W} ${H}`,
    class: 'chart',
    role: 'img',
    'aria-label': `Andamento nel tempo, ${punti.length} rilevazioni`,
  });

  if (!punti.length) return svg;

  const xs = punti.map((p) => (p.x instanceof Date ? p.x.getTime() : p.x));
  const ys = punti.map((p) => p.y);

  const xMin = Math.min(...xs), xMax = Math.max(...xs);
  const yMin = Math.min(...ys), yMax = Math.max(...ys);
  // Un po' d'aria sopra e sotto, e un minimo di ampiezza se i valori sono
  // tutti uguali (altrimenti la linea finirebbe schiacciata sul bordo).
  const ampiezza = Math.max(yMax - yMin, Math.max(yMax * 0.1, 1));
  const yBasso = yMin - ampiezza * 0.15;
  const yAlto = yMax + ampiezza * 0.15;

  const px = (v) => (xMax === xMin
    ? padL + (W - padL - padR) / 2
    : padL + ((v - xMin) / (xMax - xMin)) * (W - padL - padR));
  const py = (v) => padT + (1 - (v - yBasso) / (yAlto - yBasso)) * (H - padT - padB);

  // Griglia orizzontale con tre riferimenti.
  for (const frazione of [0, 0.5, 1]) {
    const valore = yMin + (yMax - yMin) * frazione;
    const y = py(valore);
    svg.append(nodo('line', { x1: padL, x2: W - padR, y1: y, y2: y, class: 'grid-line' }));
    const t = nodo('text', { x: padL - 5, y: y + 3, 'text-anchor': 'end', class: 'lbl' });
    t.textContent = Math.round(valore) + unita;
    svg.append(t);
  }

  const coordinate = punti.map((p, i) => [px(xs[i]), py(ys[i])]);

  // Area sfumata sotto la linea: aiuta a leggere la direzione a colpo d'occhio.
  const area = nodo('path', {
    d: `M ${coordinate[0][0]} ${H - padB} `
      + coordinate.map(([x, y]) => `L ${x} ${y}`).join(' ')
      + ` L ${coordinate[coordinate.length - 1][0]} ${H - padB} Z`,
    class: 'chart__area',
  });
  svg.append(area);

  svg.append(nodo('path', {
    d: 'M ' + coordinate.map(([x, y]) => `${x} ${y}`).join(' L '),
    class: 'chart__line',
  }));

  coordinate.forEach(([x, y], i) => {
    const c = nodo('circle', { cx: x, cy: y, r: 3.2, class: 'chart__dot' });
    const titolo = nodo('title');
    titolo.textContent = punti[i].etichetta || `${punti[i].y}${unita}`;
    c.append(titolo);
    svg.append(c);
  });

  // Solo prima e ultima data: con molti punti le etichette si accavallano.
  const dataTesto = (v) => new Date(v).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
  const primo = nodo('text', { x: padL, y: H - 6, 'text-anchor': 'start', class: 'lbl' });
  primo.textContent = dataTesto(xMin);
  svg.append(primo);
  if (punti.length > 1) {
    const ultimo = nodo('text', { x: W - padR, y: H - 6, 'text-anchor': 'end', class: 'lbl' });
    ultimo.textContent = dataTesto(xMax);
    svg.append(ultimo);
  }

  return svg;
}
