import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";
import { PAY_TYPES, TYPE } from "../lib/config.js";
import { money, time, todayStart } from "../lib/week.js";
import { niceError } from "../lib/data.js";
import { toast } from "./Shell.jsx";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "⌫"];

export default function CourseScreen({ profile, onSaved }) {
  const [amount, setAmount] = useState("");
  const [type, setType] = useState(null);
  const [editId, setEditId] = useState(null);
  const [today, setToday] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("courses")
      .select("id, amount, pay_type, created_at")
      .eq("driver_id", profile.id)
      .gte("created_at", todayStart().toISOString())
      .order("created_at", { ascending: false });
    if (error) toast(niceError(error));
    else setToday(data);
  }, [profile.id]);

  useEffect(() => { load(); }, [load]);

  function press(k) {
    setAmount((a) => {
      if (k === "⌫") return a.slice(0, -1);
      if (k === ",") return a.includes(",") ? a : (a || "0") + ",";
      const dec = a.split(",")[1];
      if (dec !== undefined && dec.length >= 2) return a;
      if (a.replace(",", "").length >= 6) return a;
      return a === "0" ? k : a + k;
    });
  }

  const value = parseFloat(amount.replace(",", "."));
  const ok = value > 0 && type && !busy;

  function reset() { setAmount(""); setType(null); setEditId(null); }

  async function save() {
    if (!ok) return;
    setBusy(true);
    const row = { amount: value, pay_type: type };
    const { error } = editId
      ? await supabase.from("courses").update(row).eq("id", editId)
      : await supabase.from("courses").insert({ ...row, driver_id: profile.id });
    setBusy(false);
    if (error) { toast(niceError(error)); return; }
    toast(editId ? "Course modifiée" : `${money(value)} · ${TYPE[type].label} enregistré`);
    if (!editId) onSaved?.();
    reset();
    load();
  }

  async function remove(id) {
    if (confirm !== id) { setConfirm(id); return; }
    setConfirm(null);
    const { error } = await supabase.from("courses").delete().eq("id", id);
    if (error) { toast(niceError(error)); return; }
    if (editId === id) reset();
    toast("Course supprimée");
    load();
  }

  function edit(c) {
    setEditId(c.id);
    setAmount(String(c.amount).replace(".", ","));
    setType(c.pay_type);
    document.querySelector(".screen")?.scrollTo({ top: 0, behavior: "smooth" });
  }

  const total = today.reduce((s, c) => s + Number(c.amount), 0);

  return (
    <>
      {editId && (
        <div className="editing">
          <span>Modification d'une course</span>
          <button className="btn sm ghost" onClick={reset}>Annuler</button>
        </div>
      )}
      <div className="amount"><span className="l">Montant</span><span className="v">{amount || "0"} $</span></div>
      <div className="types" role="group" aria-label="Type de paiement">
        {PAY_TYPES.map((t) => (
          <button key={t.id} aria-pressed={type === t.id} onClick={() => setType(t.id)}>{t.label}</button>
        ))}
      </div>
      <div className="keypad">
        {KEYS.map((k) => (
          <button key={k} onClick={() => press(k)} aria-label={k === "⌫" ? "Effacer" : k}>{k}</button>
        ))}
      </div>
      <button className="btn primary" disabled={!ok} onClick={save}>
        {busy ? "Enregistrement…" : editId ? "Enregistrer la modification" : "Enregistrer la course"}
      </button>

      <h3>Aujourd'hui <span className="muted small">· {today.length} courses · {money(total)}</span></h3>
      {today.length ? (
        <div className="list">
          {today.map((c) => (
            <div className="item" key={c.id}>
              <span className="num muted small">{time(c.created_at)}</span>
              <span className="grow"><span className={"chip" + (TYPE[c.pay_type]?.cut ? " cut" : "")}>{TYPE[c.pay_type]?.label}</span></span>
              <b className="num">{money(c.amount)}</b>
              <button className="btn sm ghost" onClick={() => edit(c)}>Modifier</button>
              <button className="btn sm ghost danger" onClick={() => remove(c.id)}>{confirm === c.id ? "Confirmer" : "Suppr."}</button>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty">Aucune course aujourd'hui. Entrez le montant, choisissez le type, puis Enregistrer.</div>
      )}
    </>
  );
}
