import { computePlan, monthlyOf } from './calc.js';
import { LU_GEMEINDEN_2026, CONFESSIONS, taxYearData, findGemeinde } from './tax-data.js';
import { loadState, saveState, exportFile, normalizeState, emptyState, copyPlanToYear, setPath, getPath, uid } from './model.js';
import { esc, chf, pct, numIn, textIn, selectIn, checkIn, field, readInput, morphChildren } from './ui.js';
import { projectionChart, bindChartHover } from './chart.js';
import { parseEtfData, priceChart, bindPriceHover, changeHtml, chDate, RANGES, REFS } from './etf.js';
import { buildFlows, sankeyChart, openCategories, bindSankeyHover } from './sankey.js';

const APP_VERSION = '1.2.0';
const TABS = [
  ['overview', 'Übersicht'],
  ['budget', 'Budget'],
  ['tax', 'Steuern'],
  ['orders', 'Daueraufträge'],
  ['invest', 'Investitionen'],
  ['etf', 'ETF-Tracker'],
  ['forecast', 'Prognose'],
  ['settings', 'Einstellungen'],
];

let state = loadState();
let tab = TABS.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
let toast = '';
let etfRange = '5J';
let sankeyYearly = false;
let sankeyOpen = null; // null = Standard je nach Bildschirmbreite
const etf = { data: null, error: false, loadedAt: 0, loading: false };
const app = document.getElementById('app');

const plan = () => state.plans[state.activeYear];
const accountOptions = (withEmpty = true) => [
  ...(withEmpty ? [{ value: '', label: '– Konto wählen –' }] : []),
  ...plan().accounts.map((a) => ({ value: a.id, label: a.name })),
];
const accountName = (id) => plan().accounts.find((a) => a.id === id)?.name || 'Ohne Konto';

function persist() {
  saveState(state);
}

function render() {
  const r = computePlan(plan());
  const tpl = document.createElement('div');
  tpl.innerHTML = view(r);
  morphChildren(app, tpl);
}

function showToast(text) {
  toast = text;
  render();
  setTimeout(() => { toast = ''; render(); }, 2600);
}

// ---------------------------------------------------------------- Ansichten

function view(r) {
  const years = Object.keys(state.plans).map(Number).sort((a, b) => a - b);
  return `
  <div class="sticky">
  <header class="topbar">
    <div class="brand"><span class="logo" aria-hidden="true"></span><span>Budgetplaner</span></div>
    <div class="topbar-actions">
      ${selectIn('@activeYear', state.activeYear, years.map((y) => ({ value: y, label: `Budget ${y}` })), { label: 'Budgetjahr', type: 'selnum' })}
      <button class="btn ghost" data-action="export" title="Daten als JSON-Datei sichern">Export</button>
      <button class="btn ghost" data-action="import" title="JSON-Datei laden">Import</button>
    </div>
  </header>
  <nav class="tabs" role="tablist">
    ${TABS.map(([k, label]) => `<button role="tab" class="tab${k === tab ? ' active' : ''}" aria-selected="${k === tab}" data-action="tab" data-tab="${k}">${label}</button>`).join('')}
  </nav>
  </div>
  <main>
    ${state.isExample ? `<div class="banner"><div><strong>Beispieldaten.</strong> Importiere deine Budget-Datei (JSON) oder passe die Werte direkt an. Alles wird nur auf diesem Gerät gespeichert.</div><div class="banner-actions"><button class="btn" data-action="import">Datei importieren</button><button class="btn ghost" data-action="dismiss-example">Mit Beispiel starten</button></div></div>` : ''}
    ${{ overview, budget, tax: taxView, orders, invest: investView, etf: etfView, forecast, settings }[tab](r)}
  </main>
  <footer class="foot">Daten bleiben lokal auf diesem Gerät · regelmässig exportieren · v${APP_VERSION}</footer>
  <div class="toast${toast ? ' show' : ''}" role="status">${esc(toast)}</div>`;
}

function warningsBlock(r) {
  if (!r.warnings.length) return '';
  return `<div class="warnings">${r.warnings.map((w) => `<div class="warning ${w.level}"><span class="wicon" aria-hidden="true">${w.level === 'error' ? '!' : w.level === 'warn' ? '!' : 'i'}</span><span>${esc(w.text)}</span></div>`).join('')}</div>`;
}

function kpi(label, value, sub = '', cls = '') {
  return `<div class="kpi ${cls}"><div class="kpi-label">${label}</div><div class="kpi-value">${value}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ''}</div>`;
}

