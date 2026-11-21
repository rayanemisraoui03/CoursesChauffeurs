import { PAY_TYPES, CUT_RATE } from "./config.js";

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

// Calcule les totaux brut et net à partir d'une liste de courses
export function summarize(list) {
  const by = {};
  for (const t of PAY_TYPES) by[t.id] = { n: 0, brut: 0, cut: 0, net: 0 };
  for (const c of list) {
    const r = by[c.pay_type];
    if (!r) continue;
    r.n += 1;
    r.brut += Number(c.amount);
  }
  let brut = 0, cut = 0;
  for (const t of PAY_TYPES) {
    const r = by[t.id];
    r.brut = round(r.brut);
    r.cut = t.cut ? round(r.brut * CUT_RATE) : 0;
    r.net = round(r.brut - r.cut);
    brut += r.brut;
    cut += r.cut;
  }
  return { by, n: list.length, brut: round(brut), cut: round(cut), net: round(brut - cut) };
}

const round = (n) => Math.round(n * 100) / 100;

export const money = (n) =>
  new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" }).format(n);

export const time = (d) => new Date(d).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" });
export const dayTime = (d) =>
  new Date(d).toLocaleDateString("fr-CA", { weekday: "short", day: "numeric" }) + " " + time(d);
