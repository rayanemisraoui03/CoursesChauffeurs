// Fonction serveur Supabase (gratuite) : le gestionnaire crée un compte chauffeur.
// Déploiement : voir LISEZMOI.md, étape « Fonction create-driver ».
import { createClient } from "jsr:@supabase/supabase-js@2";

const LOGIN_DOMAIN = "chauffeurs.invalid"; // doit être identique à src/lib/config.js

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // 1. Vérifier que la demande vient du gestionnaire
  const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: caller } = await admin.auth.getUser(jwt);
  if (!caller?.user) return reply(401, { error: "Connexion requise." });
  const { data: me } = await admin.from("profiles").select("role").eq("id", caller.user.id).single();
  if (me?.role !== "manager") return reply(403, { error: "Réservé au gestionnaire." });

  // 2. Lire et vérifier les informations
  const { name, username, pin } = await req.json().catch(() => ({}));
  const user = String(username ?? "").trim().toLowerCase();
  if (!name || !/^[a-z0-9._-]{3,30}$/.test(user)) {
    return reply(400, { error: "Nom d'utilisateur : 3 à 30 lettres ou chiffres, sans espace ni accent." });
  }
  if (!/^\d{6,10}$/.test(String(pin ?? ""))) {
    return reply(400, { error: "Le code doit contenir 6 à 10 chiffres." });
  }

  // 3. Créer le compte et le profil
  const { data: created, error } = await admin.auth.admin.createUser({
    email: `${user}@${LOGIN_DOMAIN}`,
    password: String(pin),
    email_confirm: true,
  });
  if (error) {
    const taken = /already|exists|registered/i.test(error.message);
    return reply(400, { error: taken ? "Ce nom d'utilisateur existe déjà." : error.message });
  }
  const { error: pErr } = await admin.from("profiles").insert({
    id: created.user.id, name: String(name).trim(), username: user, role: "driver",
  });
  if (pErr) {
    await admin.auth.admin.deleteUser(created.user.id);
    return reply(400, { error: pErr.message });
  }
  return reply(200, { ok: true });
});
