// Réglages communs de l'application

// Les chauffeurs se connectent avec un nom d'utilisateur et un code.
// En coulisse, Supabase a besoin d'une adresse courriel : on la fabrique
// avec ce domaine réservé (aucun courriel n'est jamais envoyé).
// Doit être identique dans supabase/functions/create-driver/index.ts
export const LOGIN_DOMAIN = "chauffeurs.invalid";

export const usernameToEmail = (u) => `${u.trim().toLowerCase()}@${LOGIN_DOMAIN}`;

// Types de paiement. `cut: true` = déduction de 10 % dans le sommaire net.
export const PAY_TYPES = [
  { id: "comptant", label: "Comptant", full: "Comptant", cut: false },
  { id: "interac", label: "Interac", full: "Interac", cut: false },
  { id: "gouv", label: "Coupon gouv.", full: "Coupon gouvernement", cut: true },
  { id: "loyal", label: "Coupon Loyal", full: "Coupon Loyal", cut: false },
  { id: "poste", label: "Postes Canada", full: "Postes Canada", cut: true },
  { id: "sto", label: "STO", full: "STO", cut: false },
  { id: "tal", label: "TAL", full: "TAL", cut: true },
  { id: "tad", label: "TAD", full: "TAD", cut: true },
];
export const TYPE = Object.fromEntries(PAY_TYPES.map((t) => [t.id, t]));

export const CUT_RATE = 0.10;
