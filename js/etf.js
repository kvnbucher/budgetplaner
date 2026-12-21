// ETF-Tracker: Kennzahlen aus gespeicherten Schlusskursen und Kursdiagramme.
import { chf, esc } from './ui.js';

const DAY = 86400000;
const PAD = { l: 52, r: 12, t: 16, b: 26 };
export const RANGES = [['1M', 30], ['6M', 182], ['1J', 365], ['5J', 365 * 5]];
export const REFS = [
  ['prev', 'Vortag'], ['m1', '1 Monat'], ['m3', '3 Monate'], ['m6', '6 Monate'], ['ytd', 'YTD'], ['y1', '1 Jahr'], ['y5', '5 Jahre'],
  ['high52', '52W-Hoch'], ['low52', '52W-Tief'], ['ath', 'ATH 5J'], ['atl', 'ATL 5J'],
];

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
export const chDate = (d) => d.split('-').reverse().join('.');

/** Wandelt data/etf.json um. Stichtage zählen ab dem letzten Abruf, nicht ab heute. */
export function parseEtfData(raw) {
  const now = Date.parse(raw?.updated);
  if (!Number.isFinite(now) || !Array.isArray(raw.etfs)) throw new Error('Ungültige Kursdaten');
  const etfs = raw.etfs.map((e) => {
    const rows = Object.entries(e.prices).sort(([a], [b]) => (a < b ? -1 : 1));
    return { symbol: e.symbol, name: e.name, currency: e.currency, rows, metrics: metrics(rows, now) };
  }).filter((e) => e.rows.length);
  return { updated: raw.updated, now, etfs };
}

export function metrics(rows, now) {
  const [date, price] = rows.at(-1);
  const onOrBefore = (day) => rows.findLast(([d]) => d <= day)?.[1] ?? null;
  const ago = (days) => onOrBefore(iso(now - days * DAY));
  const range = (days) => rows.filter(([d]) => d >= iso(now - days * DAY)).map(([, p]) => p);
  const w52 = range(365);
  const y5 = range(365 * 5);
  const max = (a) => (a.length ? Math.max(...a) : null);
  const min = (a) => (a.length ? Math.min(...a) : null);
  const refs = {
    prev: rows.at(-2)?.[1] ?? null, m1: ago(30), m3: ago(91), m6: ago(182), y1: ago(365), y5: ago(365 * 5),
    ytd: onOrBefore(`${new Date(now).getUTCFullYear()}-01-01`),
    high52: max(w52), low52: min(w52), ath: max(y5), atl: min(y5),
  };
  return { date, price, refs };
}

export const change = (price, ref) => (ref ? price / ref - 1 : null);

export function changeHtml(price, ref) {
  const c = change(price, ref);
  if (c === null) return '<span class="muted">–</span>';
  const r = Math.round(c * 10000) / 100;
  return `<span class="${r > 0 ? 'up' : r < 0 ? 'down' : 'muted'}">${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toFixed(2)} %</span>`;
}

function ticksFor(min, max) {
  const raw = (max - min || max || 1) / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw);
  const out = [];
  for (let v = Math.floor(min / step) * step; v < max + step; v += step) out.push(v);
  return { ticks: out, dec: Number.isInteger(step) ? 0 : 2 };
}

function visible(etf, days, now) {
  const rows = etf.rows.filter(([d]) => d >= iso(now - days * DAY));
  return rows.length > 1 ? rows : etf.rows.slice(-2);
}

function scale(rows, W, H) {
  const { ticks, dec } = ticksFor(Math.min(...rows.map((r) => r[1])), Math.max(...rows.map((r) => r[1])));
  const [t0, t1] = [Date.parse(rows[0][0]), Date.parse(rows.at(-1)[0])];
  const [v0, v1] = [ticks[0], ticks.at(-1)];
  return {
    ticks, dec, t0, t1,
    x: (d) => PAD.l + ((Date.parse(d) - t0) / (t1 - t0 || 1)) * (W - PAD.l - PAD.r),
    y: (v) => PAD.t + (1 - (v - v0) / (v1 - v0 || 1)) * (H - PAD.t - PAD.b),
  };
}

