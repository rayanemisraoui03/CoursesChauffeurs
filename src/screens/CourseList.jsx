// Liste de toutes les courses, regroupées par jour, modifiables une par une
import { useState } from "react";
import { supabase } from "../lib/supabase.js";
import { PAY_TYPES, TYPE } from "../lib/config.js";
import { money, time } from "../lib/week.js";
import { niceError } from "../lib/data.js";
import { toast } from "./Shell.jsx";

const dayKey = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const dayTitle = (key) => {
  const t = new Date(key + "T12:00:00").toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const localInput = (d) => {
  const x = new Date(d), p = (n) => String(n).padStart(2, "0");
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`;
};

export default function CourseList({ courses, nameOf, onChanged }) {
  const [edit, setEdit] = useState(null); // { id, amount, type, at }
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  if (!courses?.length) return <div className="empty">Aucune course cette semaine.</div>;

  // Regrouper par jour (le plus récent en premier)
  const days = {};
  for (const c of courses) (days[dayKey(c.created_at)] ||= []).push(c);
  const keys = Object.keys(days).sort().reverse();

  function open(c) {
    setConfirm(false);
    setEdit({ id: c.id, amount: String(c.amount).replace(".", ","), type: c.pay_type, at: localInput(c.created_at) });
  }

  async function save() {
    const amount = parseFloat(edit.amount.replace(",", "."));
    if (!(amount > 0)) { toast("Entrez un montant valide."); return; }
    const at = new Date(edit.at);
    if (isNaN(at) || at > new Date(Date.now() + 60000)) { toast("La date ne peut pas être dans le futur."); return; }
    setBusy(true);
    const { error } = await supabase.from("courses")
      .update({ amount, pay_type: edit.type, created_at: at.toISOString() }).eq("id", edit.id);
    setBusy(false);
    if (error) { toast(niceError(error)); return; }
    toast("Course modifiée");
    setEdit(null);
    onChanged?.();
  }

  async function remove() {
    if (!confirm) { setConfirm(true); return; }
    setBusy(true);
    const { error } = await supabase.from("courses").delete().eq("id", edit.id);
    setBusy(false);
    if (error) { toast(niceError(error)); return; }
    toast("Course supprimée");
    setEdit(null);
    onChanged?.();
  }

  return (
    <div className="stack">
      {keys.map((k) => {
        const list = days[k].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        const total = list.reduce((s, c) => s + Number(c.amount), 0);
        return (
          <section key={k} className="day">
            <div className="dayhead"><b>{dayTitle(k)}</b><span className="muted small num">{list.length} courses · {money(total)}</span></div>
            <div className="list">
              {list.map((c) => edit?.id === c.id ? (
                <div className="item editrow" key={c.id}>
                  <div className="row2">
                    <label className="field"><span>Montant ($)</span>
                      <input id={`e-amt-${c.id}`} inputMode="decimal" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} />
                    </label>
                    <label className="field"><span>Type</span>
                      <select id={`e-type-${c.id}`} value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value })}>
                        {PAY_TYPES.map((t) => <option key={t.id} value={t.id}>{t.full}</option>)}
                      </select>
                    </label>
                  </div>
                  <label className="field"><span>Date et heure</span>
                    <input id={`e-at-${c.id}`} type="datetime-local" value={edit.at} onChange={(e) => setEdit({ ...edit, at: e.target.value })} />
                  </label>
                  <div className="row">
                    <button className="btn primary grow" style={{ padding: 11, fontSize: 15 }} disabled={busy} onClick={save}>Enregistrer</button>
                    <button className="btn ghost" onClick={() => setEdit(null)}>Annuler</button>
                    <button className="btn ghost danger" disabled={busy} onClick={remove}>{confirm ? "Confirmer" : "Supprimer"}</button>
                  </div>
                </div>
              ) : (
                <button className="item rowbtn" key={c.id} onClick={() => open(c)}>
                  <span className="num muted small w-hour">{time(c.created_at)}</span>
                  <span className="grow left">
                    {nameOf && <span className="small">{nameOf(c.driver_id)} </span>}
                    <span className={"chip" + (TYPE[c.pay_type]?.cut ? " cut" : "")}>{TYPE[c.pay_type]?.label}</span>
                  </span>
                  <b className="num">{money(c.amount)}</b>
                  <span className="muted" aria-hidden="true">›</span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      <p className="small muted">Touchez une course pour la modifier ou la supprimer.</p>
    </div>
  );
}