function overview(r) {
  const p = plan();
  const rows = [
    ['Bruttolohn', p.income.grossMonthly, 'base'],
    ['Sozialabzüge', -r.socialMonthly, ''],
    ['Nettolohn', r.netMonthly, 'sub'],
    ['Spesen', r.expensesMonthly, ''],
    ['Budgetposten', -r.itemsMonthly, ''],
    ['Steuerrücklage', -r.taxReserveMonthly, ''],
    ['Säule 3a', -r.pillar3aMonthly, ''],
    ['Rest', r.remainder, 'sub'],
    ['→ Vermögensaufbau (ETF)', r.invest, 'accent'],
    [`→ Frei zur Verfügung (${esc(accountName(p.allocation.targetAccount))})`, r.free, 'accent'],
  ];
  const changed = r.accounts.filter((a) => !a.isSalary && a.diff !== null && Math.abs(a.diff) >= 0.005).length;
  const unset = r.accounts.filter((a) => !a.isSalary && a.bank === null).length;
  return `
  ${warningsBlock(r)}
  <section class="kpis">
    ${kpi('Nettolohn / Monat', chf(r.netMonthly), `${p.income.salariesPerYear} Löhne · brutto ${chf(r.grossAnnual, 0)} / Jahr`)}
    ${kpi('Steuern / Jahr', chf(r.annualTax, 0), `${r.taxOverridden ? 'manuell gesetzt' : `${esc(r.tax.gemeinde)}, berechnet`} · ${chf(r.taxReserveMonthly)} / Monat`)}
    ${kpi('ETF-Investition / Monat', chf(r.invest), `+ ${chf(r.extraInvest, 0)} aus 13. Lohn`, 'accent')}
    ${kpi('Frei verfügbar / Monat', chf(r.free), `Ziel ${esc(accountName(p.allocation.targetAccount))}`)}
    ${kpi('Sparquote', pct(r.savingsRate), `ohne PK ${pct(r.savingsRateExclPk)} · ${chf(r.wealthAnnual, 0)} / Jahr`)}
  </section>
  <section class="card">
    <h2>Einnahmen und Ausgaben
      <span class="range sk-range" role="group" aria-label="Zeitraum">${[[false, 'Monat'], [true, 'Jahr']].map(([y, l]) => `<button class="tab${y === sankeyYearly ? ' active' : ''}" aria-pressed="${y === sankeyYearly}" data-action="sankey-period" data-yearly="${y}">${l}</button>`).join('')}</span>
    </h2>
    ${sankeyChart(buildFlows(r, Number(p.income.grossMonthly) || 0, sankeyYearly), openCategories(sankeyOpen, chartWidth()), chartWidth())}
    <p class="note">Kategorie antippen, um die einzelnen Posten ein- oder auszublenden.${sankeyYearly && r.extraSalaries ? ' Inklusive 13. Lohn.' : ''}${p.income.otherIncomeAnnual ? ' Weitere steuerbare Einkünfte zählen nur für die Steuerberechnung und sind hier nicht enthalten.' : ''}</p>
  </section>
  <div class="grid2">
    <section class="card">
      <h2>Geldfluss pro Monat</h2>
      <table class="flow">${rows.map(([l, v, c]) => `<tr class="${c}"><td>${l}</td><td class="numcell">${chf(v)}</td></tr>`).join('')}</table>
      ${r.extraSalaries ? `<p class="note">Einmalig: ${r.extraSalaries === 1 ? '13. Lohn' : `${r.extraSalaries} Zusatzlöhne`} netto ${chf(r.extraNet)} → ${chf(r.extraInvest)} ins Depot, ${chf(r.extraFree)} frei.</p>` : ''}
    </section>
    <section class="card">
      <h2>Daueraufträge</h2>
      <p class="note">${changed ? `<span class="badge warn">${changed} Konto${changed > 1 ? 's' : ''} anpassen</span>` : unset ? `<span class="badge">Bankstand noch nicht erfasst</span>` : '<span class="badge ok">Alles umgesetzt</span>'}</p>
      <table class="flow">${r.accounts.map((a) => `<tr><td>${esc(a.account.name)}${a.isSalary ? ' <span class="muted">(bleibt auf Lohnkonto)</span>' : ''}</td><td class="numcell">${chf(a.total)}${diffBadge(a)}</td></tr>`).join('')}</table>
      <button class="btn ghost small" data-action="tab" data-tab="orders">Details und Abgleich</button>
    </section>
  </div>`;
}

function diffBadge(a) {
  if (a.isSalary || a.diff === null || Math.abs(a.diff) < 0.005) return '';
  return ` <span class="badge warn">${a.diff > 0 ? '+' : ''}${chf(a.diff)}</span>`;
}

