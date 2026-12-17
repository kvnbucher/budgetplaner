// Steuerdaten Kanton Luzern + direkte Bundessteuer (Alleinstehende, ohne Kinder).
// Quellen und Prüfung siehe README.md. Alle Werte lassen sich in der App übersteuern.

// Einkommenssteuertarif § 57 Abs. 1 StG LU (Stand 01.10.2026), Steuer je Einheit.
// [ab Einkommen, Satz in % für den Teil darüber]
export const LU_INCOME_TARIFF_SINGLE = {
  brackets: [
    [0, 0], [9900, 0.5], [12300, 1], [15500, 2], [16700, 3], [17900, 4],
    [20800, 4.5], [25100, 5], [110100, 5.25], [163900, 5.5], [190100, 5.8],
  ],
  flatFrom: 2096800, // darüber 5.7 % des gesamten Einkommens
  flatPct: 5.7,
};

// Direkte Bundessteuer, Tarif Art. 36 Abs. 1 DBG (Alleinstehende).
// [ab Einkommen, Steuer für diesen Betrag, CHF je weitere 100]
const FED_2026 = [
  [15200, 0, 0.77], [33200, 138.6, 0.88], [43500, 229.2, 2.64], [58000, 612.0, 2.97],
  [76200, 1152.5, 5.94], [82100, 1502.95, 6.6], [108900, 3271.75, 8.8],
  [141500, 6140.55, 11.0], [185100, 10936.55, 13.2], [793900, 91298.15, 11.5],
];
const FED_2027 = [
  [15300, 0, 0.77], [33400, 139.35, 0.88], [43700, 229.95, 2.64], [58300, 615.35, 2.97],
  [76500, 1155.85, 5.94], [82400, 1506.3, 6.6], [109400, 3288.3, 8.8],
  [142200, 6174.7, 11.0], [185900, 10981.7, 13.2], [797500, 91712.5, 11.5],
];

// Gemeinden Kanton Luzern: [Name, Gemeinde-Einheiten, Kirche röm.-kath., ev.-ref., christkath.]
// Abgeleitet aus "Steuereinheiten 2026" (steuern.lu.ch): Total "Andere/keine" minus Staatssteuer 1.45.
export const LU_GEMEINDEN_2026 = [
  ["Adligenswil", 1.85, 0.22, 0.25, 0.31],
  ["Aesch", 1.8, 0.35, 0.22, 0.31],
  ["Alberswil", 2.15, 0.29, 0.35, 0.31],
  ["Altbüron", 2.3, 0.41, 0.265, 0.31],
  ["Altishofen", 1.85, 0.28, 0.265, 0.31],
  ["Ballwil", 1.5, 0.25, 0.22, 0.31],
  ["Beromünster", 1.85, 0.3, 0.25, 0.31],
  ["Buchrain", 1.95, 0.2565, 0.25, 0.31],
  ["Büron", 1.9, 0.35, 0.25, 0.31],
  ["Buttisholz", 1.9, 0.28, 0.25, 0.31],
  ["Dagmersellen", 1.7, 0.28, 0.265, 0.31],
  ["Dierikon", 1.85, 0.2, 0.25, 0.31],
  ["Doppleschwand", 2.3, 0.4, 0.3, 0.31],
  ["Ebikon", 2.05, 0.25, 0.25, 0.31],
  ["Egolzwil", 2.0, 0.29, 0.25, 0.31],
  ["Eich", 1.3, 0.21, 0.25, 0.31],
  ["Emmen", 2.15, 0.285, 0.25, 0.31],
  ["Entlebuch", 2.1, 0.4, 0.3, 0.31],
  ["Ermensee", 1.85, 0.28, 0.22, 0.31],
  ["Eschenbach", 1.4, 0.25, 0.22, 0.31],
  ["Escholzmatt-Marbach", 2.0, 0.38, 0.4, 0.31],
  ["Ettiswil", 2.15, 0.29, 0.35, 0.31],
  ["Fischbach", 2.1, 0.41, 0.35, 0.31],
  ["Flühli", 2.3, 0.4, 0.4, 0.31],
  ["Geuensee", 2.05, 0.33, 0.25, 0.31],
  ["Gisikon", 1.6, 0.2, 0.25, 0.31],
  ["Greppen", 1.85, 0.35, 0.25, 0.31],
  ["Grossdietwil", 2.3, 0.41, 0.265, 0.31],
  ["Grosswangen", 1.85, 0.325, 0.35, 0.31],
  ["Hasle", 2.3, 0.42, 0.4, 0.31],
  ["Hergiswil", 2.0, 0.45, 0.35, 0.31],
  ["Hildisrieden", 1.5, 0.27, 0.22, 0.31],
  ["Hitzkirch", 1.8, 0.28, 0.22, 0.31],
  ["Hochdorf", 1.9, 0.26, 0.22, 0.31],
  ["Hohenrain", 2.05, 0.4, 0.22, 0.31],
  ["Horw", 1.4, 0.25, 0.25, 0.31],
  ["Inwil", 1.6, 0.216, 0.22, 0.31],
  ["Knutwil", 2.25, 0.33, 0.25, 0.31],
  ["Kriens", 1.85, 0.25, 0.25, 0.31],
  ["Luthern", 2.4, 0.45, 0.35, 0.31],
  ["Luzern", 1.45, 0.23, 0.25, 0.31],
  ["Malters", 1.95, 0.3, 0.25, 0.31],
  ["Mauensee", 2.1, 0.25, 0.25, 0.31],
  ["Meggen", 0.9, 0.1445, 0.25, 0.31],
  ["Meierskappel", 1.7, 0.33, 0.25, 0.31],
  ["Menznau", 1.95, 0.4, 0.3, 0.31],
  ["Nebikon", 1.8, 0.28, 0.265, 0.31],
  ["Neuenkirch", 1.85, 0.28, 0.25, 0.31],
  ["Nottwil", 1.85, 0.275, 0.25, 0.31],
  ["Oberkirch", 1.65, 0.26, 0.25, 0.31],
  ["Pfaffnau", 2.3, 0.4, 0.265, 0.31],
  ["Pfaffnau-St.Urban", 2.3, 0.0, 0.265, 0.31],
  ["Rain", 1.6, 0.28, 0.22, 0.31],
  ["Reiden", 2.2, 0.32, 0.265, 0.31],
  ["Rickenbach", 1.5, 0.3, 0.25, 0.31],
  ["Roggliswil", 2.1, 0.4, 0.265, 0.31],
  ["Römerswil", 2.0, 0.45, 0.22, 0.31],
  ["Romoos", 2.2, 0.4, 0.3, 0.31],
  ["Root", 1.5, 0.2, 0.25, 0.31],
  ["Rothenburg", 1.65, 0.25, 0.25, 0.31],
  ["Ruswil", 2.0, 0.32, 0.3, 0.31],
  ["Schenkon", 1.25, 0.25, 0.25, 0.31],
  ["Schlierbach", 1.8, 0.35, 0.25, 0.31],
  ["Schongau", 2.1, 0.42, 0.22, 0.31],
  ["Schötz", 2.1, 0.26, 0.265, 0.31],
  ["Schüpfheim", 2.2, 0.35, 0.4, 0.31],
  ["Schwarzenberg", 2.1, 0.32, 0.25, 0.31],
  ["Sempach", 1.65, 0.22, 0.25, 0.31],
  ["Sursee", 1.85, 0.25, 0.25, 0.31],
  ["Triengen", 2.1, 0.255, 0.25, 0.31],
  ["Udligenswil", 1.8, 0.3, 0.25, 0.31],
  ["Ufhusen", 2.2, 0.45, 0.35, 0.31],
  ["Vitznau", 1.4, 0.25, 0.25, 0.31],
  ["Wauwil", 2.05, 0.29, 0.25, 0.31],
  ["Weggis", 1.3, 0.22, 0.25, 0.31],
  ["Werthenstein", 2.15, 0.31, 0.3, 0.31],
  ["Wikon", 2.2, 0.32, 0.265, 0.31],
  ["Willisau", 2.1, 0.33, 0.35, 0.31],
  ["Wolhusen", 2.3, 0.31, 0.3, 0.31],
  ["Zell", 1.9, 0.36, 0.35, 0.31]

].map(([name, units, rk, ref, ck]) => ({ name, units, church: { rk, ref, ck } }));

