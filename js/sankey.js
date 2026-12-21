// Interaktives Sankey-Diagramm: Einnahmen → Einkommen → Kategorien → einzelne Posten.
import { chf, esc } from './ui.js';

const EPS = 0.005;
const BAR = 10;
const GAP = 5;
const TOP = 40;
const sum = (a) => a.reduce((s, x) => s + x.value, 0);

/** Alle Geldflüsse pro Monat oder Jahr (Jahr inkl. 13. Lohn). Summe der Einnahmen = Summe der Kategorien. */
export function buildFlows(r, grossMonthly, yearly) {
  const m = yearly ? 12 : 1; // Beträge, die 12 × pro Jahr anfallen
  const n = yearly ? 12 + r.extraSalaries : 1; // Beträge pro Monatslohn
  const leaf = (label, value) => ({ label, value });

  const positions = r.positions.map((p) => leaf(p.name, p.monthly * m + (yearly ? p.extra : 0)));
  const invest = r.invest * m + (yearly ? r.extraInvest : 0);
  const reserve = invest * r.reservePct;
  const open = invest - reserve - sum(positions);
  // Ergeben die Gewichte mehr als 100 %, ist keine sinnvolle Aufteilung möglich.
  const investLeaves = open < -EPS ? [leaf('ETF-Depot', invest)] : [...positions, leaf('Depotreserve', reserve), leaf('Nicht zugeteilt', open)];

  const cats = [
    { id: 'items', label: 'Budgetposten', leaves: r.items.map((i) => leaf(i.name, i.monthly * m)) },
    { id: 'tax', label: 'Steuern', leaves: r.taxOverridden ? [leaf('Steuern (manuell)', r.annualTax / 12 * m)] : r.tax.lines.map((l) => leaf(l.label.replace(/ \(.*\)$/, ''), l.amount / 12 * m)) },
    { id: 'social', label: 'Sozialabzüge', leaves: r.social.map((s) => leaf(s.name, s.monthly * n)) },
    { id: 'pillar3a', label: 'Säule 3a', leaves: [leaf('Säule 3a', r.pillar3aMonthly * m)] },
    { id: 'invest', label: 'ETF-Depot', leaves: investLeaves },
    { id: 'free', label: 'Frei verfügbar', leaves: [leaf('Frei verfügbar', r.free * m + (yearly ? r.extraFree : 0))] },
  ];

  const sources = [
    leaf('Bruttolohn', grossMonthly * m),
    leaf(r.extraSalaries === 1 ? '13. Lohn' : 'Zusatzlöhne', yearly ? grossMonthly * r.extraSalaries : 0),
    leaf('Spesen', r.expensesMonthly * m),
  ];
  // Negative Posten sind Einnahmen; ein negativer Rest ist ein Fehlbetrag.
  let deficit = 0;
  for (const c of cats) {
    for (const l of c.leaves) {
      if (l.value >= -EPS) continue;
      if (c.id === 'free' || c.id === 'invest') deficit -= l.value;
      else sources.push(leaf(l.label, -l.value));
    }
    c.leaves = c.leaves.filter((l) => l.value > EPS);
    c.value = sum(c.leaves);
  }
  if (deficit > EPS) sources.push({ label: 'Fehlbetrag', value: deficit, deficit: true });
  const inc = sources.filter((s) => s.value > EPS);
  return { sources: inc, cats: cats.filter((c) => c.value > EPS), total: sum(inc) };
}

const defaultOpen = (width) => (width >= 720 ? ['items', 'tax', 'social', 'invest'] : ['items']);

/** open: Set der aufgeklappten Kategorien oder null (Standard je nach Breite). */
export function openCategories(open, width) {
  return open || new Set(defaultOpen(width));
}

const ribbon = (x0, y0, x1, y1, h) => {
  const c = (x0 + x1) / 2;
  return `M${x0},${y0.toFixed(1)}C${c},${y0.toFixed(1)} ${c},${y1.toFixed(1)} ${x1},${y1.toFixed(1)}V${(y1 + h).toFixed(1)}C${c},${(y1 + h).toFixed(1)} ${c},${(y0 + h).toFixed(1)} ${x0},${(y0 + h).toFixed(1)}Z`;
};
const cut = (s, max) => (s.length > max ? `${s.slice(0, Math.max(1, max - 1)).trimEnd()}…` : s);

