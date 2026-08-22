/* Helper di interfaccia: costruzione DOM, modali, toast, formattazione. */

/** Crea un elemento. `attrs` accetta anche `class`, `html`, `on:<evento>`. */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k.startsWith('on:')) node.addEventListener(k.slice(3), v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return node;
}

/** Icona SVG inline dal set interno. */
export function icon(name, size = 20) {
  const paths = {
    back:    'M15 18l-6-6 6-6',
    chev:    'M9 18l6-6-6-6',
    search:  'M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16zM21 21l-4.35-4.35',
    close:   'M18 6L6 18M6 6l12 12',
    check:   'M20 6L9 17l-5-5',
    plus:    'M12 5v14M5 12h14',
    trash:   'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6',
    play:    'M6 4l14 8-14 8z',
    edit:    'M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z',
    dumbbell:'M2 12h2m16 0h2M6 8v8m12-8v8M9 6.5v11h6v-11z',
    book:    'M4 5h16v15l-4-2.5L12 20l-4-2.5L4 20z',
    calendar:'M4 4h16v16H4zM8 2v4m8-4v4M4 10h16',
    chart:   'M4 20V10m5 10V4m5 16v-7m5 7V8',
    down:    'M12 4v12m0 0l-5-5m5 5l5-5M4 20h16',
    up:      'M12 20V8m0 0l-5 5m5-5l5 5M4 4h16',
    copy:    'M9 9h10v10H9zM5 15H4V5h10v1',
    link:    'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1',
    archive: 'M3 7h18v4H3zM5 11v9h14v-9M10 15h4',
    alert:   'M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
    body:    'M12 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM9 8h6l1 6h-2l-.5 8h-3L10 14H8z',
    cog:     'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.2a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-2.8-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.6 7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 2.7-1.1V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7h.2a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.4 1z',
  };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', paths[name] || '');
  svg.append(p);
  return svg;
}

/**
 * Come `parent.append(...)`, ma salta null, undefined e false.
 *
 * Serve perche' `Node.append(null)` non ignora il valore: lo converte nella
 * stringa "null" e te la stampa in pagina. Con i figli condizionali
 * (`condizione ? nodo : null`) e' una trappola facile da non vedere.
 */
export function aggiungi(parent, ...figli) {
  for (const f of figli.flat(Infinity)) {
    if (f === null || f === undefined || f === false) continue;
    parent.append(f);
  }
  return parent;
}

/* --- Notifiche ------------------------------------------------------------ */

export function toast(message, kind = '') {
  const root = document.getElementById('toast-root');
  const node = el('div', { class: `toast ${kind ? 'toast--' + kind : ''}`, text: message });
  root.append(node);
  setTimeout(() => {
    node.style.transition = 'opacity .25s, transform .25s';
    node.style.opacity = '0';
    node.style.transform = 'translateY(8px)';
    setTimeout(() => node.remove(), 260);
  }, 2400);
}

/* --- Modale --------------------------------------------------------------- */

let closeCurrentModal = null;

/*
 * Blocco dello scorrimento a contatore.
 *
 * Piu' pannelli possono sovrapporsi (guida, novita', conferme). Con un
 * semplice `overflow = 'hidden'` chi chiude per primo sbloccherebbe la
 * pagina sotto quello ancora aperto, e chi va in errore lascerebbe la
 * pagina bloccata per sempre: e' cosi' che una schermata sembra
 * "congelata". Col contatore lo scorrimento torna solo quando l'ultimo
 * pannello e' stato chiuso.
 */
let bloccoScorrimento = 0;

export function bloccaScorrimento() {
  bloccoScorrimento += 1;
  document.body.style.overflow = 'hidden';
}

export function sbloccaScorrimento() {
  bloccoScorrimento = Math.max(0, bloccoScorrimento - 1);
  if (bloccoScorrimento === 0) document.body.style.overflow = '';
}

/**
 * Apre una modale. `build(close)` riceve la funzione di chiusura e restituisce
 * il contenuto. Ritorna la funzione di chiusura.
 */
