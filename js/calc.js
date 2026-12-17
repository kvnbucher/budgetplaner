// Budget-Berechnung. Reine Funktionen ohne DOM, damit sie testbar sind.
import { computeTaxableIncome, computeTax } from './tax.js';
import { taxYearData } from './tax-data.js';

const sum = (arr, f = (x) => x) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);
export const monthlyOf = (item) => (item.frequency === 'yearly' ? (Number(item.amount) || 0) / 12 : Number(item.amount) || 0);

export function computePlan(plan) {
  const warnings = [];
  const td = taxYearData(plan.year);
  const inc = plan.income;
  const G = Number(inc.grossMonthly) || 0;
  const I = Number(inc.insuredMonthly) || 0;
  const n = Number(inc.salariesPerYear) || 12;
  const extraSalaries = Math.max(0, n - 12);

  // --- Lohn und Sozialabzüge
  const social = plan.social.map((s) => ({ ...s, monthly: (Number(s.rate) || 0) * (s.base === 'insured' ? I : G) }));
  const socialMonthly = sum(social, (s) => s.monthly);
  const netMonthly = G - socialMonthly;
  const expensesMonthly = Number(inc.expensesMonthly) || 0;
  const grossAnnual = G * n;
  const netSalaryAnnual = grossAnnual - sum(social.filter((s) => s.taxDeductible), (s) => s.monthly) * n; // Lohnausweis Ziff. 11

  // --- Säule 3a: Daueraufträge laufen 12x pro Jahr
  const p3 = plan.pillar3a;
  const pillar3aAnnual = p3.mode === 'max' ? td.pillar3aMax : Number(p3.annual) || 0;
  if (pillar3aAnnual > td.pillar3aMax) warnings.push({ level: 'warn', text: `Säule 3a: ${pillar3aAnnual} liegt über dem Maximum ${td.pillar3aMax} für ${td.year}.` });
  const pillar3aMonthly = pillar3aAnnual / 12;

  // --- Steuern
  const t = plan.tax;
  const hasPillars = social.some((s) => s.pension) || pillar3aAnnual > 0;
  const taxable = computeTaxableIncome(
    {
      netSalary: netSalaryAnnual,
      otherIncome: Number(inc.otherIncomeAnnual) || 0,
      commute: Number(t.commute) || 0,
      meal: t.meal,
      pillar3a: Math.min(pillar3aAnnual, td.pillar3aMax),
      hasPillars,
      otherDeductionsCanton: Number(t.otherDeductionsCanton) || 0,
      otherDeductionsFed: Number(t.otherDeductionsFed) || 0,
    },
    plan.year,
  );
  const tax = computeTax({
    year: plan.year,
    taxableCanton: taxable.canton.taxable,
    taxableFed: taxable.fed.taxable,
    wealth: Number(t.wealth) || 0,
    gemeinde: t.gemeinde,
    confession: t.confession,
    cantonUnits: t.cantonUnits,
    gemeindeUnits: t.gemeindeUnits,
    churchUnits: t.churchUnits,
  });
  if (tax.isFallback) warnings.push({ level: 'info', text: tax.tariffNote });
  const taxOverridden = t.override !== null && t.override !== undefined && t.override !== '';
  const annualTax = taxOverridden ? Number(t.override) || 0 : tax.total;
  const taxReserveMonthly = annualTax / 12;

  // --- Budgetposten
  const items = plan.items.map((it) => ({ ...it, monthly: monthlyOf(it) }));
  for (const it of items) if (!it.account) warnings.push({ level: 'warn', text: `«${it.name}» ist keinem Konto zugeordnet.` });
  const itemsMonthly = sum(items, (i) => i.monthly);

  const available = netMonthly + expensesMonthly;
  const remainder = available - itemsMonthly - taxReserveMonthly - pillar3aMonthly;

  // --- Verteilung des Rests: Investition und frei verfügbarer Betrag
  const a = plan.allocation;
  let invest;
  let free;
  if (a.mode === 'percent') {
    invest = remainder * (Number(a.percent) || 0);
    free = remainder - invest;
  } else {
    const onTarget = sum(items.filter((i) => i.account === a.targetAccount), (i) => i.monthly);
    free = Math.max(0, (Number(a.targetAmount) || 0) - onTarget);
    invest = remainder - free;
    if (invest < 0) {
      invest = 0;
      free = remainder;
    }
  }
  if (remainder < 0) warnings.push({ level: 'error', text: `Budget nicht gedeckt: Es fehlen ${remainder.toFixed(2)} pro Monat.` });

  // --- 13. Lohn (und weitere): netto, einmalig
  const extraNet = netMonthly * extraSalaries;
  const extraInvest = extraNet * (Number(plan.thirteenth.investPct) || 0);
  const extraFree = extraNet - extraInvest;

  // --- ETF-Aufteilung
  const inv = plan.invest;
  const reservePct = Number(inv.reservePct) || 0;
  const investNet = invest * (1 - reservePct);
  const groupsWeight = sum(inv.groups, (g) => g.weight);
  if (inv.groups.length && Math.abs(groupsWeight - 1) > 0.0001) warnings.push({ level: 'warn', text: `ETF-Regionen ergeben ${(groupsWeight * 100).toFixed(1)} % statt 100 %.` });
  const positions = [];
  for (const g of inv.groups) {
    const pw = sum(g.positions, (p) => p.weight);
    if (g.positions.length && Math.abs(pw - 1) > 0.0001) warnings.push({ level: 'warn', text: `Positionen in «${g.name}» ergeben ${(pw * 100).toFixed(1)} % statt 100 %.` });
    for (const p of g.positions) {
      const share = (Number(g.weight) || 0) * (Number(p.weight) || 0);
      positions.push({ ...p, group: g.name, groupId: g.id, share, monthly: investNet * share, extra: extraInvest * (1 - reservePct) * share });
    }
  }

  // --- Daueraufträge pro Konto
  const byAccount = new Map(plan.accounts.map((acc) => [acc.id, { account: acc, entries: [], total: 0 }]));
  const add = (accId, label, monthly, kind) => {
    if (!accId || !byAccount.has(accId)) accId = '__none__';
    if (!byAccount.has(accId)) byAccount.set(accId, { account: { id: '__none__', name: 'Ohne Konto' }, entries: [], total: 0 });
    const e = byAccount.get(accId);
    e.entries.push({ label, monthly, kind });
    e.total += monthly;
  };
  for (const it of items) add(it.account, it.name, it.monthly, 'item');
  add(t.account, 'Steuerrücklage', taxReserveMonthly, 'tax');
  add(p3.account, 'Säule 3a', pillar3aMonthly, 'pillar3a');
  add(a.investAccount, 'Vermögensaufbau (ETF)', invest, 'invest');
  add(a.targetAccount, 'Frei zur Verfügung', free, 'free');
  const accounts = [...byAccount.values()]
    .filter((e) => e.entries.length)
    .map((e) => {
      const isSalary = e.account.id === plan.salaryAccount;
      const bank = plan.bankState?.amounts?.[e.account.id];
      return { ...e, isSalary, bank: bank ?? null, diff: bank === undefined || bank === null ? null : e.total - bank };
    });

  // --- Vermögensaufbau und Sparquote
  const pensionEmployee = sum(social.filter((s) => s.pension), (s) => s.monthly) * n;
  const pensionEmployer = pensionEmployee * (Number(plan.projection.employerPensionFactor) || 0);
  const wealthItemsMonthly = sum(items.filter((i) => i.wealth), (i) => i.monthly);
  const wealthParts = [
    { label: 'ETF-Depot (12 × monatlich)', amount: invest * 12 },
    { label: 'ETF-Depot (13. Lohn)', amount: extraInvest },
    { label: 'Säule 3a', amount: pillar3aAnnual },
    { label: 'Weitere Sparposten', amount: wealthItemsMonthly * 12 },
    { label: 'PK Sparbeitrag Arbeitnehmer', amount: pensionEmployee },
    { label: 'PK Sparbeitrag Arbeitgeber', amount: pensionEmployer },
  ];
  const wealthAnnual = sum(wealthParts, (p) => p.amount);
  const savingsRate = grossAnnual > 0 ? wealthAnnual / grossAnnual : 0;
  const savingsRateExclPk = grossAnnual > 0 ? (wealthAnnual - pensionEmployee - pensionEmployer) / grossAnnual : 0;

  const projection = project({
    start: Number(plan.projection.startWealth) || 0,
    monthly: wealthAnnual / 12,
    rate: Number(plan.projection.returnRate) || 0,
    inflation: Number(plan.projection.inflation) || 0,
    years: Math.max(1, Math.min(60, Math.round(Number(plan.projection.years) || 1))),
  });

  return {
    td, social, socialMonthly, netMonthly, expensesMonthly, available, grossAnnual, netSalaryAnnual,
    pillar3aAnnual, pillar3aMonthly, taxable, tax, annualTax, taxOverridden, taxReserveMonthly,
    items, itemsMonthly, remainder, invest, free, extraSalaries, extraNet, extraInvest, extraFree,
    reservePct, investNet, investReserve: invest * reservePct, positions,
    accounts, wealthParts, wealthAnnual, savingsRate, savingsRateExclPk, projection, warnings,
  };
}

/** Monatliche Verzinsung, Einzahlung am Monatsende (wie Excel-FV). */
export function project({ start, monthly, rate, inflation, years }) {
  const rows = [];
  let w = start;
  let paid = start;
  const r = rate / 12;
  for (let y = 1; y <= years; y++) {
    for (let m = 0; m < 12; m++) {
      w = w * (1 + r) + monthly;
      paid += monthly;
    }
    rows.push({ year: y, nominal: w, paid, real: w / Math.pow(1 + inflation, y) });
  }
  const last = rows[rows.length - 1];
  return { rows, final: last.nominal, finalReal: last.real, paid: last.paid, yearlyReturnAtEnd: last.nominal * rate };
}
