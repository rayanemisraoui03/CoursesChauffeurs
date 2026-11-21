import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";
import Shell, { Toast, toast, useHashTab } from "./Shell.jsx";
import Summary from "./Summary.jsx";
import { ManagerFeedback, ManagerNotes, ManagerSend, countNewFeedback } from "./ManagerPhase2.jsx";
import { Suspense, lazy } from "react";

const ManagerMap = lazy(() => import("./ManagerMap.jsx"));
import { TYPE } from "../lib/config.js";
import { fetchCourses, fetchDrivers, niceError } from "../lib/data.js";
import { dayTime, money, summarize, weekRange } from "../lib/week.js";

const TABS = [
  ["equipe", "Équipe", "team"],
  ["sommaires", "Sommaires", "chart"],
  ["carte", "Carte", "map"],
  ["notes", "Notes", "note"],
  ["envoyer", "Envoyer", "send"],
  ["avis", "Avis", "star"],
];
const TITLES = { equipe: "Chauffeurs", sommaires: "Sommaires", carte: "Carte", notes: "Notes des chauffeurs", envoyer: "Envoyer un message", avis: "Avis des chauffeurs" };

export default function ManagerApp({ profile }) {
  const [tab, setTab] = useHashTab(TABS, "equipe");
  const [drivers, setDrivers] = useState([]);
  const [selected, setSelected] = useState("all");
  const [newFb, setNewFb] = useState(0);

  const loadDrivers = useCallback(() => fetchDrivers().then(setDrivers).catch((e) => toast(niceError(e))), []);
  const refreshFb = useCallback(() => countNewFeedback().then(setNewFb).catch(() => {}), []);
  useEffect(() => { loadDrivers(); refreshFb(); }, [loadDrivers, refreshFb]);

  const logout = <button className="btn sm ghost" onClick={() => supabase.auth.signOut()}>Sortir</button>;

  return (
    <>
      <Shell who={`${profile.name} · gestionnaire`} title={TITLES[tab]} right={logout} tabs={TABS} tab={tab} setTab={setTab} badges={{ avis: newFb }}>
        {tab === "equipe" && (
          <Team drivers={drivers} reload={loadDrivers} onSee={(id) => { setSelected(id); setTab("sommaires"); }} />
        )}
        {tab === "sommaires" && <Sommaires drivers={drivers} selected={selected} setSelected={setSelected} />}
        {tab === "carte" && (
          <Suspense fallback={<div className="empty">Chargement de la carte…</div>}>
            <ManagerMap drivers={drivers} />
          </Suspense>
        )}
        {tab === "notes" && <ManagerNotes drivers={drivers} />}
        {tab === "envoyer" && <ManagerSend drivers={drivers} />}
        {tab === "avis" && <ManagerFeedback drivers={drivers} onChange={refreshFb} />}
      </Shell>
      <Toast />
    </>
  );
}

