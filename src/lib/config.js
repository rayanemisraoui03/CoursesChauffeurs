// Réglages communs de l'application

// Les chauffeurs se connectent avec un nom d'utilisateur et un code.
// En coulisse, Supabase a besoin d'une adresse courriel : on la fabrique
// avec ce domaine réservé (aucun courriel n'est jamais envoyé).
// Doit être identique dans supabase/functions/create-driver/index.ts
export const LOGIN_DOMAIN = "chauffeurs.invalid";

export const usernameToEmail = (u) => `${u.trim().toLowerCase()}@${LOGIN_DOMAIN}`;

// Types de paiement. `cut: true` = type avec un pourcentage de déduction (couleur orange).
// Les pourcentages et les frais par course sont dans RULES, plus bas.
export const PAY_TYPES = [
  { id: "comptant", label: "Comptant", full: "Comptant", cut: false },
  { id: "interac", label: "Interac", full: "Interac", cut: false },
  { id: "gouv", label: "Coupon gouv.", full: "Coupon gouvernement", cut: true },
  { id: "loyal", label: "Coupon Loyal", full: "Coupon Loyal", cut: false },
  { id: "poste", label: "Postes Canada", full: "Postes Canada", cut: true },
  { id: "sto", label: "STO", full: "STO", cut: true },
  { id: "tal", label: "TAL", full: "TAL", cut: true },
  { id: "tad", label: "TAD", full: "TAD", cut: true },
];
export const TYPE = Object.fromEntries(PAY_TYPES.map((t) => [t.id, t]));

// Règles de déduction, datées. Une course utilise la règle en vigueur à sa date.
// rates : pourcentage retiré par type
// fee : montant fixe retiré par course, seulement pour les types de feeTypes
export const RULES = [
  { from: null, rates: { gouv: 0.10, poste: 0.10, tal: 0.10, tad: 0.10 }, fee: 0, feeTypes: [] },
  // À partir du lundi 16 novembre 2026 : Postes Canada à 20 %, STO à 10 %, 1,05 $ par course TAD, TAL et STO
  { from: "2026-11-16T00:00:00", rates: { gouv: 0.10, poste: 0.20, sto: 0.10, tal: 0.10, tad: 0.10 }, fee: 1.05, feeTypes: ["tad", "tal", "sto"] },
];

export function ruleFor(date) {
  const t = new Date(date).getTime();
  let rule = RULES[0];
  for (const r of RULES) if (r.from && t >= new Date(r.from).getTime()) rule = r;
  return rule;
}

// Texte qui explique la règle (pour l'écran et le PDF)
export function ruleText(rule) {
  const groups = {};
  for (const [id, r] of Object.entries(rule.rates)) (groups[r] ||= []).push(TYPE[id].full);
  const parts = Object.entries(groups).sort((a, b) => a[0] - b[0])
    .map(([r, names]) => `${Math.round(r * 100)} % sur ${names.join(", ")}`);
  if (rule.fee && rule.feeTypes.length) {
    parts.push(`${rule.fee.toFixed(2).replace(".", ",")} $ par course sur ${rule.feeTypes.map((id) => TYPE[id].full).join(", ")}`);
  }
  return "Déductions : " + parts.join(" · ") + ".";
}
