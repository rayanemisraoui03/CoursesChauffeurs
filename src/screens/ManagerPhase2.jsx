// Écrans du gestionnaire ajoutés en phase 2 : notes des chauffeurs, envoi de messages, avis
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";
import { niceError } from "../lib/data.js";
import { hm, repeatLabel } from "../lib/notes.js";
import { FB_CATS, PushBlock } from "./SettingsScreen.jsx";
import { toast } from "./Shell.jsx";

const when = (d) => new Date(d).toLocaleString("fr-CA", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function ManagerNotes({ drivers }) {
  const [notes, setNotes] = useState(null);
  useEffect(() => {
    supabase.from("notes").select("*").order("at_time").then(({ data, error }) => {
      if (error) toast(niceError(error));
      setNotes(data || []);
    });
  }, []);
  if (notes === null) return <div className="empty">Chargement…</div>;
  if (!drivers.length) return <div className="empty">Aucun chauffeur.</div>;
  return drivers.map((d) => {
    const mine = notes.filter((n) => n.driver_id === d.id);
    return (
      <section className="stack" key={d.id}>
        <h3>{d.name} <span className="muted small">· {mine.length} notes</span></h3>
        {mine.length ? (
          <div className="list">
            {mine.map((n) => (
              <div className="item" key={n.id}>
                <b className="num w-time">{hm(n.at_time)}</b>
                <div className="grow">
                  {n.zone && <span className="chip">{n.zone}</span>} <span className="small muted">{repeatLabel(n)}{!n.active && " · passée"}</span>
                  <div className="small">{n.body}</div>
                </div>
              </div>
            ))}
          </div>
        ) : <div className="empty">Aucune note.</div>}
      </section>
    );
  });
}

const TEMPLATES = [
  "Forte demande à l'aéroport vers 17 h.",
  "N'oubliez pas d'entrer vos coupons avant dimanche minuit.",
  "Beaucoup de clients au centre-ville en ce moment.",
];

function localInput(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function ManagerSend({ drivers }) {
  const [to, setTo] = useState("all");
  const [body, setBody] = useState("");
  const [mode, setMode] = useState("now");
  const [at, setAt] = useState(() => localInput(new Date(Date.now() + 3600e3)));
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState([]);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("messages").select("*").order("created_at", { ascending: false }).limit(30);
    setSent(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function send(e) {
    e.preventDefault();
    const sendAt = mode === "now" ? new Date() : new Date(at);
    if (mode === "later" && sendAt <= new Date()) { toast("Choisissez une heure dans le futur."); return; }
    setBusy(true);
    const { error } = await supabase.from("messages").insert({
      to_driver: to === "all" ? null : to, body: body.trim(), send_at: sendAt.toISOString(),
    });
    if (error) { setBusy(false); toast(niceError(error)); return; }
    if (mode === "now") await supabase.functions.invoke("dispatch").catch(() => {});
    setBusy(false);
    toast(mode === "now" ? "Message envoyé" : `Programmé pour ${when(sendAt)}`);
    setBody("");
    load();
  }

  async function cancel(id) {
    if (confirm !== id) { setConfirm(id); return; }
    setConfirm(null);
    const { error } = await supabase.from("messages").delete().eq("id", id);
    if (error) { toast(niceError(error)); return; }
    toast("Message annulé");
    load();
  }

  const nameOf = (id) => (id ? drivers.find((d) => d.id === id)?.name ?? "?" : "Tous les chauffeurs");

  return (
    <>
      <form className="stack" onSubmit={send}>
        <label className="field"><span>Destinataire</span>
          <select id="msg-to" value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="all">Tous les chauffeurs</option>
            {drivers.filter((d) => d.active).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="field"><span>Message</span>
          <textarea id="msg-body" required maxLength={1000} placeholder="Ex. : forte demande à l'aéroport vers 17 h"
            value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        <div className="row">
          {TEMPLATES.map((t) => <button type="button" className="btn sm" key={t} onClick={() => setBody(t)}>{t}</button>)}
        </div>
        <div className="seg" role="group" aria-label="Quand envoyer">
          <button type="button" aria-pressed={mode === "now"} onClick={() => setMode("now")}>Maintenant</button>
          <button type="button" aria-pressed={mode === "later"} onClick={() => setMode("later")}>À une heure fixée</button>
        </div>
        {mode === "later" && (
          <label className="field"><span>Date et heure d'envoi</span>
            <input id="msg-at" type="datetime-local" required value={at} onChange={(e) => setAt(e.target.value)} />
          </label>
        )}
        <button className="btn primary" disabled={busy}>{busy ? "Envoi…" : mode === "now" ? "Envoyer la notification" : "Programmer la notification"}</button>
      </form>

      <h3>Messages envoyés</h3>
      {sent.length ? (
        <div className="list">
          {sent.map((m) => {
            const scheduled = !m.sent && new Date(m.send_at) > new Date();
            return (
              <div className="item" key={m.id}>
                <div className="grow">
                  <div className="small muted">{nameOf(m.to_driver)} · {scheduled ? "Programmé pour " + when(m.send_at) : "Envoyé " + when(m.send_at)}</div>
                  <div>{m.body}</div>
                </div>
                {scheduled && <button className="btn sm ghost danger" onClick={() => cancel(m.id)}>{confirm === m.id ? "Confirmer" : "Annuler"}</button>}
              </div>
            );
          })}
        </div>
      ) : <div className="empty">Aucun message envoyé.</div>}
    </>
  );
}

export function ManagerFeedback({ drivers, onChange }) {
  const [list, setList] = useState(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from("feedback").select("*").order("created_at", { ascending: false });
    if (error) toast(niceError(error));
    setList(data || []);
    onChange?.();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  async function setStatus(f, status) {
    const { error } = await supabase.from("feedback").update({ status }).eq("id", f.id);
    if (error) { toast(niceError(error)); return; }
    toast(status === "fait" ? "Le chauffeur verra « Fait »" : "Marqué comme lu");
    load();
  }

  const nameOf = (id) => drivers.find((d) => d.id === id)?.name ?? "?";
  return (
    <>
      <p className="small muted">Les chauffeurs envoient leurs idées et les problèmes depuis Réglages. Ils voient si leur commentaire a été lu ou réalisé.</p>
      <PushBlock />
      {list === null ? <div className="empty">Chargement…</div> : list.length ? list.map((f) => (
        <div className="msg" key={f.id}>
          <div className="h"><span>{nameOf(f.driver_id)} · {FB_CATS[f.category]}</span><span>{new Date(f.created_at).toLocaleDateString("fr-CA", { day: "numeric", month: "short" })}</span></div>
          <div>{f.body}</div>
          <div className="row">
            <span className={"chip" + (f.status === "fait" ? " ok" : f.status === "nouveau" ? " cut" : "")}>
              {{ nouveau: "Nouveau", lu: "Lu", fait: "Fait" }[f.status]}
            </span>
            <span className="grow"></span>
            {f.status === "nouveau" && <button className="btn sm" onClick={() => setStatus(f, "lu")}>Marquer comme lu</button>}
            {f.status !== "fait" && <button className="btn sm" onClick={() => setStatus(f, "fait")}>Réalisé</button>}
          </div>
        </div>
      )) : <div className="empty">Aucun commentaire pour le moment.</div>}
    </>
  );
}

export async function countNewFeedback() {
  const { count } = await supabase.from("feedback").select("id", { count: "exact", head: true }).eq("status", "nouveau");
  return count || 0;
}