export function priceChart(etf, days, now, width) {
  const W = Math.max(260, Math.round(width));
  const H = 210;
  const rows = visible(etf, days, now);
  const s = scale(rows, W, H);
  const grid = s.ticks.map((t) => `<line class="grid" x1="${PAD.l}" x2="${W - PAD.r}" y1="${s.y(t).toFixed(1)}" y2="${s.y(t).toFixed(1)}"/><text class="axis" x="${PAD.l - 6}" y="${(s.y(t) + 4).toFixed(1)}" text-anchor="end">${chf(t, s.dec)}</text>`).join('');
  const n = W < 420 ? 3 : 5;
  const fmt = days > 200 ? { month: 'short', year: '2-digit', timeZone: 'UTC' } : { day: '2-digit', month: '2-digit', timeZone: 'UTC' };
  const labels = Array.from({ length: n }, (_, i) => {
    const t = s.t0 + ((s.t1 - s.t0) * i) / (n - 1);
    const anchor = i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle';
    return `<text class="axis" x="${s.x(iso(t)).toFixed(1)}" y="${H - 6}" text-anchor="${anchor}">${new Date(t).toLocaleDateString('de-CH', fmt)}</text>`;
  }).join('');
  const high = Math.max(...rows.map((r) => r[1]));
  const path = rows.map(([d, p], i) => `${i ? 'L' : 'M'}${s.x(d).toFixed(1)},${s.y(p).toFixed(1)}`).join('');
  return `<div class="chart" data-etf="${esc(etf.symbol)}">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Kursverlauf ${esc(etf.name)}, ${chDate(rows[0][0])} bis ${chDate(rows.at(-1)[0])}">
      ${grid}${labels}
      <line class="high" x1="${PAD.l}" x2="${W - PAD.r}" y1="${s.y(high).toFixed(1)}" y2="${s.y(high).toFixed(1)}"/>
      <text class="axis" x="${W - PAD.r}" y="${(s.y(high) - 4).toFixed(1)}" text-anchor="end">Hoch ${chf(high)}</text>
      <path d="${path}" fill="none" stroke="var(--series-1)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <line class="crosshair" x1="0" x2="0" y1="${PAD.t}" y2="${H - PAD.b}" visibility="hidden"/>
      <circle class="hover-dot" r="4" fill="var(--series-1)" visibility="hidden"/>
    </svg>
    <div class="tooltip" hidden></div>
  </div>`;
}

/** Fadenkreuz mit Tooltip. getView liefert { data, days }. Ausblenden übernimmt bindChartHover. */
export function bindPriceHover(root, getView) {
  const handle = (ev) => {
    const chart = ev.target.closest?.('.chart[data-etf]');
    const { data, days } = getView();
    const etf = chart && data?.etfs.find((e) => e.symbol === chart.dataset.etf);
    if (!etf) return;
    const svg = chart.querySelector('svg');
    const [, , W, H] = svg.getAttribute('viewBox').split(' ').map(Number);
    const box = svg.getBoundingClientRect();
    const rows = visible(etf, days, data.now);
    const s = scale(rows, W, H);
    const px = ((ev.clientX - box.left) / box.width) * W;
    const row = rows.reduce((best, r) => (Math.abs(s.x(r[0]) - px) < Math.abs(s.x(best[0]) - px) ? r : best));
    const cx = s.x(row[0]);
    const line = svg.querySelector('.crosshair');
    const dot = svg.querySelector('.hover-dot');
    line.setAttribute('x1', cx); line.setAttribute('x2', cx); line.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', cx); dot.setAttribute('cy', s.y(row[1])); dot.setAttribute('visibility', 'visible');
    const tip = chart.querySelector('.tooltip');
    tip.innerHTML = `<strong>${chf(row[1])} ${esc(etf.currency)}</strong><div>${chDate(row[0])}</div>`;
    tip.hidden = false;
    const rel = (cx / W) * box.width;
    tip.style.left = `${rel + 12 + tip.offsetWidth > box.width ? Math.max(0, rel - tip.offsetWidth - 12) : rel + 12}px`;
  };
  root.addEventListener('pointermove', handle);
  root.addEventListener('pointerdown', handle);
}