function budget(r) {
  const p = plan();
  const socialRows = r.social.map((s) => `
    <div class="row">
      ${textIn(`social#${s.id}.name`, s.name, { label: 'Bezeichnung', cls: 'grow' })}
      ${numIn(`social#${s.id}.rate`, s.rate, { type: 'pct', label: 'Satz in %', cls: 'w-s' })}<span class="unit">%</span>
      ${selectIn(`social#${s.id}.base`, s.base, [{ value: 'gross', label: 'vom Bruttolohn' }, { value: 'insured', label: 'vom versicherten Lohn' }], { label: 'Basis' })}
      ${checkIn(`social#${s.id}.taxDeductible`, s.taxDeductible, { label: 'abziehbar' })}
      ${checkIn(`social#${s.id}.pension`, s.pension, { label: 'PK-Sparen' })}
      <span class="out">${chf(s.monthly)}</span>
      <button class="icon-btn" data-action="del-social" data-id="${s.id}" aria-label="${esc(s.name)} entfernen">×</button>
    </div>`).join('');

  const itemRows = r.items.map((it) => `
    <div class="row">
      ${textIn(`items#${it.id}.name`, it.name, { label: 'Bezeichnung', cls: 'grow' })}
      ${numIn(`items#${it.id}.amount`, it.amount, { label: 'Betrag', cls: 'w-m' })}
      ${selectIn(`items#${it.id}.frequency`, it.frequency, [{ value: 'monthly', label: 'pro Monat' }, { value: 'yearly', label: 'pro Jahr' }], { label: 'Häufigkeit' })}
      ${selectIn(`items#${it.id}.account`, it.account, accountOptions(), { label: 'Konto', cls: it.account ? '' : 'invalid' })}
      ${checkIn(`items#${it.id}.wealth`, it.wealth, { label: 'Vermögen' })}
      <span class="out">${chf(it.monthly)}</span>
      <button class="icon-btn" data-action="del-item" data-id="${it.id}" aria-label="${esc(it.name)} entfernen">×</button>
    </div>`).join('');

  const a = p.allocation;
  return `
  ${warningsBlock(r)}
  <section class="card">
    <h2>Lohn</h2>
    <div class="fields">
      ${field('Bruttolohn / Monat', numIn('income.grossMonthly', p.income.grossMonthly, { label: 'Bruttolohn pro Monat' }))}
      ${field('Anzahl Monatslöhne', numIn('income.salariesPerYear', p.income.salariesPerYear, { label: 'Anzahl Monatslöhne' }))}
      ${field('Versicherter Lohn / Monat', numIn('income.insuredMonthly', p.income.insuredMonthly, { label: 'Versicherter Lohn' }), 'Basis für PK-Beiträge')}
      ${field('Spesen / Monat', numIn('income.expensesMonthly', p.income.expensesMonthly, { label: 'Spesen' }), 'steuerfrei, fliesst ins Budget')}
      ${field('Weitere steuerbare Einkünfte / Jahr', numIn('income.otherIncomeAnnual', p.income.otherIncomeAnnual, { label: 'Weitere Einkünfte' }), 'z. B. Dividenden, Zinsen')}
    </div>
  </section>
  <section class="card">
    <h2>Sozialabzüge <span class="h-sum">${chf(r.socialMonthly)} / Monat</span></h2>
    <p class="note">«abziehbar»: wird vom Lohn für die Steuer abgezogen (Lohnausweis Ziff. 9/10). «PK-Sparen»: zählt zum Vermögensaufbau.</p>
    <div class="rows">${socialRows}</div>
    <div class="row total"><span class="grow">Nettolohn / Monat</span><span class="out strong">${chf(r.netMonthly)}</span><span class="icon-spacer"></span></div>
    <button class="btn ghost small" data-action="add-social">+ Abzug</button>
  </section>
  <section class="card">
    <h2>Budgetposten <span class="h-sum">${chf(r.itemsMonthly)} / Monat</span></h2>
    <p class="note">Jährliche Beträge werden auf Monate umgerechnet. «Vermögen»: zählt zum Vermögensaufbau (z. B. BTC).</p>
    <div class="rows">${itemRows}</div>
    <button class="btn ghost small" data-action="add-item">+ Budgetposten</button>
  </section>
  <div class="grid2">
    <section class="card">
      <h2>Säule 3a <span class="h-sum">${chf(r.pillar3aMonthly)} / Monat</span></h2>
      <div class="fields">
        ${field('Betrag', selectIn('pillar3a.mode', p.pillar3a.mode, [{ value: 'max', label: `Maximum ${r.td.year}: ${chf(r.td.pillar3aMax, 0)}` }, { value: 'custom', label: 'Eigener Betrag' }], { label: '3a-Betrag' }))}
        ${p.pillar3a.mode === 'custom' ? field('Betrag / Jahr', numIn('pillar3a.annual', p.pillar3a.annual, { label: '3a pro Jahr' })) : ''}
        ${field('Konto', selectIn('pillar3a.account', p.pillar3a.account, accountOptions(), { label: '3a-Konto' }))}
      </div>
      <p class="note">Dauerauftrag 12 × ${chf(r.pillar3aMonthly)} = ${chf(r.pillar3aAnnual)} pro Jahr.</p>
    </section>
    <section class="card">
      <h2>Verteilung des Rests <span class="h-sum">${chf(r.remainder)} / Monat</span></h2>
      <div class="fields">
        ${field('Methode', selectIn('allocation.mode', a.mode, [{ value: 'target', label: 'Zielbetrag fürs Alltagskonto' }, { value: 'percent', label: 'Fester Prozentsatz investieren' }], { label: 'Methode' }))}
        ${a.mode === 'target'
          ? field('Ziel: Total auf Konto / Monat', numIn('allocation.targetAmount', a.targetAmount, { label: 'Zielbetrag' }), 'inkl. Budgetposten auf diesem Konto')
          : field('Anteil investieren', `<span class="with-unit">${numIn('allocation.percent', a.percent, { type: 'pct', label: 'Anteil' })}<span class="unit">%</span></span>`)}
        ${field('Konto für freien Betrag', selectIn('allocation.targetAccount', a.targetAccount, accountOptions(), { label: 'Konto frei verfügbar' }))}
        ${field('Konto für Investition', selectIn('allocation.investAccount', a.investAccount, accountOptions(), { label: 'Depotkonto' }))}
      </div>
      <table class="flow"><tr class="accent"><td>Vermögensaufbau (ETF)</td><td class="numcell">${chf(r.invest)}</td></tr><tr class="accent"><td>Frei zur Verfügung</td><td class="numcell">${chf(r.free)}</td></tr></table>
    </section>
  </div>
  ${r.extraSalaries ? `<section class="card">
    <h2>13. Lohn</h2>
    <div class="fields">
      ${field('Anteil ins Depot', `<span class="with-unit">${numIn('thirteenth.investPct', p.thirteenth.investPct, { type: 'pct', label: 'Anteil 13. Lohn ins Depot' })}<span class="unit">%</span></span>`)}
    </div>
    <p class="note">Netto ${chf(r.extraNet)} → ${chf(r.extraInvest)} ins Depot (einmalige Überweisung), ${chf(r.extraFree)} frei.</p>
  </section>` : ''}`;
}

function taxView(r) {
  const p = plan();
  const t = p.tax;
  const gem = findGemeinde(t.gemeinde);
  const td = taxYearData(p.year);
  const tc = r.taxable.canton;
  const tf = r.taxable.fed;
  const lineRows = tc.lines.map((l, i) => {
    const f = tf.lines[i];
    return `<tr><td>− ${esc(l.label)}</td><td class="numcell">${chf(l.amount, 0)}</td><td class="numcell">${f ? chf(f.amount, 0) : '–'}</td></tr>`;
  }).join('');
  const defaultChurch = t.confession !== 'none' ? gem.church[t.confession] : 0;
  const lucalc = 'https://steuern.lu.ch/steuererklaerung/kalkulatoren/kalkulatoren_natuerliche_personen/EinkommensVermoegenssteuern';
  return `
  ${warningsBlock(r)}
  <div class="grid2">
    <section class="card">
      <h2>Angaben ${p.year}</h2>
      <div class="fields">
        ${field('Wohngemeinde', selectIn('tax.gemeinde', t.gemeinde, LU_GEMEINDEN_2026.map((g) => ({ value: g.name, label: g.name })), { label: 'Gemeinde' }))}
        ${field('Konfession', selectIn('tax.confession', t.confession, CONFESSIONS.map((c) => ({ value: c.id, label: c.label })), { label: 'Konfession' }))}
        ${field('Reinvermögen per 31.12.', numIn('tax.wealth', t.wealth, { label: 'Reinvermögen' }), `Freibetrag ${chf(td.deductions.wealthAllowanceCanton, 0)}`)}
        ${field('Fahrkosten / Jahr', numIn('tax.commute', t.commute, { label: 'Fahrkosten' }), `max. Kanton ${chf(td.deductions.commuteMax.canton, 0)}, Bund ${chf(td.deductions.commuteMax.fed, 0)}`)}
        ${field('Auswärtige Verpflegung', selectIn('tax.meal', t.meal, [{ value: 'none', label: 'kein Abzug' }, { value: 'half', label: `halber Abzug (${chf(td.deductions.meal.half, 0)})` }, { value: 'full', label: `voller Abzug (${chf(td.deductions.meal.full, 0)})` }], { label: 'Verpflegung' }))}
        ${field('Weitere Abzüge Kanton / Jahr', numIn('tax.otherDeductionsCanton', t.otherDeductionsCanton, { label: 'Weitere Abzüge Kanton' }), 'z. B. Weiterbildung, Spenden, PK-Einkauf')}
        ${field('Weitere Abzüge Bund / Jahr', numIn('tax.otherDeductionsFed', t.otherDeductionsFed, { label: 'Weitere Abzüge Bund' }))}
        ${field('Konto für Steuerrücklage', selectIn('tax.account', t.account, accountOptions(), { label: 'Steuerkonto' }))}
      </div>
    </section>
    <section class="card">
      <h2>Steuerfüsse</h2>
      <p class="note">${esc(td.note)} Leere Felder verwenden die hinterlegten Werte.</p>
      <div class="fields">
        ${field('Kanton (Einheiten)', numIn('tax.cantonUnits', t.cantonUnits, { type: 'nnum', placeholder: String(td.cantonUnits), label: 'Einheiten Kanton' }))}
        ${field(`Gemeinde ${esc(gem.name)}`, numIn('tax.gemeindeUnits', t.gemeindeUnits, { type: 'nnum', placeholder: String(gem.units), label: 'Einheiten Gemeinde' }))}
        ${field('Kirche', numIn('tax.churchUnits', t.churchUnits, { type: 'nnum', placeholder: String(defaultChurch), label: 'Einheiten Kirche' }))}
      </div>
      <h3>Steuer manuell setzen</h3>
      <div class="fields">
        ${field('Jahressteuer (überschreibt Berechnung)', numIn('tax.override', t.override, { type: 'nnum', placeholder: 'leer = berechnen', label: 'Jahressteuer manuell' }))}
      </div>
      <p class="note">Zum Gegenprüfen im <a href="${lucalc}" target="_blank" rel="noopener">Steuerrechner Kanton Luzern</a> eingeben: steuerbares Einkommen Kanton <b>${chf(tc.taxableRounded, 0)}</b>, Bund <b>${chf(tf.taxableRounded, 0)}</b>, steuerbares Vermögen <b>${chf(r.tax.taxableWealth, 0)}</b>.</p>
    </section>
  </div>
  <div class="grid2">
    <section class="card">
      <h2>Steuerbares Einkommen</h2>
      <table class="flow tax">
        <tr class="head"><td></td><td class="numcell">Kanton</td><td class="numcell">Bund</td></tr>
        <tr><td>Nettolohn (Lohnausweis Ziff. 11)</td><td class="numcell">${chf(r.netSalaryAnnual, 0)}</td><td class="numcell">${chf(r.netSalaryAnnual, 0)}</td></tr>
        ${p.income.otherIncomeAnnual ? `<tr><td>+ Weitere Einkünfte</td><td class="numcell">${chf(p.income.otherIncomeAnnual, 0)}</td><td class="numcell">${chf(p.income.otherIncomeAnnual, 0)}</td></tr>` : ''}
        ${lineRows}
        <tr class="sub"><td>Steuerbares Einkommen</td><td class="numcell">${chf(tc.taxableRounded, 0)}</td><td class="numcell">${chf(tf.taxableRounded, 0)}</td></tr>
      </table>
    </section>
    <section class="card">
      <h2>Steuern ${p.year} <span class="h-sum">${chf(r.tax.total, 0)}</span></h2>
      <table class="flow">
        ${r.tax.lines.map((l) => `<tr><td>${esc(l.label)}</td><td class="numcell">${chf(l.amount, 0)}</td></tr>`).join('')}
        <tr class="sub"><td>Total berechnet</td><td class="numcell">${chf(r.tax.total, 0)}</td></tr>
        ${r.taxOverridden ? `<tr class="accent"><td>Verwendet (manuell)</td><td class="numcell">${chf(r.annualTax, 0)}</td></tr>` : ''}
        <tr><td>Rücklage pro Monat</td><td class="numcell">${chf(r.taxReserveMonthly)}</td></tr>
        <tr><td class="muted">Anteil am Bruttolohn</td><td class="numcell muted">${pct(r.grossAnnual ? r.annualTax / r.grossAnnual : 0)}</td></tr>
      </table>
      <p class="note">Schätzung für Alleinstehende ohne Kinder. Tarife Kanton Luzern (§ 57 StG) und Bund (Art. 36 DBG), mit dem Steuerrechner der ESTV abgeglichen.</p>
    </section>
  </div>`;
}

function orders(r) {
  const p = plan();
  const list = [...r.accounts].sort((a, b) => Number(a.isSalary) - Number(b.isSalary));
  const cards = list.map((a) => {
    const status = a.isSalary
      ? '<span class="badge">Lohnkonto</span>'
      : a.bank === null ? '<span class="badge">nicht erfasst</span>'
      : Math.abs(a.diff) < 0.005 ? '<span class="badge ok">umgesetzt</span>'
      : `<span class="badge warn">anpassen: ${chf(a.bank)} → ${chf(a.total)}</span>`;
    return `<section class="card order">
      <div class="order-head">
        <div><h3>${esc(a.account.name)}</h3>${status}</div>
        <div class="order-amount">${chf(a.total)}<span>/ Monat</span></div>
      </div>
      <table class="flow">${a.entries.map((e) => `<tr><td>${esc(e.label)}</td><td class="numcell">${chf(e.monthly)}</td></tr>`).join('')}</table>
      ${a.isSalary ? '<p class="note">Bleibt auf dem Lohnkonto für Rechnungen, LSV und eBill. Kein Dauerauftrag nötig.</p>'
        : a.account.id !== '__none__' ? `<button class="btn ghost small" data-action="mark-done" data-id="${a.account.id}">Als umgesetzt markieren</button>` : ''}
    </section>`;
  }).join('');
  const date = p.bankState.date ? new Date(p.bankState.date).toLocaleDateString('de-CH') : null;
  return `
  ${warningsBlock(r)}
  <section class="card">
    <h2>Daueraufträge ab ${esc(accountName(p.salaryAccount))}</h2>
    <p class="note">Nach einer Budgetänderung zeigt jedes Konto, wie der Dauerauftrag bei der Bank anzupassen ist. Danach «umgesetzt» markieren.${date ? ` Letzter Abgleich: ${date}.` : ''}</p>
    <div class="actions">
      <button class="btn" data-action="mark-all">Alle als umgesetzt markieren</button>
      <button class="btn ghost" data-action="copy-orders">Als Text kopieren</button>
    </div>
    ${r.extraSalaries ? `<p class="note">Einmalig nach dem 13. Lohn: ${chf(r.extraInvest)} auf ${esc(accountName(p.allocation.investAccount))} überweisen.</p>` : ''}
  </section>
  <div class="grid2">${cards}</div>`;
}

function investView(r) {
  const p = plan();
  const inv = p.invest;
  const groups = inv.groups.map((g) => {
    const rows = g.positions.map((pos) => {
      const c = r.positions.find((x) => x.id === pos.id);
      return `<div class="row">
        ${textIn(`invest.groups#${g.id}.positions#${pos.id}.name`, pos.name, { label: 'Position', cls: 'grow' })}
        ${textIn(`invest.groups#${g.id}.positions#${pos.id}.isin`, pos.isin, { label: 'ISIN / Ticker', placeholder: 'ISIN / Ticker', cls: 'w-l' })}
        ${numIn(`invest.groups#${g.id}.positions#${pos.id}.weight`, pos.weight, { type: 'pct', label: 'Anteil in der Region', cls: 'w-s' })}<span class="unit">%</span>
        <span class="out muted">${pct(c?.share || 0)}</span>
        <span class="out">${chf(c?.monthly || 0)}</span>
        <button class="icon-btn" data-action="del-pos" data-group="${g.id}" data-id="${pos.id}" aria-label="${esc(pos.name)} entfernen">×</button>
      </div>`;
    }).join('');
    return `<section class="card">
      <div class="row group-head">
        ${textIn(`invest.groups#${g.id}.name`, g.name, { label: 'Region', cls: 'grow strong' })}
        ${numIn(`invest.groups#${g.id}.weight`, g.weight, { type: 'pct', label: 'Gewicht der Region', cls: 'w-s' })}<span class="unit">%</span>
        <span class="out">${chf(r.investNet * (g.weight || 0))}</span>
        <button class="icon-btn" data-action="del-group" data-id="${g.id}" aria-label="${esc(g.name)} entfernen">×</button>
      </div>
      <div class="rows">${rows}</div>
      <button class="btn ghost small" data-action="add-pos" data-id="${g.id}">+ Position</button>
    </section>`;
  }).join('');
  return `
  ${warningsBlock(r)}
  <section class="kpis">
    ${kpi('Investition / Monat', chf(r.invest), esc(accountName(p.allocation.investAccount)), 'accent')}
    ${kpi('Davon in ETF', chf(r.investNet), `${pct(1 - r.reservePct, 0)} der Investition`)}
    ${kpi('Depotreserve', chf(r.investReserve), `${pct(r.reservePct, 0)} bleibt als Cash im Depot`)}
    ${kpi('13. Lohn ins Depot', chf(r.extraInvest), 'einmalig, gleiche Aufteilung')}
  </section>
  <section class="card">
    <div class="fields">${field('Depotreserve', `<span class="with-unit">${numIn('invest.reservePct', inv.reservePct, { type: 'pct', label: 'Depotreserve' })}<span class="unit">%</span></span>`, 'Anteil, der nicht investiert wird')}</div>
  </section>
  ${groups}
  <button class="btn ghost" data-action="add-group">+ Region</button>
  <section class="card">
    <h2>Kaufplan pro Monat</h2>
    <table class="flow">
      <tr class="head"><td>Position</td><td class="numcell">Anteil</td><td class="numcell">Monat</td><td class="numcell">13. Lohn</td></tr>
      ${r.positions.map((x) => `<tr><td>${esc(x.name)} <span class="muted">${esc(x.isin || '')}</span></td><td class="numcell">${pct(x.share)}</td><td class="numcell">${chf(x.monthly)}</td><td class="numcell">${chf(x.extra)}</td></tr>`).join('')}
      <tr class="sub"><td>Total ETF</td><td class="numcell">${pct(r.positions.reduce((s, x) => s + x.share, 0))}</td><td class="numcell">${chf(r.investNet)}</td><td class="numcell">${chf(r.extraInvest * (1 - r.reservePct))}</td></tr>
    </table>
  </section>`;
}

const rangeDays = () => RANGES.find(([k]) => k === etfRange)[1];

async function loadEtf() {
  if (tab !== 'etf' || etf.loading || Date.now() - etf.loadedAt < 10 * 60000) return;
  etf.loading = true;
  try {
    const res = await fetch('./data/etf.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    etf.data = parseEtfData(await res.json());
    etf.error = false;
    etf.loadedAt = Date.now();
  } catch (err) {
    console.error('Kursdaten konnten nicht geladen werden', err);
    etf.error = true;
  }
  etf.loading = false;
  render();
}

function etfView() {
  const d = etf.data;
  if (!d) {
    return `<section class="card"><h2>ETF-Tracker</h2>${etf.error
      ? '<p class="note">Kursdaten konnten nicht geladen werden. Prüfe die Internetverbindung.</p><button class="btn ghost small" data-action="etf-retry">Erneut versuchen</button>'
      : '<p class="note">Kurse werden geladen …</p>'}</section>`;
  }
  const stand = new Date(d.updated).toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' });
  const old = Date.now() - d.now > 5 * 86400000;
  const main = document.querySelector('main');
  const inner = Math.min(1100, main ? main.clientWidth : window.innerWidth) - (window.innerWidth <= 560 ? 24 : 32);
  const cols = Math.max(1, Math.floor((inner + 16) / 336));
  const width = (inner - 16 * (Math.min(cols, d.etfs.length) - 1)) / Math.min(cols, d.etfs.length) - 34;
  return `
  ${old ? `<div class="warnings"><div class="warning warn"><span class="wicon" aria-hidden="true">!</span><span>Die Kurse wurden seit dem ${esc(stand)} nicht mehr aktualisiert.</span></div></div>` : ''}
  <section class="card">
    <h2>Kurse und Veränderungen</h2>
    <p class="note">Stand: ${esc(stand)}. Veränderung des aktuellen Kurses gegenüber dem jeweiligen Referenzkurs (klein darunter), in der Währung des Titels.</p>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Kurse und Veränderungen">
      <table class="flow etf-table">
        <tr class="head"><td>Titel</td><td class="numcell">Aktuell</td>${REFS.map(([, l]) => `<td class="numcell">${l}</td>`).join('')}</tr>
        ${d.etfs.map((e) => `<tr><td><b>${esc(e.name)}</b><small>${esc(e.symbol)}</small></td>
          <td class="numcell"><b>${chf(e.metrics.price)} ${esc(e.currency)}</b><small>${chDate(e.metrics.date)}</small></td>
          ${REFS.map(([k]) => `<td class="numcell">${changeHtml(e.metrics.price, e.metrics.refs[k])}<small>${e.metrics.refs[k] === null ? '' : chf(e.metrics.refs[k])}</small></td>`).join('')}</tr>`).join('')}
      </table>
    </div>
  </section>
  <div class="range" role="group" aria-label="Zeitraum der Diagramme">
    ${RANGES.map(([k]) => `<button class="tab${k === etfRange ? ' active' : ''}" aria-pressed="${k === etfRange}" data-action="etf-range" data-range="${k}">${k}</button>`).join('')}
  </div>
  <div class="grid2">
    ${d.etfs.map((e) => `<section class="card">
      <h2>${esc(e.name)} <span class="h-sum">${chf(e.metrics.price)} ${esc(e.currency)}</span></h2>
      ${priceChart(e, rangeDays(), d.now, width)}
    </section>`).join('')}
  </div>
  <p class="note">Schlusskurse von Yahoo Finance, Mo–Fr automatisch aktualisiert. Der letzte Kurs kann ein Zwischenstand des laufenden Handelstags sein.</p>`;
}

function forecast(r) {
  const p = plan();
  const pr = p.projection;
  const f = r.projection;
  return `
  <section class="kpis">
    ${kpi('Vermögensaufbau / Jahr', chf(r.wealthAnnual, 0), `${chf(r.wealthAnnual / 12, 0)} / Monat`, 'accent')}
    ${kpi('Sparquote', pct(r.savingsRate), `ohne PK ${pct(r.savingsRateExclPk)}`)}
    ${kpi(`Vermögen in ${pr.years} Jahren`, chf(f.final, 0), `real ${chf(f.finalReal, 0)}`)}
    ${kpi('Ertrag pro Jahr am Ende', chf(f.yearlyReturnAtEnd, 0), `bei ${pct(pr.returnRate)} Rendite`)}
  </section>
  <div class="grid2">
    <section class="card">
      <h2>Annahmen</h2>
      <div class="fields">
        ${field('Startvermögen', numIn('projection.startWealth', pr.startWealth, { label: 'Startvermögen' }))}
        ${field('Rendite p. a.', `<span class="with-unit">${numIn('projection.returnRate', pr.returnRate, { type: 'pct', label: 'Rendite' })}<span class="unit">%</span></span>`)}
        ${field('Inflation p. a.', `<span class="with-unit">${numIn('projection.inflation', pr.inflation, { type: 'pct', label: 'Inflation' })}<span class="unit">%</span></span>`)}
        ${field('Jahre', numIn('projection.years', pr.years, { label: 'Jahre' }))}
        ${field('PK Arbeitgeber', `<span class="with-unit">${numIn('projection.employerPensionFactor', pr.employerPensionFactor, { type: 'pct', label: 'PK Arbeitgeberanteil' })}<span class="unit">%</span></span>`, 'des Arbeitnehmer-Sparbeitrags (siehe PK-Reglement)')}
      </div>
    </section>
    <section class="card">
      <h2>Vermögensaufbau pro Jahr</h2>
      <table class="flow">
        ${r.wealthParts.map((w) => `<tr><td>${esc(w.label)}</td><td class="numcell">${chf(w.amount, 0)}</td></tr>`).join('')}
        <tr class="sub"><td>Total</td><td class="numcell">${chf(r.wealthAnnual, 0)}</td></tr>
        <tr><td class="muted">Sparquote (Total / Jahresbrutto ${chf(r.grossAnnual, 0)})</td><td class="numcell muted">${pct(r.savingsRate)}</td></tr>
      </table>
    </section>
  </div>
  <section class="card">
    <h2>Prognose</h2>
    ${projectionChart(f.rows.map((x) => ({ ...x, year: p.year + x.year - 1 })), chartWidth())}
    <details>
      <summary>Tabelle anzeigen</summary>
      <table class="flow">
        <tr class="head"><td>Ende Jahr</td><td class="numcell">Einzahlungen</td><td class="numcell">Vermögen nominal</td><td class="numcell">Vermögen real</td></tr>
        ${f.rows.map((x) => `<tr><td>${p.year + x.year - 1}</td><td class="numcell">${chf(x.paid, 0)}</td><td class="numcell">${chf(x.nominal, 0)}</td><td class="numcell">${chf(x.real, 0)}</td></tr>`).join('')}
      </table>
    </details>
    <p class="note">Monatliche Einzahlung von ${chf(r.wealthAnnual / 12, 0)} mit monatlicher Verzinsung. Die Rendite ist eine Annahme, keine Prognose.</p>
  </section>`;
}

function chartWidth() {
  const main = document.querySelector('main');
  const w = main ? main.clientWidth : window.innerWidth;
  return Math.min(1066, w) - (window.innerWidth <= 560 ? 24 + 34 : 32 + 34);
}

function settings() {
  const p = plan();
  const used = (id) => p.items.some((i) => i.account === id) || [p.tax.account, p.pillar3a.account, p.allocation.targetAccount, p.allocation.investAccount, p.salaryAccount].includes(id);
  const years = Object.keys(state.plans).map(Number).sort((a, b) => a - b);
  const next = Math.max(...years) + 1;
  return `
  <div class="grid2">
    <section class="card">
      <h2>Konten</h2>
      <div class="rows">
        ${p.accounts.map((a) => `<div class="row">${textIn(`accounts#${a.id}.name`, a.name, { label: 'Kontoname', cls: 'grow' })}
          <button class="icon-btn" data-action="del-account" data-id="${a.id}" ${used(a.id) ? 'disabled title="Konto wird verwendet"' : ''} aria-label="${esc(a.name)} entfernen">×</button></div>`).join('')}
      </div>
      <button class="btn ghost small" data-action="add-account">+ Konto</button>
      <div class="fields">${field('Lohnkonto', selectIn('salaryAccount', p.salaryAccount, accountOptions(false), { label: 'Lohnkonto' }), 'Hier geht der Lohn ein. Von hier laufen die Daueraufträge.')}</div>
    </section>
    <section class="card">
      <h2>Budgetjahre</h2>
      <p class="note">Vorhanden: ${years.join(', ')}. Beim Kopieren werden Steuerfüsse und manuelle Steuer zurückgesetzt, die Tarife des neuen Jahres gelten.</p>
      <div class="actions">
        <button class="btn" data-action="copy-year" data-year="${next}">Budget ${next} aus ${state.activeYear} anlegen</button>
        ${years.length > 1 ? `<button class="btn danger ghost" data-action="del-year">Budget ${state.activeYear} löschen</button>` : ''}
      </div>
      <h2>Daten</h2>
      <p class="note">Alle Daten liegen nur im Browser dieses Geräts (localStorage). Für Backup und Gerätewechsel exportieren und auf dem anderen Gerät importieren.</p>
      <div class="actions">
        <button class="btn" data-action="export">Export (JSON)</button>
        <button class="btn ghost" data-action="import">Import</button>
        <button class="btn ghost danger" data-action="reset">Alles löschen</button>
      </div>
    </section>
  </div>
  <section class="card">
    <h2>Grundlagen</h2>
    <ul class="sources">
      <li>Kantonstarif: § 57 Abs. 1 StG Luzern (SRL 620, Stand 01.10.2026); Abzüge §§ 33, 40, 42; Vermögen §§ 52, 60.</li>
      <li>Steuereinheiten der Gemeinden 2026: steuern.lu.ch. Kanton 2026: 1.45, 2027: 1.40 (ESTV-Steuerrechner).</li>
      <li>Bundessteuer: ESTV Form. 58c (2026) und Rundschreiben Nr. 220 (Tarif 2027).</li>
      <li>Säule 3a Maximum mit PK: 2026 CHF 7'258, 2027 CHF 7'373.</li>
      <li>Berechnet werden Alleinstehende ohne Kinder. Alle Werte sind Schätzungen; massgebend ist die Veranlagung.</li>
    </ul>
  </section>`;
}

// ---------------------------------------------------------------- Ereignisse

function applyInput(el) {
  const key = el.dataset.key;
  const value = readInput(el);
  if (key === '@activeYear') {
    state.activeYear = value;
  } else {
    setPath(plan(), key, value);
  }
  persist();
}

app.addEventListener('input', (e) => {
  const el = e.target.closest('[data-key]');
  if (!el || el.tagName === 'SELECT' || el.type === 'checkbox') return;
  applyInput(el);
  render();
});
app.addEventListener('change', (e) => {
  const el = e.target.closest('[data-key]');
  if (!el) return;
  if (el.tagName === 'SELECT' || el.type === 'checkbox') {
    applyInput(el);
    render();
  }
});
app.addEventListener('focusout', (e) => {
  // Nach dem Verlassen eines Feldes formatierten Wert anzeigen
  if (e.target.matches?.('input[data-key]')) requestAnimationFrame(render);
});

const fileInput = document.createElement('input');
fileInput.type = 'file';
fileInput.accept = 'application/json,.json';
fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  if (!file) return;
  try {
    const next = normalizeState(JSON.parse(await file.text()));
    if (!state.isExample && !confirm('Die aktuellen Daten auf diesem Gerät werden durch die Datei ersetzt. Fortfahren?')) return;
    state = next;
    persist();
    showToast(`Import erfolgreich: ${Object.keys(state.plans).length} Budgetjahr(e).`);
  } catch (err) {
    alert(`Import fehlgeschlagen: ${err.message}`);
  }
});

const actions = {
  tab: (el) => { tab = el.dataset.tab; history.replaceState(null, '', `#${tab}`); render(); window.scrollTo(0, 0); loadEtf(); },
  'sankey-period': (el) => { sankeyYearly = el.dataset.yearly === 'true'; },
  'sankey-toggle': (el) => {
    sankeyOpen = new Set(openCategories(sankeyOpen, chartWidth()));
    if (!sankeyOpen.delete(el.dataset.id)) sankeyOpen.add(el.dataset.id);
  },
  'etf-range': (el) => { etfRange = el.dataset.range; },
  'etf-retry': () => { loadEtf(); },
  export: () => { exportFile(state); },
  import: () => fileInput.click(),
  'dismiss-example': () => { state.isExample = false; persist(); render(); },
  'add-social': () => { plan().social.push({ id: uid(), name: 'Neuer Abzug', rate: 0, base: 'gross', taxDeductible: true, pension: false }); },
  'del-social': (el) => { plan().social = plan().social.filter((s) => s.id !== el.dataset.id); },
  'add-item': () => { plan().items.push({ id: uid(), name: 'Neuer Posten', amount: 0, frequency: 'monthly', account: plan().salaryAccount, wealth: false }); },
  'del-item': (el) => { plan().items = plan().items.filter((i) => i.id !== el.dataset.id); },
  'add-account': () => { plan().accounts.push({ id: uid(), name: 'Neues Konto' }); },
  'del-account': (el) => { plan().accounts = plan().accounts.filter((a) => a.id !== el.dataset.id); delete plan().bankState.amounts[el.dataset.id]; },
  'add-group': () => { plan().invest.groups.push({ id: uid(), name: 'Neue Region', weight: 0, positions: [{ id: uid(), name: 'Neuer ETF', weight: 1, isin: '' }] }); },
  'del-group': (el) => { plan().invest.groups = plan().invest.groups.filter((g) => g.id !== el.dataset.id); },
  'add-pos': (el) => { getPath(plan(), `invest.groups#${el.dataset.id}`).positions.push({ id: uid(), name: 'Neuer ETF', weight: 0, isin: '' }); },
  'del-pos': (el) => { const g = getPath(plan(), `invest.groups#${el.dataset.group}`); g.positions = g.positions.filter((x) => x.id !== el.dataset.id); },
  'mark-done': (el) => {
    const a = computePlan(plan()).accounts.find((x) => x.account.id === el.dataset.id);
    if (a) { plan().bankState.amounts[a.account.id] = round2(a.total); plan().bankState.date = new Date().toISOString(); }
  },
  'mark-all': () => {
    for (const a of computePlan(plan()).accounts) if (!a.isSalary && a.account.id !== '__none__') plan().bankState.amounts[a.account.id] = round2(a.total);
    plan().bankState.date = new Date().toISOString();
  },
  'copy-orders': async () => {
    const r = computePlan(plan());
    const lines = r.accounts.filter((a) => !a.isSalary).map((a) => `${a.account.name}: ${chf(a.total)}${a.diff ? ` (bisher ${chf(a.bank)})` : ''}`);
    const text = `Daueraufträge ${plan().year} ab ${accountName(plan().salaryAccount)}\n${lines.join('\n')}`;
    try { await navigator.clipboard.writeText(text); showToast('In die Zwischenablage kopiert.'); } catch { prompt('Text kopieren:', text); }
    return 'no-render';
  },
  'copy-year': (el) => {
    const y = Number(el.dataset.year);
    state.plans[y] = copyPlanToYear(plan(), y);
    state.activeYear = y;
    showToast(`Budget ${y} angelegt.`);
  },
  'del-year': () => {
    if (!confirm(`Budget ${state.activeYear} endgültig löschen?`)) return 'no-render';
    delete state.plans[state.activeYear];
    state.activeYear = Math.max(...Object.keys(state.plans).map(Number));
  },
  reset: () => {
    if (!confirm('Alle Daten auf diesem Gerät löschen und mit Beispieldaten neu starten? Vorher exportieren!')) return 'no-render';
    state = emptyState();
  },
};
const round2 = (x) => Math.round(x * 100) / 100;

app.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.action];
  if (!fn) return;
  const res = await fn(el);
  if (res === 'no-render') return;
  if (!['tab', 'export', 'import', 'etf-range', 'etf-retry', 'sankey-period', 'sankey-toggle'].includes(el.dataset.action)) persist();
  render();
});

window.addEventListener('hashchange', () => {
  const h = location.hash.slice(1);
  if (TABS.some(([k]) => k === h) && h !== tab) { tab = h; render(); loadEtf(); }
});

bindChartHover(app);
bindSankeyHover(app);
bindPriceHover(app, () => ({ data: etf.data, days: rangeDays() }));
render();
document.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
loadEtf();
document.addEventListener('visibilitychange', () => { if (!document.hidden) loadEtf(); });
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 150); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service Worker nicht registriert', err));
}

// Für Tests / Konsole
window.__budget = { get state() { return state; }, computePlan, monthlyOf };
