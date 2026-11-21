// Fonction serveur Supabase (gratuite) : envoie les notifications.
// Appelée chaque minute par l'horloge (pg_cron), et tout de suite
// quand le gestionnaire envoie un message.
// Elle n'envoie que ce qui est dû, une seule fois : l'appeler en trop ne fait rien de mal.
//
// Réglage requis : Edge Functions > Secrets > VAPID_PRIVATE_KEY
// et « Verify JWT » DÉSACTIVÉ pour cette fonction.
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const TZ = "America/Toronto";
const SITE = "https://courseschauffeurs.pages.dev";
// Clé publique VAPID (publique par nature, identique à VITE_VAPID_PUBLIC_KEY)
const VAPID_PUBLIC =
  "BGqk9tlV_2y6iRtzvn3XUxAkDXEtIrNna2wXGaxxCzN5j2OF6ThcL4ccBTgdJDGskaykTk8IYqPSiWYSuXPDzMQ";
const WINDOW_MIN = 5; // une note en retard de 5 min au plus est encore envoyée

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function localNow() {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short",
  });
  const p = Object.fromEntries(f.formatToParts(new Date()).map((x) => [x.type, x.value]));
  const dow = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[p.weekday as string]!;
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    minutes: (Number(p.hour) % 24) * 60 + Number(p.minute),
    dow,
  };
}

const hhmm = (t: string) => t.slice(0, 5).replace(":", " h ");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  if (!privateKey) {
    return new Response(JSON.stringify({ error: "Secret VAPID_PRIVATE_KEY manquant." }), { status: 500, headers: cors });
  }
  webpush.setVapidDetails(SITE, VAPID_PUBLIC, privateKey);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const now = localNow();
  let sentCount = 0;

  // Envoie à tous les téléphones d'une liste de personnes
  async function pushTo(userIds: string[], payload: Record<string, unknown>) {
    if (!userIds.length) return;
    const { data: subs } = await sb.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").in("user_id", userIds);
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 3600 },
        );
        sentCount++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await sb.from("push_subscriptions").delete().eq("id", s.id);
        else console.error("push", code, (e as Error).message);
      }
    }
  }

  // 1. Notes / rappels des chauffeurs
  const { data: notes } = await sb
    .from("notes")
    .select("id, driver_id, at_time, days, once_date, zone, body, last_sent_on, profiles!inner(active, notif_enabled, notif_lead, notif_vibrate)")
    .eq("active", true);
  for (const n of notes ?? []) {
    const prof = n.profiles as unknown as { active: boolean; notif_enabled: boolean; notif_lead: number; notif_vibrate: boolean };
    if (!prof.active || !prof.notif_enabled) continue;
    if (n.last_sent_on === now.date) continue;
    const today = n.days ? (n.days as number[]).includes(now.dow) : n.once_date === now.date;
    if (!today) continue;
    const [h, m] = String(n.at_time).split(":").map(Number);
    const trigger = h * 60 + m - prof.notif_lead;
    const late = now.minutes - trigger;
    if (late < 0 || late > WINDOW_MIN) continue;
    // Marquer d'abord comme envoyée (évite les doublons si deux appels se croisent)
    const { data: claimed } = await sb
      .from("notes")
      .update({ last_sent_on: now.date, active: n.days ? true : false })
      .eq("id", n.id)
      .or(`last_sent_on.is.null,last_sent_on.neq.${now.date}`)
      .select("id");
    if (!claimed?.length) continue;
    const before = prof.notif_lead ? ` (dans ${prof.notif_lead} min)` : "";
    await pushTo([n.driver_id], {
      title: `${hhmm(String(n.at_time))}${n.zone ? " · " + n.zone : ""}${before}`,
      body: n.body,
      tag: `note-${n.id}`,
      vibrate: prof.notif_vibrate,
      url: "/#notes",
    });
  }

  // 2. Messages du gestionnaire arrivés à leur heure
  const { data: msgs } = await sb
    .from("messages")
    .select("id, to_driver, body")
    .eq("sent", false)
    .lte("send_at", new Date().toISOString());
  for (const msg of msgs ?? []) {
    const { data: claimed } = await sb.from("messages").update({ sent: true }).eq("id", msg.id).eq("sent", false).select("id");
    if (!claimed?.length) continue;
    let q = sb.from("profiles").select("id, notif_vibrate").eq("role", "driver").eq("active", true).eq("notif_enabled", true);
    if (msg.to_driver) q = q.eq("id", msg.to_driver);
    const { data: people } = await q;
    for (const p of people ?? []) {
      await pushTo([p.id], { title: "Message du gestionnaire", body: msg.body, tag: `msg-${msg.id}`, vibrate: p.notif_vibrate, url: "/#messages" });
    }
  }

  // 3. Nouveaux avis : prévenir le gestionnaire
  const { data: fb } = await sb.from("feedback").select("id, body, profiles!inner(name)").eq("notified", false);
  if (fb?.length) {
    await sb.from("feedback").update({ notified: true }).in("id", fb.map((f) => f.id));
    const { data: managers } = await sb.from("profiles").select("id").eq("role", "manager");
    for (const f of fb) {
      const who = (f.profiles as unknown as { name: string }).name;
      await pushTo((managers ?? []).map((m) => m.id), { title: `Nouvel avis de ${who}`, body: f.body, tag: `avis-${f.id}`, url: "/#avis" });
    }
  }

  return new Response(JSON.stringify({ ok: true, sent: sentCount, at: now }), {
    headers: { ...cors, "Content-Type": "application/json" },
  });
});
