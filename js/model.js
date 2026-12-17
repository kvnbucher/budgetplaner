// Datenmodell, Beispieldaten, lokale Speicherung, Import/Export.
export const SCHEMA = 1;
const STORAGE_KEY = 'budgetplaner.v1';

export const uid = () => Math.random().toString(36).slice(2, 9);

/** Neutrales Beispiel, damit die öffentliche App keine persönlichen Daten enthält. */
export function examplePlan(year = new Date().getFullYear() + 1) {
  const acc = (name) => ({ id: uid(), name });
  const lohn = acc('Lohnkonto');
  const alltag = acc('Alltagskonto');
  const steuern = acc('Steuerkonto');
  const ferien = acc('Ferienkonto');
  const vorsorge = acc('3a-Vorsorge');
  const depot = acc('Depot');
  const item = (name, amount, account, extra = {}) => ({ id: uid(), name, amount, frequency: 'monthly', account: account.id, wealth: false, ...extra });
  return {
    year,
    income: { grossMonthly: 6500, salariesPerYear: 13, insuredMonthly: 4300, expensesMonthly: 0, otherIncomeAnnual: 0 },
    social: [
      { id: uid(), name: 'AHV/IV/EO', rate: 0.053, base: 'gross', taxDeductible: true, pension: false },
      { id: uid(), name: 'ALV', rate: 0.011, base: 'gross', taxDeductible: true, pension: false },
      { id: uid(), name: 'NBU', rate: 0.01, base: 'gross', taxDeductible: true, pension: false },
      { id: uid(), name: 'Pensionskasse', rate: 0.05, base: 'insured', taxDeductible: true, pension: true },
    ],
    accounts: [lohn, alltag, steuern, ferien, vorsorge, depot],
    salaryAccount: lohn.id,
    items: [
      item('Miete', 1500, lohn),
      item('Krankenkasse', 350, lohn),
      item('Handy & Internet', 60, lohn),
      item('Serafe', 335, lohn, { frequency: 'yearly' }),
      item('Lebensmittel', 500, alltag),
      item('Mobilität', 90, alltag),
      item('Ferien', 300, ferien),
    ],
    pillar3a: { mode: 'max', annual: 0, account: vorsorge.id },
    tax: {
      account: steuern.id, gemeinde: 'Luzern', confession: 'none', wealth: 0, commute: 0, meal: 'none',
      otherDeductionsCanton: 0, otherDeductionsFed: 0, cantonUnits: null, gemeindeUnits: null, churchUnits: null, override: null,
    },
    allocation: { mode: 'target', targetAccount: alltag.id, targetAmount: 1000, percent: 0.8, investAccount: depot.id },
    thirteenth: { investPct: 1 },
    invest: defaultInvest(),
    projection: { startWealth: 0, returnRate: 0.04, inflation: 0.01, years: 15, employerPensionFactor: 1 },
    bankState: { amounts: {}, date: null },
  };
}

export function defaultInvest() {
  const pos = (name, weight) => ({ id: uid(), name, weight, isin: '' });
  return {
    reservePct: 0.1,
    groups: [
      { id: uid(), name: 'Schweiz', weight: 0.5, positions: [pos('SPI', 1)] },
      { id: uid(), name: 'Developed Markets', weight: 0.3, positions: [pos('MSCI World', 0.7), pos('MSCI Europe', 0.3)] },
      { id: uid(), name: 'Emerging Markets', weight: 0.2, positions: [pos('MSCI Emerging Markets', 1)] },
    ],
  };
}

export function emptyState() {
  const plan = examplePlan();
  return { schema: SCHEMA, activeYear: plan.year, plans: { [plan.year]: plan }, isExample: true };
}

/** Prüft und ergänzt einen importierten Zustand. Wirft bei ungültigen Daten. */
export function normalizeState(raw) {
  if (!raw || typeof raw !== 'object' || !raw.plans || typeof raw.plans !== 'object') throw new Error('Keine gültige Budgetplaner-Datei.');
  if (raw.schema > SCHEMA) throw new Error('Die Datei stammt aus einer neueren Version der App.');
  const years = Object.keys(raw.plans);
  if (!years.length) throw new Error('Die Datei enthält kein Budget.');
  for (const y of years) raw.plans[y] = normalizePlan(raw.plans[y], Number(y));
  if (!raw.plans[raw.activeYear]) raw.activeYear = Number(years.sort().at(-1));
  raw.schema = SCHEMA;
  return raw;
}

function normalizePlan(p, year) {
  const base = examplePlan(year);
  const out = { ...base, ...p, year };
  for (const key of ['income', 'pillar3a', 'tax', 'allocation', 'thirteenth', 'projection', 'bankState']) out[key] = { ...base[key], ...(p[key] || {}) };
  out.bankState.amounts = { ...(out.bankState.amounts || {}) };
  for (const key of ['social', 'items', 'accounts']) if (!Array.isArray(out[key])) out[key] = base[key];
  if (!out.invest || !Array.isArray(out.invest.groups)) out.invest = defaultInvest();
  for (const arr of [out.social, out.items, out.accounts, out.invest.groups]) for (const x of arr) x.id ||= uid();
  for (const g of out.invest.groups) for (const pos of (g.positions ||= [])) pos.id ||= uid();
  return out;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalizeState(JSON.parse(raw));
  } catch (e) {
    console.error('Gespeicherte Daten konnten nicht gelesen werden', e);
  }
  return emptyState();
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function exportFile(state) {
  const data = { ...state, exportedAt: new Date().toISOString() };
  delete data.isExample;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `budgetplanung-${state.activeYear}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/** Legt ein Folgejahr als Kopie an (Bankstand bleibt, Tarifjahr wechselt). */
export function copyPlanToYear(plan, year) {
  const copy = structuredClone(plan);
  copy.year = year;
  copy.tax.cantonUnits = null;
  copy.tax.gemeindeUnits = null;
  copy.tax.churchUnits = null;
  copy.tax.override = null;
  return copy;
}

// --- Pfad-Helfer: "income.grossMonthly", "items#abc.amount", "invest.groups#g1.positions#p1.weight"
export function getPath(obj, path) {
  return resolve(obj, path, false);
}
export function setPath(obj, path, value) {
  return resolve(obj, path, true, value);
}
function resolve(obj, path, write, value) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length; i++) {
    const [key, id] = parts[i].split('#');
    const last = i === parts.length - 1;
    if (id !== undefined) {
      cur = cur[key].find((x) => x.id === id);
      if (!cur) return undefined;
      if (last) return cur;
    } else if (last) {
      if (write) cur[key] = value;
      return cur[key];
    } else {
      cur = cur[key];
    }
    if (cur === undefined || cur === null) return undefined;
  }
  return cur;
}
