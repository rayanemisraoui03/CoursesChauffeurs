import { supabase } from "./supabase.js";

// Zones visibles : carte Loyal (owner vide) + carte personnelle du chauffeur.
// Pour le gestionnaire : toutes les zones de tous les chauffeurs.
export async function fetchZones() {
  const { data, error } = await supabase.from("zones").select("id, owner, name, color, geom, sort").order("sort").order("id");
  if (error) throw error;
  return data;
}

export const loyalOf = (zones) => zones.filter((z) => !z.owner);
export const mineOf = (zones, id) => zones.filter((z) => z.owner === id);

export const ZONE_COLORS = ["#e07a1f", "#8e44ad", "#d81b60", "#00897b", "#5e35b1", "#6d4c41", "#1a73e8", "#c0a000"];

// Demande le plus court chemin au serveur (OpenRouteService)
export async function fetchRoute(from, to) {
  const { data, error } = await supabase.functions.invoke("route", { body: { from, to } });
  if (data?.error) throw new Error(data.error);
  if (error) {
    let msg = "";
    try { msg = (await error.context?.json())?.error; } catch { /* ignore */ }
    throw new Error(msg || "Calcul du trajet impossible pour le moment.");
  }
  return data;
}