function Team({ drivers, reload, onSee }) {
  const [week, setWeek] = useState([]);
  const [form, setForm] = useState({ name: "", username: "", pin: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const { start, end } = weekRange(0);
    fetchCourses({ start, end }).then(setWeek).catch((e) => toast(niceError(e)));
  }, [drivers]);

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { data, error } = await supabase.functions.invoke("create-driver", { body: form });
    setBusy(false);
    let msg = data?.error;
    if (error && !msg) {
      try { msg = (await error.context?.json())?.error; } catch { /* ignore */ }
      msg = msg || "Création impossible. Vérifiez que la fonction create-driver est déployée.";
    }
    if (msg) { setError(msg); return; }
    toast(`Compte créé pour ${form.name}`);
    setForm({ name: "", username: "", pin: "" });
    reload();
  }

  async function toggle(d) {
    const { error } = await supabase.from("profiles").update({ active: !d.active, on_duty: false }).eq("id", d.id);
    if (error) { toast(niceError(error)); return; }
    toast(d.active ? `${d.name} ne peut plus entrer de courses` : `${d.name} est réactivé`);
    reload();
  }

  const all = summarize(week);

  return (
    <>
      <div className="total">
        <div><div className="l">Tous les chauffeurs · cette semaine</div><div className="v">{money(all.brut)}</div></div>
        <div className="l right">Net<br /><b className="num ink">{money(all.net)}</b></div>
      </div>

      {drivers.length ? (
        <div className="list">
          {drivers.map((d) => {
            const s = summarize(week.filter((c) => c.driver_id === d.id));
            return (
              <div className="item" key={d.id}>
                <div className="grow">
                  <b>{d.name}</b>{" "}
                  {!d.active ? <span className="chip">Désactivé</span> : d.on_duty ? <span className="chip ok">En service</span> : <span className="chip">Hors service</span>}
                  <div className="small muted num">@{d.username} · {s.n} courses · brut {money(s.brut)} · net {money(s.net)}</div>
                </div>
                <button className="btn sm" onClick={() => onSee(d.id)}>Voir</button>
                <button className="btn sm ghost" onClick={() => toggle(d)}>{d.active ? "Désactiver" : "Activer"}</button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="empty">Aucun chauffeur. Créez le premier compte ci-dessous.</div>
      )}

      <h3>Ajouter un chauffeur</h3>
      <form className="stack" onSubmit={create}>
        <label className="field"><span>Nom</span>
          <input id="new-name" required placeholder="Prénom et initiale" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>
        <label className="field"><span>Nom d'utilisateur (pour se connecter)</span>
          <input id="new-user" required autoCapitalize="none" placeholder="ex. : samir" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        </label>
        <label className="field"><span>Code (6 chiffres ou plus)</span>
          <input id="new-pin" required inputMode="numeric" pattern="\d{6,10}" value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? "Création…" : "Créer le compte"}</button>
        <p className="small muted">Donnez au chauffeur le lien de l'application, son nom d'utilisateur et son code. Il se connecte une seule fois.</p>
      </form>
    </>
  );
}

function Sommaires({ drivers, selected, setSelected }) {
  const [list, setList] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const driverId = selected === "all" ? null : selected;
  const name = driverId ? drivers.find((d) => d.id === driverId)?.name ?? "Chauffeur" : "Tous les chauffeurs";
  const nameOf = (id) => drivers.find((d) => d.id === id)?.name ?? "?";

  async function remove(id) {
    if (confirm !== id) { setConfirm(id); return; }
    setConfirm(null);
    const { error } = await supabase.from("courses").delete().eq("id", id);
    if (error) { toast(niceError(error)); return; }
    toast("Course supprimée");
    setReloadKey((k) => k + 1);
  }

  return (
    <>
      <label className="field"><span>Chauffeur</span>
        <select id="pick-driver" value={selected} onChange={(e) => setSelected(e.target.value)}>
          <option value="all">Tous les chauffeurs</option>
          {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <Summary driverId={driverId} name={name} drivers={driverId ? null : drivers} onCourses={setList} reloadKey={reloadKey} />

      <h3>Courses de la semaine <span className="muted small">· supprimer une erreur</span></h3>
      {list.length ? (
        <div className="list">
          {list.slice(0, 100).map((c) => (
            <div className="item" key={c.id}>
              <span className="small muted num w-day">{dayTime(c.created_at)}</span>
              <span className="grow">
                {!driverId && <span className="small">{nameOf(c.driver_id)} </span>}
                <span className={"chip" + (TYPE[c.pay_type]?.cut ? " cut" : "")}>{TYPE[c.pay_type]?.label}</span>
              </span>
              <b className="num">{money(c.amount)}</b>
              <button className="btn sm ghost danger" onClick={() => remove(c.id)}>{confirm === c.id ? "Confirmer" : "Suppr."}</button>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty">Aucune course.</div>
      )}
      {list.length > 100 && <p className="small muted">Les 100 plus récentes sont affichées.</p>}
    </>
  );
}
