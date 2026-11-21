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

// Ouvre l'application Google Maps du téléphone avec le trajet en voiture.
// iPhone : l'app Google Maps si elle est installée, sinon l'app Plans d'Apple
//          (on ne remplace jamais notre application par un site web).
// Android : le lien ouvre directement l'app Google Maps.
export function openGoogleMaps([lng, lat]) {
  const dest = `${lat.toFixed(6)},${lng.toFixed(6)}`;
  const web = `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving&dir_action=navigate`;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (ios) {
    let left = false;
    const onHide = () => { if (document.visibilityState === "hidden") left = true; };
    document.addEventListener("visibilitychange", onHide);
    window.location.href = `comgooglemaps://?daddr=${dest}&directionsmode=driving`;
    // Si Google Maps n'est pas installé, on reste dans l'application : ouvrir Plans
    setTimeout(() => {
      document.removeEventListener("visibilitychange", onHide);
      if (!left) window.location.href = `maps://?daddr=${dest}&dirflg=d`;
    }, 1500);
  } else {
    window.open(web, "_blank") || (window.location.href = web);
  }
}

// Demande le plus court chemin au serveur (OpenRouteService)
export async function fetchRoute(from, to) {
  // Renouveler la session si elle expire bientôt (iPhone : l'app peut dormir longtemps)
  let { data: { session } } = await supabase.auth.getSession();
  if (!session || session.expires_at * 1000 - Date.now() < 120000) {
    const r = await supabase.auth.refreshSession();
    session = r.data.session;
  }
  if (!session) throw new Error("Votre session a expiré. Allez dans Réglages → Se déconnecter, puis reconnectez-vous.");
  const { data, error } = await supabase.functions.invoke("route", {
    body: { from, to },
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (data?.error) throw new Error(data.error);
  if (error) {
    let msg = "";
    try { msg = (await error.context?.json())?.error; } catch { /* ignore */ }
    throw new Error(msg || "Calcul du trajet impossible pour le moment.");
  }
  return data;
}
