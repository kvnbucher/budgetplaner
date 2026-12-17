// Steuerberechnung Kanton Luzern (Staat, Gemeinde, Kirche, Personalsteuer, Vermögen) und direkte Bundessteuer.
// Alleinstehende ohne Kinder, Vollzeit-Steuerpflicht in einer Luzerner Gemeinde.
import { LU_INCOME_TARIFF_SINGLE, taxYearData, findGemeinde } from './tax-data.js';

const floorTo = (x, step) => Math.floor(Math.max(0, x) / step) * step;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Einfache Steuer (Steuer je Einheit) nach § 57 Abs. 1 StG LU. */
export function luSimpleIncomeTax(income, tariff = LU_INCOME_TARIFF_SINGLE) {
  const x = floorTo(income, 100); // § 57 Abs. 3: Restbeträge unter 100 Fr. fallen ausser Betracht
  if (x > tariff.flatFrom) return (x * tariff.flatPct) / 100;
  const b = tariff.brackets;
  let tax = 0;
  for (let i = 0; i < b.length; i++) {
    const [lo, rate] = b[i];
    const hi = i + 1 < b.length ? b[i + 1][0] : tariff.flatFrom;
    if (x > lo) tax += ((Math.min(x, hi) - lo) * rate) / 100;
  }
  return tax;
}

/** Direkte Bundessteuer nach Tariftabelle [ab, Basis, je weitere 100]. Beträge unter 25 Fr. werden nicht erhoben. */
export function fedIncomeTax(income, table) {
  const x = floorTo(income, 100);
  let row = null;
  for (const r of table) if (x >= r[0]) row = r;
  if (!row) return 0;
  const tax = row[1] + ((x - row[0]) / 100) * row[2];
  return tax < 25 ? 0 : tax;
}

/**
 * Steuerbares Einkommen für Kanton und Bund.
 * input: { netSalary, otherIncome, commute, meal: 'none'|'half'|'full', pillar3a, hasPillars,
 *          otherDeductionsCanton, otherDeductionsFed }
 */
export function computeTaxableIncome(input, year) {
  const d = taxYearData(year).deductions;
  const income = (input.netSalary || 0) + (input.otherIncome || 0);
  const otherJob = clamp((input.netSalary || 0) * d.otherJobCosts.pct, d.otherJobCosts.min, d.otherJobCosts.max);
  const meal = input.meal === 'full' ? d.meal.full : input.meal === 'half' ? d.meal.half : 0;
  const pillars = input.hasPillars ? 'withPillars' : 'withoutPillars';

  const side = (key) => {
    const commute = Math.min(input.commute || 0, d.commuteMax[key]);
    const insurance = d.insurance[key][pillars];
    const other = key === 'canton' ? input.otherDeductionsCanton || 0 : input.otherDeductionsFed || 0;
    const lines = [
      { label: 'Fahrkosten', amount: commute, note: (input.commute || 0) > d.commuteMax[key] ? `max. ${d.commuteMax[key]}` : '' },
      { label: 'Verpflegung', amount: meal },
      { label: 'Übrige Berufskosten (3 %)', amount: otherJob },
      { label: 'Säule 3a', amount: input.pillar3a || 0 },
      { label: 'Versicherungsprämien', amount: insurance },
      { label: 'Weitere Abzüge', amount: other },
    ];
    const net = income - lines.reduce((s, l) => s + l.amount, 0);
    let personal = 0;
    if (key === 'canton') {
      const p = d.personalDeductionCanton;
      personal = Math.max(0, (p.limit - net) * p.pct);
      lines.push({ label: 'Persönlicher Abzug', amount: personal });
    }
    const taxable = Math.max(0, net - personal);
    return { income, lines, netIncome: net, taxable, taxableRounded: floorTo(taxable, 100) };
  };
  return { canton: side('canton'), fed: side('fed') };
}

/**
 * Steuern für ein Jahr.
 * opts: { year, taxableCanton, taxableFed, wealth, gemeinde, confession, cantonUnits?, gemeindeUnits?, churchUnits? }
 */
export function computeTax(opts) {
  const td = taxYearData(opts.year);
  const d = td.deductions;
  const gem = findGemeinde(opts.gemeinde);
  const units = {
    canton: num(opts.cantonUnits, td.cantonUnits),
    gemeinde: num(opts.gemeindeUnits, gem.units),
    church: num(opts.churchUnits, opts.confession && opts.confession !== 'none' ? gem.church[opts.confession] || 0 : 0),
  };

  const simple = luSimpleIncomeTax(opts.taxableCanton);
  let incCanton = simple * units.canton;
  let incGemeinde = simple * units.gemeinde;
  let incChurch = simple * units.church;
  // § 62 Abs. 1: Gesamtbelastung Einkommen max. 22.8 % des steuerbaren Einkommens
  const incTotal = incCanton + incGemeinde + incChurch;
  const incCap = floorTo(opts.taxableCanton, 100) * 0.228;
  if (incTotal > incCap && incTotal > 0) {
    const f = incCap / incTotal;
    incCanton *= f; incGemeinde *= f; incChurch *= f;
  }

  const taxableWealth = floorTo((opts.wealth || 0) - d.wealthAllowanceCanton, 1000);
  const simpleWealth = (taxableWealth * d.wealthRatePerMilleCanton) / 1000;
  let wealthTax = simpleWealth * (units.canton + units.gemeinde + units.church);
  wealthTax = Math.min(wealthTax, (taxableWealth * d.wealthCapPerMille) / 1000);

  const fed = fedIncomeTax(opts.taxableFed, td.fed);
  const personal = d.personalTax;

  const lines = [
    { key: 'canton', label: `Staatssteuer (${fmtU(units.canton)} Einh.)`, amount: incCanton },
    { key: 'gemeinde', label: `Gemeindesteuer ${gem.name} (${fmtU(units.gemeinde)} Einh.)`, amount: incGemeinde },
    { key: 'church', label: `Kirchensteuer (${fmtU(units.church)} Einh.)`, amount: incChurch },
    { key: 'personal', label: 'Personalsteuer', amount: personal },
    { key: 'wealth', label: 'Vermögenssteuer Kanton/Gemeinde', amount: wealthTax },
    { key: 'fed', label: 'Direkte Bundessteuer', amount: fed },
  ];
  const total = lines.reduce((s, l) => s + l.amount, 0);
  return { year: opts.year, tariffNote: td.note, isFallback: !!td.isFallback, gemeinde: gem.name, units, simple, taxableWealth, lines, total };
}

function num(v, fallback) {
  return v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? fallback : Number(v);
}
function fmtU(u) {
  return (Math.round(u * 10000) / 10000).toString();
}
