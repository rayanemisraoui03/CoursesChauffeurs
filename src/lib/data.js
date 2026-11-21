import { supabase } from "./supabase.js";

// Lit toutes les courses d'une période (par paquets de 1 000)
export async function fetchCourses({ driverId, start, end }) {
  const out = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    let q = supabase
      .from("courses")
      .select("id, driver_id, amount, pay_type, created_at")
      .gte("created_at", start.toISOString())
      .lt("created_at", end.toISOString())
      .order("created_at", { ascending: false })
      .order("id", { ascending: false }) // départage : aucune course sautée ni comptée deux fois
      .range(from, from + page - 1);
    if (driverId) q = q.eq("driver_id", driverId);
    const { data, error } = await q;
    if (error) throw error;
    out.push(...data);
    if (data.length < page) break;
  }
  return out;
}

export async function fetchDrivers() {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, name, username, active, on_duty, created_at")
    .eq("role", "driver")
    .order("name");
  if (error) throw error;
  return data;
}

// Message d'erreur lisible pour le chauffeur
export function niceError(e) {
  const msg = e?.message || String(e);
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return "Pas de connexion Internet. Réessayez dans un instant.";
  if (/row-level security|permission/i.test(msg)) return "Action refusée. Votre compte est peut-être désactivé.";
  return msg;
}
