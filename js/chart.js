// Liniendiagramm der Vermögensprognose (SVG) mit Fadenkreuz-Tooltip.
import { chf, compact, esc } from './ui.js';

const PAD = { l: 52, r: 96, t: 14, b: 30 };

export const SERIES = [
  { key: 'nominal', label: 'Vermögen nominal', color: 'var(--series-1)' },
  { key: 'real', label: 'Vermögen real', color: 'var(--series-2)' },
  { key: 'paid', label: 'Einzahlungen', color: 'var(--series-3)' },
];

function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/** width: tatsächliche Breite in px, damit Schrift nicht mitskaliert. */
export function projectionChart(rows, width = 640) {
  const W = Math.max(300, Math.round(width));
  const H = W < 500 ? 240 : 300;
  const n = rows.length;
  const max = niceMax(Math.max(...rows.flatMap((r) => SERIES.map((s) => r[s.key]))));
  const x = (i) => PAD.l + (n === 1 ? 0 : (i / (n - 1)) * (W - PAD.l - PAD.r));
  const y = (v) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const step = Math.max(1, Math.ceil(n / Math.max(3, Math.floor((W - PAD.l - PAD.r) / 60))));

  const grid = ticks
    .map((t) => `<line class="grid" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(t)}" y2="${y(t)}"/><text class="axis" x="${PAD.l - 8}" y="${y(t) + 4}" text-anchor="end">${compact(t)}</text>`)
    .join('');
  const xlabels = rows
    .map((r, i) => (i === n - 1 || (i % step === 0 && n - 1 - i >= step * 0.6) ?`<text class="axis" x="${x(i)}" y="${H - 8}" text-anchor="middle">${r.year}</text>` : ''))
    .join('');
  const lines = SERIES.map((s) => {
    const d = rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(r[s.key]).toFixed(1)}`).join('');
    return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  }).join('');

  // Direktbeschriftung am Linienende, Kollisionen auseinanderschieben
  const ends = SERIES.map((s) => ({ s, v: rows[n - 1][s.key], y: y(rows[n - 1][s.key]) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 26) ends[i].y = ends[i - 1].y + 26;
  const labels = ends
    .map((e) => `<text class="end-label" x="${W - PAD.r + 8}" y="${e.y - 2}">${esc(e.s.label.replace('Vermögen ', ''))}</text><text class="end-value" x="${W - PAD.r + 8}" y="${e.y + 11}">${compact(e.v)}</text>`)
    .join('');

  const legend = SERIES.map((s) => `<span class="legend-item"><span class="swatch" style="background:${s.color}"></span>${esc(s.label)}</span>`).join('');
  const data = esc(JSON.stringify(rows.map((r) => [r.year, r.nominal, r.real, r.paid])));

  return `<div class="chart-wrap">
    <div class="legend">${legend}</div>
    <div class="chart" data-chart="${data}" data-geom="${[PAD.l, W - PAD.r, W].join(',')}">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Vermögensprognose über ${n} Jahre">
        ${grid}${xlabels}${lines}${labels}
        <line class="crosshair" x1="0" x2="0" y1="${PAD.t}" y2="${H - PAD.b}" visibility="hidden"/>
        ${SERIES.map((s, i) => `<circle class="hover-dot" data-i="${i}" r="4" fill="${s.color}" visibility="hidden"/>`).join('')}
      </svg>
      <div class="tooltip" hidden></div>
    </div>
  </div>`;
}

/** Hover-Verhalten über Event-Delegation (einmal registrieren). */
export function bindChartHover(root) {
  const handle = (ev) => {
    const chart = ev.target.closest?.('.chart[data-chart]');
    if (!chart) return;
    const rows = JSON.parse(chart.dataset.chart);
    const [l, r, w] = chart.dataset.geom.split(',').map(Number);
    const svg = chart.querySelector('svg');
    const box = svg.getBoundingClientRect();
    const px = ((ev.clientX - box.left) / box.width) * w;
    const n = rows.length;
    const i = Math.max(0, Math.min(n - 1, Math.round(((px - l) / (r - l)) * (n - 1))));
    const cx = l + (n === 1 ? 0 : (i / (n - 1)) * (r - l));
    const line = svg.querySelector('.crosshair');
    line.setAttribute('x1', cx); line.setAttribute('x2', cx); line.setAttribute('visibility', 'visible');
    // Punkte: y aus den Pfaden ablesen
    const paths = svg.querySelectorAll('path');
    svg.querySelectorAll('.hover-dot').forEach((dot, k) => {
      const seg = paths[k].getAttribute('d').split(/[ML]/).filter(Boolean)[i];
      const [, yy] = seg.split(',').map(Number);
      dot.setAttribute('cx', cx); dot.setAttribute('cy', yy); dot.setAttribute('visibility', 'visible');
    });
    const tip = chart.querySelector('.tooltip');
    const row = rows[i];
    tip.innerHTML = `<strong>Jahr ${row[0]}</strong>` + SERIES.map((s, k) => `<div><span class="swatch" style="background:${s.color}"></span>${esc(s.label)}<b>${chf(row[k + 1], 0)}</b></div>`).join('');
    tip.hidden = false;
    const rel = (cx / w) * box.width;
    tip.style.left = `${Math.min(box.width - tip.offsetWidth - 4, Math.max(4, rel + 12))}px`;
  };
  const leave = (ev) => {
    const chart = ev.target;
    if (!chart.classList?.contains('chart')) return;
    chart.querySelector('.tooltip').hidden = true;
    chart.querySelectorAll('.crosshair, .hover-dot').forEach((e) => e.setAttribute('visibility', 'hidden'));
  };
  root.addEventListener('pointermove', handle);
  root.addEventListener('pointerdown', handle);
  root.addEventListener('pointerleave', leave, true);
}