export const CONFESSIONS = [
  { id: 'none', label: 'Andere / keine' },
  { id: 'rk', label: 'Römisch-katholisch' },
  { id: 'ref', label: 'Evangelisch-reformiert' },
  { id: 'ck', label: 'Christkatholisch' },
];

// Abzüge Kanton (LU) und Bund. Werte pro Steuerjahr.
const DEDUCTIONS_BASE = {
  otherJobCosts: { pct: 0.03, min: 2000, max: 4000 }, // übrige Berufskosten, Pauschale (Bund + LU)
  meal: { full: 3200, half: 1600 }, // Verpflegung (Bund + LU)
  commuteMax: { canton: 6500, fed: 3300 }, // Fahrkosten-Maximum
  insurance: {
    // Versicherungsprämien- und Sparzinsenabzug, Alleinstehende
    canton: { withPillars: 2600, withoutPillars: 3300 },
    fed: { withPillars: 1800, withoutPillars: 2700 },
  },
  personalDeductionCanton: { pct: 0.14, limit: 50400 }, // § 42 Abs. 1e StG LU
  wealthAllowanceCanton: 62500, // § 52 StG LU, Alleinstehende
  wealthRatePerMilleCanton: 0.75, // § 60 StG LU, je Einheit
  wealthCapPerMille: 3.0, // § 62 Abs. 2 StG LU
  personalTax: 50, // Personalsteuer (gemäss ESTV-Steuerrechner)
};

export const TAX_YEARS = {
  2026: {
    year: 2026,
    cantonUnits: 1.45,
    fed: FED_2026,
    pillar3aMax: 7258,
    deductions: DEDUCTIONS_BASE,
    note: 'Steuereinheiten 2026 definitiv (steuern.lu.ch).',
  },
  2027: {
    year: 2027,
    cantonUnits: 1.40,
    fed: FED_2027,
    pillar3aMax: 7373,
    deductions: DEDUCTIONS_BASE,
    note: 'Kanton 1.40 Einheiten gemäss ESTV-Steuerrechner (Stand Dez. 2026). Gemeinde-Einheiten 2027 noch nicht publiziert: Werte 2026 übernommen, bei Bedarf übersteuern.',
  },
};

export function taxYearData(year) {
  if (TAX_YEARS[year]) return TAX_YEARS[year];
  const years = Object.keys(TAX_YEARS).map(Number).sort((a, b) => a - b);
  const fallback = year < years[0] ? years[0] : years[years.length - 1];
  return { ...TAX_YEARS[fallback], year, note: `Keine Tarifdaten für ${year} hinterlegt, Tarif ${fallback} verwendet.`, isFallback: true };
}

export function findGemeinde(name) {
  return LU_GEMEINDEN_2026.find((g) => g.name === name) || LU_GEMEINDEN_2026.find((g) => g.name === 'Luzern');
}
