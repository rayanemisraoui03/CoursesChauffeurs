// Fonction serveur Supabase (gratuite) : calcule le plus court chemin en voiture.
// Utilise OpenRouteService (gratuit, 2 000 trajets par jour).
// La clé reste secrète ici, elle n'est jamais dans l'application.
//
// Réglages requis :
//   Edge Functions > Secrets > ORS_API_KEY  (clé de openrouteservice.org)
//   « Verify JWT » DÉSACTIVÉ (la fonction vérifie elle-même la connexion)
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const okCoord = (c: unknown) =>
  Array.isArray(c) && c.length === 2 && c.every((n) => typeof n === "number" && Number.isFinite(n)) &&
  Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  // Seulement pour les personnes connectées à l'application
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt || !jwt.startsWith("ey")) return reply(401, { error: "Connexion requise (aucune session envoyée). Reconnectez-vous dans l'application." });
  const { data: who, error: authErr } = await sb.auth.getUser(jwt);
  if (!who?.user) {
    console.error("auth", authErr?.message);
    return reply(401, { error: `Connexion requise (${authErr?.message || "session inconnue"}). Reconnectez-vous dans l'application.` });
  }
  // Seulement les comptes créés par le gestionnaire et actifs (protège le quota gratuit)
  const { data: prof } = await sb.from("profiles").select("active").eq("id", who.user.id).single();
  if (!prof?.active) return reply(403, { error: "Compte non autorisé ou désactivé." });

  // Nettoyer la clé (espaces, retours à la ligne, guillemets collés par erreur)
  const key = (Deno.env.get("ORS_API_KEY") ?? "").replace(/[\s"']/g, "").replace(/^Bearer/i, "");
  if (!key) return reply(500, { error: "Le calcul de trajet n'est pas encore configuré (clé ORS_API_KEY manquante)." });

  const { from, to } = await req.json().catch(() => ({}));
  if (!okCoord(from) || !okCoord(to)) return reply(400, { error: "Position de départ ou d'arrivée invalide." });

  // La clé est envoyée dans l'en-tête ET dans l'adresse (les deux sont acceptés par ORS)
  const res = await fetch(`https://api.openrouteservice.org/v2/directions/driving-car/geojson?api_key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { Authorization: key, "Content-Type": "application/json", Accept: "application/geo+json" },
    // radiuses : cherche la route la plus proche jusqu'à 2 km autour des points
    body: JSON.stringify({ coordinates: [from, to], radiuses: [2000, 2000], language: "fr", instructions: true, units: "m" }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.features?.length) {
    const raw = data?.error?.message || data?.error || "";
    console.error("ORS", res.status, JSON.stringify(data)?.slice(0, 500));
    const msg = res.status === 401 || res.status === 403
      ? `la clé OpenRouteService est refusée (${String(raw).slice(0, 80)}). Vérifiez le secret ORS_API_KEY dans Supabase (clé de ${key.length} caractères).`
      : res.status === 429 ? "trop de demandes aujourd'hui, réessayez plus tard."
      : (typeof raw === "string" && raw) || `erreur ${res.status}`;
    return reply(502, { error: `Trajet introuvable : ${msg}` });
  }

  const f = data.features[0];
  const seg = f.properties?.segments?.[0] ?? {};
  return reply(200, {
    line: f.geometry.coordinates,
    distance: f.properties?.summary?.distance ?? 0,
    duration: f.properties?.summary?.duration ?? 0,
    steps: (seg.steps ?? []).map((s: { instruction: string; distance: number; duration: number; way_points: number[] }) => ({
      text: s.instruction, distance: s.distance, duration: s.duration, end: s.way_points?.[1] ?? 0,
    })),
  });
});