export function sankeyChart(flows, open, width) {
  const { sources, cats, total } = flows;
  if (!total || !cats.length) return '<p class="note">Erfasse im Tab «Budget» einen Lohn, um den Geldfluss zu sehen.</p>';
  const W = Math.max(280, Math.round(width));
  const wide = W >= 720;
  const slotMin = wide ? 24 : 32;
  const k = (wide ? 380 : 300) / total;
  const share = (v) => `${((v / total) * 100).toFixed(1)} %`;
  const isOpen = (c) => open.has(c.id) && c.leaves.length > 1;

  const xHub = Math.round(W * (wide ? 0.2 : 0.3));
  const xCat = Math.round(W * (wide ? 0.44 : 0.62));
  const xLeaf = Math.round(W * 0.76);

  // Rechte Spalte: Posten aufgeklappter Kategorien, sonst die Kategorie selbst
  const place = (list, y) => {
    for (const x of list) {
      x.h = Math.max(1.5, x.value * k);
      x.slot = Math.max(slotMin, x.h) + GAP;
      x.y = y + (x.slot - GAP - x.h) / 2;
      y += x.slot;
    }
    return y;
  };
  let y = TOP;
  const groups = cats.map((c) => {
    const g = { ...c, leaves: c.leaves.map((l) => ({ ...l })), open: isOpen(c) };
    const start = y;
    if (g.open) {
      y = place(g.leaves, y);
      g.h = Math.max(1.5, g.value * k);
      g.y = start + (y - start - GAP - g.h) / 2;
    } else {
      y = place([g], y);
    }
    y += wide ? 8 : 4;
    return g;
  });
  const H = Math.ceil(y);
  const hubH = total * k;
  const hubY = TOP + (H - TOP - hubH) / 2;
  const src = sources.map((s) => ({ ...s }));
  const srcH = place(src, 0) - GAP;
  const shift = Math.max(TOP, hubY + (hubH - srcH) / 2);
  for (const s of src) s.y += shift;
  const height = Math.max(H, Math.ceil(shift + srcH + 6));

  const attrs = (cat, label, value) => `data-cat="${esc(cat)}" data-label="${esc(label)}" data-value="${chf(value)}" data-share="${share(value)}"`;
  const act = (g) => (g.leaves.length > 1 ? ` data-action="sankey-toggle" data-id="${g.id}"` : '');
  const text = (x, yMid, room, label, value, cls = '') => {
    const name = cut(label, Math.floor(room / 6.7));
    const two = !wide || cls === 'over';
    return two
      ? `<text class="sk-name" x="${x}" y="${(yMid - 2).toFixed(1)}">${esc(name)}</text><text class="sk-value" x="${x}" y="${(yMid + 11).toFixed(1)}">${chf(value)}</text>`
      : `<text class="sk-name" x="${x}" y="${(yMid + 4).toFixed(1)}">${esc(cut(label, Math.floor((room - 74) / 6.7)))}</text><text class="sk-value" x="${W}" y="${(yMid + 4).toFixed(1)}" text-anchor="end">${chf(value)}</text>`;
  };
  const bar = (x, n) => `<rect x="${x}" y="${n.y.toFixed(1)}" width="${BAR}" height="${n.h.toFixed(1)}" rx="${Math.min(2, n.h / 2)}"/>`;

  const tap = (g, n, svg) => `<g ${attrs(g.id, n.label, n.value)}${act(g)}>${svg}</g>`;

  let links = '';
  let nodes = '';
  let labels = '';
  let at = hubY;
  src.forEach((s, i) => {
    const color = s.deficit ? 'var(--err)' : 'var(--sk-in)';
    links += `<path class="sk-link" style="--c:${color}" ${attrs(`in${i}`, s.label, s.value)} d="${ribbon(BAR, s.y, xHub, at, s.value * k)}"/>`;
    nodes += `<g class="sk-node" style="--c:${color}" ${attrs(`in${i}`, s.label, s.value)}>${bar(0, s)}</g>`;
    labels += text(BAR + 6, s.y + s.h / 2, xHub - BAR - 10, s.label, s.value, 'over');
    at += s.value * k;
  });
  nodes += `<g class="sk-node" style="--c:var(--sk-in)" ${attrs('*', 'Einkommen total', total)}>${bar(xHub, { y: hubY, h: hubH })}</g>`;
  labels += `<text class="sk-name" x="${xHub + BAR / 2}" y="${(hubY - 21).toFixed(1)}" text-anchor="middle">Total</text><text class="sk-value" x="${xHub + BAR / 2}" y="${(hubY - 7).toFixed(1)}" text-anchor="middle">${chf(total)}</text>`;

  at = hubY;
  for (const g of groups) {
    const style = `style="--c:var(--sk-${g.id})"`;
    const link = (x0, y0, x1, n) => `<path class="sk-link" ${style} ${attrs(g.id, n.label, n.value)}${act(g)} d="${ribbon(x0, y0, x1, n.y, n.value * k)}"/>`;
    const node = (x, n) => `<g class="sk-node" ${style} ${attrs(g.id, n.label, n.value)}${act(g)}>${bar(x, n)}</g>`;
    if (wide || !g.open) {
      links += link(xHub + BAR, at, xCat, g);
      nodes += node(xCat, g);
      labels += tap(g, g, text(xCat + BAR + 6, g.y + g.h / 2, (wide ? xLeaf : W) - xCat - BAR - 10, g.label, g.value, 'over'));
    }
    if (g.open) {
      let from = wide ? g.y : at;
      const [x0, x1] = wide ? [xCat + BAR, xLeaf] : [xHub + BAR, xCat];
      for (const l of g.leaves) {
        links += link(x0, from, x1, l);
        nodes += node(x1, l);
        labels += tap(g, l, text(x1 + BAR + 6, l.y + l.h / 2, W - x1 - BAR - 8, l.label, l.value));
        from += l.value * k;
      }
    }
    at += g.value * k;
  }

  const chips = groups.map((g) => {
    const inner = `<span class="swatch" style="background:var(--sk-${g.id})"></span>${esc(g.label)} <b>${chf(g.value, 0)}</b>`;
    return g.leaves.length > 1
      ? `<button class="sk-chip" data-action="sankey-toggle" data-id="${g.id}" aria-expanded="${g.open}">${inner}<span aria-hidden="true">${g.open ? '−' : '+'}</span></button>`
      : `<span class="sk-chip">${inner}</span>`;
  }).join('');

  return `<div class="sk-chips">${chips}</div>
  <div class="chart sankey" data-sankey>
    <svg viewBox="0 0 ${W} ${height}" role="img" aria-label="Geldfluss: ${chf(total)} Einnahmen, verteilt auf ${cats.map((c) => `${esc(c.label)} ${chf(c.value)}`).join(', ')}">
      <g>${links}</g><g>${nodes}</g><g class="sk-labels">${labels}</g>
    </svg>
    <div class="tooltip" hidden></div>
  </div>`;
}

