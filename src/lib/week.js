import { PAY_TYPES, ruleFor } from "./config.js";

// Semaine de travail : du lundi 00 h 00 au dimanche minuit (heure du téléphone)
export function weekRange(offset = 0, now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 7 * offset);
  const end = new Date(start);
  end.setDate(end.getDate() + 7); // lundi suivant 00 h 00 (exclu)
  return { start, end };
}

const dShort = (d) => d.toLocaleDateString("fr-CA", { day: "numeric", month: "short" });

export function weekLabel(offset) {
  const { start, end } = weekRange(offset);
  const sunday = new Date(end.getTime() - 1);
  return `Lun. ${dShort(start)} → dim. ${dShort(sunday)} à minuit`;
}

export function weekName(offset) {
  if (offset === 0) return "Cette semaine";
  if (offset === 1) return "Semaine dernière";
  return `Il y a ${offset} semaines`;
}

export function todayStart() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

// Calcule les totaux brut et net à partir d'une liste de courses.
// Chaque course suit la règle de déduction en vigueur à sa date :
//   pct = pourcentage selon le type · fee = montant fixe par course (types choisis)
//   ded = pct + fee · net = brut − ded
export function summarize(list) {
  const by = {};
  for (const t of PAY_TYPES) by[t.id] = { n: 0, brut: 0, pct: 0, fee: 0, ded: 0, net: 0 };
  for (const c of list) {
    const r = by[c.pay_type];
    if (!r) continue;
    const rule = ruleFor(c.created_at || Date.now());
    const amount = Number(c.amount);
    r.n += 1;
    r.brut += amount;
    r.pct += amount * (rule.rates[c.pay_type] || 0);
    if (rule.feeTypes.includes(c.pay_type)) r.fee += rule.fee;
  }
  const tot = { brut: 0, pct: 0, fee: 0 };
  for (const t of PAY_TYPES) {
    const r = by[t.id];
    r.brut = round(r.brut);
    r.pct = round(r.pct);
    r.fee = round(r.fee);
    r.ded = round(r.pct + r.fee);
    r.net = round(r.brut - r.ded);
    r.cut = r.ded; // ancien nom, gardé pour compatibilité
    tot.brut += r.brut; tot.pct += r.pct; tot.fee += r.fee;
  }
  const ded = round(tot.pct + tot.fee);
  return { by, n: list.length, brut: round(tot.brut), pct: round(tot.pct), fee: round(tot.fee), ded, cut: ded, net: round(tot.brut - ded) };
}

const round = (n) => Math.round(n * 100) / 100;

export const money = (n) =>
  new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" }).format(n);

export const time = (d) => new Date(d).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" });
export const dayTime = (d) =>
  new Date(d).toLocaleDateString("fr-CA", { weekday: "short", day: "numeric" }) + " " + time(d);
