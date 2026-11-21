import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";
import { niceError } from "../lib/data.js";
import { disablePush, enablePush, pushStatus } from "../lib/push.js";
import { toast } from "./Shell.jsx";

export const FB_CATS = { idee: "Idée", probleme: "Problème", autre: "Autre" };
export const FB_STATUS = { nouveau: "Envoyé", lu: "Lu", fait: "Fait" };

const STATUS_TEXT = {
  on: "Activées sur ce téléphone.",
  off: "Pas encore activées sur ce téléphone.",
  denied: "Bloquées. Autorisez-les dans les réglages du téléphone, pour cette application.",
  "ios-install": "Sur iPhone : ajoutez d'abord l'application à l'écran d'accueil (Partager → Sur l'écran d'accueil), puis ouvrez-la depuis l'icône.",
  unsupported: "Ce navigateur ne permet pas les notifications. Utilisez Safari (iPhone) ou Chrome (Android).",
};

export function PushBlock() {
  const [status, setStatus] = useState("…");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const refresh = useCallback(() => pushStatus().then(setStatus).catch(() => setStatus("unsupported")), []);
  useEffect(() => { refresh(); }, [refresh]);

  async function toggle() {
    setBusy(true);
    setErr("");
    try {
      if (status === "on") { await disablePush(); toast("Notifications désactivées sur ce téléphone"); }
      else { await enablePush(); toast("Notifications activées"); }
    } catch (e) { setErr(niceError(e)); }
    setBusy(false);
    refresh();
  }

  return (
    <div className="toggle">
      <div className="grow"><b>Notifications sur ce téléphone</b><div className="small muted">{STATUS_TEXT[status] || "Vérification…"}</div>
        {err && <div className="small error">{err}</div>}</div>
      {(status === "on" || status === "off") && (
        <button className={"btn sm" + (status === "on" ? " ghost" : " amber")} disabled={busy} onClick={toggle}>
          {status === "on" ? "Désactiver" : "Activer"}
        </button>
      )}
    </div>
  );
}

export default function SettingsScreen({ profile, setProfile }) {
  const [cat, setCat] = useState("idee");
  const [text, setText] = useState("");
  const [mine, setMine] = useState([]);
  const [busy, setBusy] = useState(false);

  const loadFb = useCallback(async () => {
    const { data } = await supabase.from("feedback").select("id, category, body, status, created_at")
      .eq("driver_id", profile.id).order("created_at", { ascending: false });
    setMine(data || []);
  }, [profile.id]);
  useEffect(() => { loadFb(); }, [loadFb]);

  async function savePrefs(patch) {
    const next = { ...profile, ...patch };
    setProfile(next);
    const { error } = await supabase.rpc("set_prefs", { p_enabled: next.notif_enabled, p_lead: next.notif_lead, p_vibrate: next.notif_vibrate });
    if (error) { setProfile(profile); toast(niceError(error)); } else toast("Préférence enregistrée");
  }

  async function sendFb(e) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("feedback").insert({ driver_id: profile.id, category: cat, body: text.trim() });
    setBusy(false);
    if (error) { toast(niceError(error)); return; }
    toast("Merci ! Votre commentaire est envoyé au gestionnaire.");
    setText("");
    loadFb();
  }

  return (
    <>
      <h3>Notifications</h3>
      <PushBlock />
      <div className="toggle">
        <div className="grow"><b>Recevoir les rappels et messages</b><div className="small muted">Notes et messages du gestionnaire</div></div>
        <button className="sw" role="switch" aria-checked={profile.notif_enabled} aria-label="Recevoir les rappels et messages"
          onClick={() => savePrefs({ notif_enabled: !profile.notif_enabled })}></button>
      </div>
      <label className="field"><span>Me prévenir</span>
        <select id="pref-lead" value={profile.notif_lead} onChange={(e) => savePrefs({ notif_lead: Number(e.target.value) })}>
          <option value={0}>À l'heure prévue</option>
          <option value={5}>5 min avant</option>
          <option value={10}>10 min avant</option>
          <option value={15}>15 min avant</option>
        </select>
      </label>
      <div className="toggle">
        <div className="grow"><b>Vibration</b><div className="small muted">Le son suit les réglages du téléphone.</div></div>
        <button className="sw" role="switch" aria-checked={profile.notif_vibrate} aria-label="Vibration"
          onClick={() => savePrefs({ notif_vibrate: !profile.notif_vibrate })}></button>
      </div>

      <h3>Améliorer l'application</h3>
      <p className="small muted">Une idée, un problème, une suggestion ? Votre commentaire est envoyé au gestionnaire.</p>
      <form className="stack" onSubmit={sendFb}>
        <div className="seg" role="group" aria-label="Type de commentaire">
          {Object.entries(FB_CATS).map(([k, l]) => (
            <button type="button" key={k} aria-pressed={cat === k} onClick={() => setCat(k)}>{l}</button>
          ))}
        </div>
        <textarea id="fb-text" required maxLength={2000} aria-label="Votre commentaire"
          placeholder="Ex. : ajouter un bouton pour répéter la dernière course" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn primary" disabled={busy}>{busy ? "Envoi…" : "Envoyer mon commentaire"}</button>
      </form>
      {mine.length > 0 && (
        <div className="list">
          {mine.map((f) => (
            <div className="item" key={f.id}>
              <div className="grow">
                <div className="small muted">{FB_CATS[f.category]} · {new Date(f.created_at).toLocaleDateString("fr-CA", { day: "numeric", month: "short" })}</div>
                <div className="small">{f.body}</div>
              </div>
              <span className={"chip" + (f.status === "fait" ? " ok" : "")}>{FB_STATUS[f.status]}</span>
            </div>
          ))}
        </div>
      )}

      <h3>Compte</h3>
      <div className="toggle">
        <div className="grow"><b>{profile.name}</b><div className="small muted">@{profile.username} · connecté sur ce téléphone</div></div>
        <button className="btn sm ghost" onClick={() => supabase.auth.signOut()}>Se déconnecter</button>
      </div>
    </>
  );
}