/** Hervorheben und Tooltip. Der Tooltip wird zusätzlich von bindChartHover ausgeblendet. */
export function bindSankeyHover(root) {
  const clear = (chart) => {
    chart.querySelectorAll('.dim').forEach((e) => e.classList.remove('dim'));
    chart.querySelector('.tooltip').hidden = true;
  };
  const handle = (ev) => {
    const chart = ev.target.closest?.('[data-sankey]');
    if (!chart) return;
    const el = ev.target.closest('[data-label]');
    if (!el) { clear(chart); return; }
    const { cat, label, value, share } = el.dataset;
    chart.querySelectorAll('.sk-link, .sk-node').forEach((e) => e.classList.toggle('dim', cat !== '*' && e.dataset.cat !== cat && e.dataset.cat !== '*'));
    const tip = chart.querySelector('.tooltip');
    tip.innerHTML = `<strong>${esc(label)}</strong><div>${esc(value)} · ${esc(share)}</div>`;
    tip.hidden = false;
    const box = chart.getBoundingClientRect();
    const x = ev.clientX - box.left;
    const y = ev.clientY - box.top;
    tip.style.left = `${Math.max(0, Math.min(box.width - tip.offsetWidth, x + 14 + tip.offsetWidth > box.width ? x - tip.offsetWidth - 14 : x + 14))}px`;
    tip.style.top = `${Math.max(0, y - tip.offsetHeight - 10)}px`;
  };
  root.addEventListener('pointermove', handle);
  root.addEventListener('pointerdown', handle);
  root.addEventListener('pointerleave', (ev) => { if (ev.target.matches?.('[data-sankey]')) clear(ev.target); }, true);
}
