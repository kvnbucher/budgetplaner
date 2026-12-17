// Kleine UI-Helfer: Formatierung, Eingabefelder, DOM-Abgleich.

const nf2 = new Intl.NumberFormat('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat('de-CH', { maximumFractionDigits: 0 });

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const chf = (x, dec = 2) => (dec === 0 ? nf0 : nf2).format(Math.abs(x) < 0.005 ? 0 : x);
export const pct = (x, dec = 1) => `${(x * 100).toFixed(dec)} %`;
export const compact = (x) => (Math.abs(x) >= 1e6 ? `${(x / 1e6).toFixed(1)} Mio.` : Math.abs(x) >= 1000 ? `${nf0.format(Math.round(x / 1000))}k` : nf0.format(x));

export function parseNum(s) {
  const t = String(s ?? '').trim().replace(/[’'\s]/g, '').replace(',', '.');
  if (t === '' || t === '-' || t === '.') return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

const inputValue = (v, isPct) => {
  if (v === null || v === undefined || v === '') return '';
  const x = isPct ? v * 100 : v;
  return String(Math.round(x * 10000) / 10000);
};

/** Zahlenfeld. type: num | pct | nnum (leer = null) | npct */
export function numIn(key, value, { type = 'num', label = '', placeholder = '', cls = '' } = {}) {
  const isPct = type.endsWith('pct');
  return `<input class="num ${cls}" type="text" inputmode="decimal" autocomplete="off" data-key="${esc(key)}" data-type="${type}"
    value="${esc(inputValue(value, isPct))}" placeholder="${esc(placeholder)}" aria-label="${esc(label)}">`;
}
export function textIn(key, value, { label = '', placeholder = '', cls = '' } = {}) {
  return `<input class="text ${cls}" type="text" autocomplete="off" data-key="${esc(key)}" data-type="text" value="${esc(value)}" placeholder="${esc(placeholder)}" aria-label="${esc(label)}">`;
}
export function selectIn(key, value, options, { label = '', type = 'sel', cls = '' } = {}) {
  const opts = options.map((o) => `<option value="${esc(o.value)}"${String(o.value) === String(value ?? '') ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
  return `<select class="${cls}" data-key="${esc(key)}" data-type="${type}" aria-label="${esc(label)}">${opts}</select>`;
}
export function checkIn(key, value, { label = '' } = {}) {
  return `<label class="check"><input type="checkbox" data-key="${esc(key)}" data-type="bool"${value ? ' checked' : ''}><span>${esc(label)}</span></label>`;
}
export function field(label, control, hint = '') {
  return `<label class="field"><span class="field-label">${label}</span>${control}${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
}

/** Liest einen Eingabewert gemäss data-type. */
export function readInput(el) {
  const t = el.dataset.type;
  if (t === 'bool') return el.checked;
  if (t === 'text' || t === 'sel') return el.value;
  if (t === 'selnum') return Number(el.value);
  let v = parseNum(el.value);
  if (v !== null && t.endsWith('pct')) v /= 100;
  if (v === null && !t.startsWith('n')) v = 0;
  return v;
}

/** Gleicht den DOM an neues Markup an, ohne fokussierte Felder zu ersetzen (kein Fokus- oder Tastaturverlust). */
export function morphChildren(target, source) {
  const oc = [...target.childNodes];
  const nc = [...source.childNodes];
  for (let i = 0; i < nc.length; i++) {
    if (i < oc.length) morph(oc[i], nc[i]);
    else target.appendChild(nc[i]);
  }
  for (let i = nc.length; i < oc.length; i++) oc[i].remove();
}

function morph(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName || (a.dataset && a.dataset.key !== b.dataset?.key)) {
    a.replaceWith(b);
    return;
  }
  if (a.nodeType === Node.TEXT_NODE || a.nodeType === Node.COMMENT_NODE) {
    if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
    return;
  }
  if (a.nodeType !== Node.ELEMENT_NODE) return;
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (a.tagName === 'INPUT') {
    if (a !== document.activeElement) {
      if (a.type === 'checkbox') a.checked = b.hasAttribute('checked');
      else if (a.value !== b.getAttribute('value')) a.value = b.getAttribute('value') ?? '';
    }
    return;
  }
  morphChildren(a, b);
  if (a.tagName === 'SELECT') {
    const sel = b.querySelector('option[selected]');
    if (sel && a.value !== sel.value) a.value = sel.value;
  }
}
