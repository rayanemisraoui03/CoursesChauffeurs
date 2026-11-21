import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";
import { niceError } from "../lib/data.js";
import { DAYS, REPEATS, daysFor, hm, repeatLabel, todayISO } from "../lib/notes.js";
import { testNotification } from "../lib/push.js";
import { toast } from "./Shell.jsx";

export default function NotesScreen({ profile }) {
  const [notes, setNotes] = useState(null);
  const [form, setForm] = useState({ time: "17:00", zone: "", repeat: "daily", date: todayISO(), custom: [5], body: "" });
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("notes").select("*").eq("driver_id", profile.id).order("at_time");
    if (error) toast(niceError(error));
    setNotes(data || []);
  }, [profile.id]);
  useEffect(() => { load(); }, [load]);

  const [mapZones, setMapZones] = useState([]);
  useEffect(() => {
    supabase.from("zones").select("name").order("sort").then(({ data }) => setMapZones((data || []).map((z) => z.name)));
  }, []);
  const zones = [...new Set([...mapZones, ...(notes || []).map((n) => n.zone)].filter(Boolean))];
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function add(e) {
    e.preventDefault();
    if (form.repeat === "custom" && !form.custom.length) { toast("Choisissez au moins un jour."); return; }
    setBusy(true);
    const days = daysFor(form.repeat, form.custom);
    const { error } = await supabase.from("notes").insert({
      driver_id: profile.id, at_time: form.time, zone: form.zone.trim(), body: form.body.trim(),
      days, once_date: days ? null : form.date,
    });
    setBusy(false);
    if (error) { toast(niceError(error)); return; }
    toast("Note ajoutée");
    setForm((f) => ({ ...f, body: "" }));
    load();
  }

  async function remove(id) {
    if (confirm !== id) { setConfirm(id); return; }
    setConfirm(null);
    const { error } = await supabase.from("notes").delete().eq("id", id);
    if (error) { toast(niceError(error)); return; }
    toast("Note supprimée");
    load();
  }

  async function test(n) {
    try { await testNotification(`${hm(n.at_time)}${n.zone ? " · " + n.zone : ""}`, n.body); }
    catch (e) { toast(e.message); }
  }

  const lead = profile.notif_lead ?? 10;

  return (
    <>
      {notes === null ? (
        <div className="empty">Chargement…</div>
      ) : notes.length ? (
        notes.map((n) => (
          <div className={"note" + (n.active ? "" : " done")} key={n.id}>
            <div className="t num">{hm(n.at_time)}</div>
            <div className="grow">
              <div>{n.zone && <span className="chip">{n.zone}</span>} <span className="small muted">{repeatLabel(n)}{!n.active && " · passée"}</span></div>
              <div>{n.body}</div>
              <div className="row">
                <button className="btn sm" onClick={() => test(n)}>Tester l'alerte</button>
                <button className="btn sm ghost danger" onClick={() => remove(n.id)}>{confirm === n.id ? "Confirmer" : "Supprimer"}</button>
              </div>
            </div>
          </div>
        ))
      ) : (
        <div className="empty">Aucune note. Ajoutez un rappel « telle heure, telle zone » ci-dessous.</div>
      )}

      <h3>Nouvelle note</h3>
      <form className="stack" onSubmit={add}>
        <div className="row2">
          <label className="field"><span>Heure</span>
            <input id="note-time" type="time" required value={form.time} onChange={(e) => set("time", e.target.value)} />
          </label>
          <label className="field"><span>Zone</span>
            <input id="note-zone" list="zones-list" placeholder="Ex. : Zone 4" value={form.zone} onChange={(e) => set("zone", e.target.value)} />
            <datalist id="zones-list">{zones.map((z) => <option key={z} value={z} />)}</datalist>
          </label>
        </div>
        <label className="field"><span>Répétition</span>
          <select id="note-repeat" value={form.repeat} onChange={(e) => set("repeat", e.target.value)}>
            {REPEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        {form.repeat === "once" && (
          <label className="field"><span>Date</span>
            <input id="note-date" type="date" required min={todayISO()} value={form.date} onChange={(e) => set("date", e.target.value)} />
          </label>
        )}
        {form.repeat === "custom" && (
          <div className="daychips" role="group" aria-label="Jours">
            {DAYS.map(([i, l]) => (
              <button type="button" key={i} aria-pressed={form.custom.includes(i)}
                onClick={() => set("custom", form.custom.includes(i) ? form.custom.filter((x) => x !== i) : [...form.custom, i])}>{l}</button>
            ))}
          </div>
        )}
        <label className="field"><span>Note</span>
          <textarea id="note-body" required maxLength={500} placeholder="Ex. : sortie des bureaux, se placer rue Laurier"
            value={form.body} onChange={(e) => set("body", e.target.value)} />
        </label>
        <button className="btn primary" disabled={busy}>{busy ? "Ajout…" : "Ajouter la note"}</button>
        <p className="small muted">
          Vous recevrez une notification {lead ? `${lead} min avant l'heure` : "à l'heure prévue"}. Changez cela dans Réglages.
        </p>
      </form>
    </>
  );
}