export function modal(build) {
  closeCurrentModal?.();

  const root = document.getElementById('modal-root');
  const wrap = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' });
  const scrim = el('div', { class: 'modal__scrim' });
  const box = el('div', { class: 'modal__box' });

  let chiusa = false;
  const close = () => {
    if (chiusa) return;
    chiusa = true;
    document.removeEventListener('keydown', onKey);
    sbloccaScorrimento();
    wrap.remove();
    if (closeCurrentModal === close) closeCurrentModal = null;
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };

  scrim.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  bloccaScorrimento();

  // Se costruire il contenuto va storto, la pagina non deve restare
  // bloccata: meglio nessuna finestra che una schermata morta.
  try {
    box.append(build(close));
    wrap.append(scrim, box);
    root.append(wrap);
  } catch (err) {
    close();
    throw err;
  }
  closeCurrentModal = close;

  // Porta il focus dentro la modale per tastiera e screen reader.
  const focusable = box.querySelector('input, textarea, select, button');
  focusable?.focus({ preventScroll: true });

  return close;
}

/** Modale di conferma. Ritorna una Promise<boolean>. */
export function confirmModal({ title, message, confirmLabel = 'Conferma', danger = false }) {
  return new Promise((resolve) => {
    let answered = false;
    const close = modal((done) => {
      const frag = document.createDocumentFragment();
      frag.append(
        el('h2', { class: 'modal__title', text: title }),
        message ? el('p', { class: 'modal__sub', text: message }) : null,
        el('div', { class: 'modal__actions' }, [
          el('button', {
            class: 'btn btn--ghost', text: 'Annulla',
            'on:click': () => { answered = true; done(); resolve(false); },
          }),
          el('button', {
            class: `btn ${danger ? 'btn--danger' : 'btn--primary'}`, text: confirmLabel,
            'on:click': () => { answered = true; done(); resolve(true); },
          }),
        ]),
      );
      return frag;
    });
    // Se l'utente chiude con Esc o tocca fuori, equivale ad annullare.
    const observer = new MutationObserver(() => {
      if (!document.querySelector('.modal') && !answered) {
        answered = true;
        observer.disconnect();
        resolve(false);
      }
    });
    observer.observe(document.getElementById('modal-root'), { childList: true });
    void close;
  });
}

/** Modale con un solo campo di testo. Ritorna Promise<string|null>. */
export function promptModal({ title, message, label, value = '', placeholder = '', confirmLabel = 'Salva' }) {
  return new Promise((resolve) => {
    let answered = false;
    modal((done) => {
      const input = el('input', { class: 'input', type: 'text', value, placeholder });
      const invia = () => {
        const v = input.value.trim();
        if (!v) { input.focus(); return; }
        answered = true; done(); resolve(v);
      };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') invia(); });

      const frag = document.createDocumentFragment();
      frag.append(
        el('h2', { class: 'modal__title', text: title }),
        message ? el('p', { class: 'modal__sub', text: message }) : null,
        el('label', { class: 'field' }, [label ? el('span', { text: label }) : null, input]),
        el('div', { class: 'modal__actions' }, [
          el('button', { class: 'btn btn--ghost', text: 'Annulla',
            'on:click': () => { answered = true; done(); resolve(null); } }),
          el('button', { class: 'btn btn--primary', text: confirmLabel, 'on:click': invia }),
        ]),
      );
      return frag;
    });

    const observer = new MutationObserver(() => {
      if (!document.querySelector('.modal') && !answered) {
        answered = true; observer.disconnect(); resolve(null);
      }
    });
    observer.observe(document.getElementById('modal-root'), { childList: true });
  });
}

/* --- Formattazione -------------------------------------------------------- */

const NF = new Intl.NumberFormat('it-IT');

export const fmtNum = (n) => NF.format(Math.round(n));

/**
 * Volume di allenamento, unita' inclusa: oltre le 10 tonnellate passa a "t",
 * quindi l'unita' non e' sempre "kg" e va restituita insieme al numero.
 * Chi la usa non deve aggiungere altro.
 */
