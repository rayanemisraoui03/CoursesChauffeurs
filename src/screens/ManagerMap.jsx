// Onglet « Carte » du gestionnaire : voitures en service en direct, cartes des zones, import KML
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase.js";
import { niceError } from "../lib/data.js";
import { readKmlFile, zoneAt } from "../lib/geo.js";
import { fetchZones, loyalOf, mineOf } from "../lib/zones.js";
import MapView from "./MapView.jsx";
import { toast } from "./Shell.jsx";

const LOST_AFTER_MS = 3 * 60 * 1000;
const hm = (d) => new Date(d).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" });
const ago = (d) => {
  const m = Math.round((Date.now() - new Date(d)) / 60000);
  return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : `depuis ${hm(d)}`;
};

export default function ManagerMap({ drivers: baseDrivers }) {
  const [view, setView] = useState("live");
  const [onDuty, setOnDuty] = useState({});
  const drivers = baseDrivers.map((d) => (d.id in onDuty ? { ...d, on_duty: onDuty[d.id] } : d));
  const [zones, setZones] = useState([]);
  const [locs, setLocs] = useState([]);
  const [since, setSince] = useState({});
  const [which, setWhich] = useState("loyal");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadZones = useCallback(() => fetchZones().then(setZones).catch((e) => toast(niceError(e))), []);
  useEffect(() => { loadZones(); }, [loadZones]);

  // Positions : mises à jour toutes les 10 secondes
  useEffect(() => {
    if (view !== "live") return;
    let stop = false;
    async function tick() {
      const [{ data: l }, { data: log }, { data: duty }] = await Promise.all([
        supabase.from("driver_locations").select("*"),
        supabase.from("duty_log").select("driver_id, on_duty, at").order("at", { ascending: false }).limit(300),
        supabase.from("profiles").select("id, on_duty").eq("role", "driver"),
      ]);
      if (stop) return;
      setLocs(l || []);
      setOnDuty(Object.fromEntries((duty || []).map((p) => [p.id, p.on_duty])));
      const s = {};
      for (const e of log || []) if (!(e.driver_id in s)) s[e.driver_id] = e;
      setSince(s);
    }
    tick();
    const t = setInterval(tick, 10000);
    return () => { stop = true; clearInterval(t); };
  }, [view]);

  const loyal = useMemo(() => loyalOf(zones), [zones]);
  const active = drivers.filter((d) => d.active);
  const cars = locs
    .map((l) => ({ ...l, d: drivers.find((d) => d.id === l.driver_id) }))
    .filter((c) => c.d?.on_duty)
    .map((c) => ({ id: c.driver_id, name: c.d.name, lng: c.lng, lat: c.lat, at: c.updated_at, lost: Date.now() - new Date(c.updated_at) > LOST_AFTER_MS }));

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try { setPreview(await readKmlFile(file)); }
    catch (err) { toast(err.message); }
  }

  async function importLoyal() {
    setBusy(true);
    const { data, error } = await supabase.rpc("replace_loyal_zones", { p_zones: preview });
    setBusy(false);
    if (error) { toast(niceError(error)); return; }
    toast(`Carte Loyal mise à jour : ${data} zones`);
    setPreview(null);
    loadZones();
  }

  const shownZones = preview || (which === "loyal" ? loyal : mineOf(zones, which));

  return (
    <>
      <div className="seg" role="group" aria-label="Affichage">
        <button aria-pressed={view === "live"} onClick={() => setView("live")}>Voitures en direct</button>
        <button aria-pressed={view === "zones"} onClick={() => setView("zones")}>Cartes des zones</button>
      </div>

      {view === "live" ? (
        <>
          <div className="mapwrap">
            <MapView zones={loyal} cars={cars} fitKey={zones.length ? "live" : undefined} />
            <div className="here"><span className="dot live"></span> En direct · {cars.filter((c) => !c.lost).length} en service</div>
          </div>
          <div className="list">
            {active.map((d) => {
              const car = cars.find((c) => c.id === d.id);
              const z = car ? zoneAt([car.lng, car.lat], loyal) : null;
              const s = since[d.id];
              return (
                <div className="item" key={d.id}>
                  <div className="grow">
                    <b>{d.name}</b>
                    <div className="small muted">
                      {!d.on_duty ? `Hors service${s && !s.on_duty ? " depuis " + hm(s.at) : ""}`
                        : !car ? "Position pas encore reçue (application fermée ?)"
                        : car.lost ? `Position perdue ${ago(car.at)}`
                        : `${z ? "Dans " + z.name : "Hors des zones Loyal"} · ${ago(car.at)}`}
                      {d.on_duty && s?.on_duty ? ` · en service depuis ${hm(s.at)}` : ""}
                    </div>
                  </div>
                  <span className={"chip" + (d.on_duty ? (car && !car.lost ? " ok" : " cut") : "")}>
                    {d.on_duty ? (car && !car.lost ? "En service" : "Position perdue") : "Hors service"}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="small muted">Seuls les chauffeurs en service apparaissent. La position est envoyée pendant que l'application est ouverte sur leur téléphone. Mise à jour toutes les 10 secondes.</p>
        </>
      ) : (
        <>
          {!preview && (
            <label className="field"><span>Carte affichée</span>
              <select id="map-which" value={which} onChange={(e) => setWhich(e.target.value)}>
                <option value="loyal">Carte Loyal (par défaut pour tous) · {loyal.length} zones</option>
                {drivers.map((d) => <option key={d.id} value={d.id}>Carte de {d.name} · {mineOf(zones, d.id).length} zones</option>)}
              </select>
            </label>
          )}
          {preview && <div className="editing"><span>Aperçu du fichier : {preview.length} zones</span></div>}
          <div className="mapwrap">
            <MapView zones={shownZones} refZones={!preview && which !== "loyal" ? loyal : []} fitKey={(preview ? "p" : which) + shownZones.length} />
          </div>
          {shownZones.length ? (
            <div className="zlist">
              {shownZones.map((z, i) => <span className="z" key={z.id ?? i}><span className="dot" style={{ background: z.color }}></span>{z.name}</span>)}
            </div>
          ) : <div className="empty">{which === "loyal" ? "La carte Loyal est vide. Importez votre fichier KML ci-dessous." : "Ce chauffeur n'a pas encore dessiné de zone."}</div>}

          {preview ? (
            <div className="row">
              <button className="btn primary grow" disabled={busy} onClick={importLoyal}>{busy ? "Import…" : `Remplacer la carte Loyal (${preview.length} zones)`}</button>
              <button className="btn ghost" onClick={() => setPreview(null)}>Annuler</button>
            </div>
          ) : which === "loyal" ? (
            <>
              <label className="btn amber filebtn">
                Importer la carte Loyal (fichier KML de My Maps)
                <input type="file" accept=".kml,.kmz,application/vnd.google-earth.kml+xml" onChange={onFile} />
              </label>
              <p className="small muted">Dans My Maps : menu ⋮ → Exporter au format KML/KMZ → choisissez « Toute la carte », DÉCOCHEZ « Garder les données à jour avec un lien réseau KML », COCHEZ « Exporter au format .KML » → Télécharger. Tous les chauffeurs reçoivent la nouvelle carte.</p>
            </>
          ) : (
            <p className="small muted">Carte personnelle du chauffeur. Vous pouvez la consulter ; lui seul peut la modifier. Les pointillés montrent la carte Loyal.</p>
          )}
        </>
      )}
    </>
  );
}