export function fmtVolume(kg) {
  if (!kg) return '0 kg';
  if (kg >= 10000) return NF.format(Math.round(kg / 100) / 10) + ' t';
  return NF.format(Math.round(kg)) + ' kg';
}

/** Peso: mostra i decimali solo se ci sono, con la virgola italiana. */
const NF_PESO = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });
export const fmtPeso = (kg) => NF_PESO.format(Math.round((kg || 0) * 100) / 100);

export function fmtDate(iso) {
  return new Date(iso).toLocaleDateString('it-IT', {
    day: 'numeric', month: 'long', year: 'numeric',
  });
}

export function fmtDateShort(iso) {
  return new Date(iso).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function fmtDuration(ms) {
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export const fmtClock = (sec) =>
  `${Math.floor(sec / 60)}:${String(Math.max(0, sec) % 60).padStart(2, '0')}`;

/** "oggi" / "ieri" / data breve. */
export function fmtRelativeDay(iso) {
  const d = new Date(iso);
  const today = new Date();
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(today) - startOf(d)) / 86400000);
  if (days === 0) return 'Oggi';
  if (days === 1) return 'Ieri';
  if (days < 7) return d.toLocaleDateString('it-IT', { weekday: 'long' });
  return fmtDate(iso);
}

/** Plurale semplice italiano. */
export const plural = (n, one, many) => `${fmtNum(n)} ${n === 1 ? one : many}`;

/* --- Numeri in ingresso --------------------------------------------------- */

/**
 * Converte in numero quello che l'utente ha digitato, accettando sia la
 * virgola sia il punto come separatore decimale.
 *
 * Serve perche' `<input type="number">` con tastiera italiana e' una trappola:
 * il browser considera "22,5" un valore non valido e restituisce stringa
 * vuota, e digitandolo carattere per carattere si finisce con "5". I decimali
 * non arrivavano mai al salvataggio.
 */
export function parseNum(v) {
  if (v === null || v === undefined || v === '') return 0;
  const n = Number(String(v).replace(',', '.').replace(/[^\d.\-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Campo numerico che non rifiuta la virgola. Usa `type="text"` con
 * `inputmode`, cosi' sul telefono compare comunque il tastierino numerico ma
 * il valore digitato resta leggibile.
 *
 * `decimali: false` accetta solo cifre intere (ripetizioni, secondi).
 */
export function numField(attrs = {}, { decimali = true } = {}) {
  const campo = el('input', {
    type: 'text',
    inputmode: decimali ? 'decimal' : 'numeric',
    autocomplete: 'off',
    autocorrect: 'off',
    spellcheck: 'false',
    ...attrs,
  });

  campo.addEventListener('input', () => {
    const ammessi = decimali ? /[^\d.,]/g : /[^\d]/g;
    let v = campo.value.replace(ammessi, '');
    if (decimali) {
      // Un solo separatore decimale: tengo il primo e scarto gli altri.
      const i = v.search(/[.,]/);
      if (i !== -1) {
        v = v.slice(0, i + 1) + v.slice(i + 1).replace(/[.,]/g, '');
      }
    }
    if (v !== campo.value) {
      const pos = campo.selectionStart - (campo.value.length - v.length);
      campo.value = v;
      try { campo.setSelectionRange(pos, pos); } catch { /* campo non ancora nel DOM */ }
    }
  });

  return campo;
}

/* --- Varie ---------------------------------------------------------------- */

export function debounce(fn, ms = 200) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function emptyState({ iconName = 'book', title, text, action }) {
  return el('div', { class: 'empty' }, [
    el('div', { class: 'empty__icon' }, [icon(iconName, 48)]),
    el('h3', { text: title }),
    text ? el('p', { text }) : null,
    action || null,
  ]);
}

export function backLink(href, label) {
  return el('a', { class: 'backlink', href }, [icon('back', 16), label]);
}
