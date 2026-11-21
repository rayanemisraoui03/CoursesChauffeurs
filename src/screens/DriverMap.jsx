// Onglet « Carte » du chauffeur : carte Loyal ou sa carte, chemin le plus court, guidage
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../lib/supabase.js";
import { niceError } from "../lib/data.js";
import { entryPoint, inZone, km, meters, minutes, zoneAt } from "../lib/geo.js";
import { ZONE_COLORS, fetchRoute, fetchZones, loyalOf, mineOf, openGoogleMaps } from "../lib/zones.js";
import MapView from "./MapView.jsx";
import { toast } from "./Shell.jsx";

function speak(text) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "fr-CA";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch { /* pas de voix sur ce téléphone */ }
}

export default function DriverMap({ profile, gps }) {
  const [zones, setZones] = useState(null);
  const [mode, setMode] = useState("loyal");
  const [sel, setSel] = useState(null);
  const [route, setRoute] = useState(null);
  const [busy, setBusy] = useState(false);
  const [routeErr, setRouteErr] = useState("");
  const [nav, setNav] = useState(false);
  const [voice, setVoice] = useState(true);
  const [draw, setDraw] = useState(false);
  const [pts, setPts] = useState([]);
  const [newName, setNewName] = useState("");
  const [confirm, setConfirm] = useState(false);
  const lastStep = useRef(-1);

  const load = useCallback(() => fetchZones().then(setZones).catch((e) => { toast(niceError(e)); setZones([]); }), []);
  useEffect(() => { load(); }, [load]);

  const loyal = useMemo(() => loyalOf(zones || []), [zones]);
  const mine = useMemo(() => mineOf(zones || [], profile.id), [zones, profile.id]);
  const shown = mode === "loyal" ? loyal : mine;
  const zone = (zones || []).find((z) => z.id === sel) || null;
  const me = gps.pos;
  const here = me ? zoneAt(me, shown) : null;

  function pick(id) {
    setSel(id === sel ? null : id);
    setRoute(null); setNav(false); setConfirm(false); setRouteErr("");
  }

  function switchMode(m) {
    setMode(m); setSel(null); setRoute(null); setNav(false); setDraw(false); setPts([]);
  }

  async function go() {
    setRouteErr("");
    if (!me) { setRouteErr(gps.error || "Position introuvable. Autorisez la localisation pour cette application (Réglages de l'iPhone → Confidentialité → Service de localisation)."); return; }
    if (inZone(me, zone)) { setRouteErr("Vous êtes déjà dans cette zone."); return; }
    setBusy(true);
    try {
      const r = await fetchRoute(me, entryPoint(me, zone));
      setRoute(r);
      lastStep.current = -1;
    } catch (e) { setRouteErr(e.message); }
    setBusy(false);
  }

  // Ouvrir le trajet dans l'application Google Maps du téléphone
  function goGoogle() {
    setRouteErr("");
    if (me && inZone(me, zone)) { setRouteErr("Vous êtes déjà dans cette zone."); return; }
    let target;
    if (me) target = entryPoint(me, zone);
    else if (zone.geom.type === "Point") target = zone.geom.coordinates;
    else {
      const ring = zone.geom.type === "Polygon" ? zone.geom.coordinates[0] : zone.geom.coordinates[0][0];
      target = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
    }
    openGoogleMaps(target);
  }

  // Étape en cours du guidage : la plus proche de la position actuelle
  const stepIdx = useMemo(() => {
    if (!route || !me) return 0;
    let best = 0, bd = Infinity;
    route.line.forEach((p, i) => { const d = meters(p, me); if (d < bd) { bd = d; best = i; } });
    const s = route.steps.findIndex((st) => st.end > best);
    return s < 0 ? route.steps.length - 1 : s;
  }, [route, me]);
  const arrived = nav && zone && me && inZone(me, zone);

  useEffect(() => {
    if (!nav || !route) return;
    if (arrived) { if (voice) speak(`Vous êtes arrivé dans ${zone.name}.`); setNav(false); toast(`Arrivé : ${zone.name}`); return; }
    if (stepIdx !== lastStep.current) {
      lastStep.current = stepIdx;
      if (voice && route.steps[stepIdx]) speak(route.steps[stepIdx].text);
    }
  }, [nav, stepIdx, arrived]); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveZone(e) {
    e.preventDefault();
    if (pts.length < 3) { toast("Placez au moins 3 coins."); return; }
    const name = newName.trim();
    const { error } = await supabase.from("zones").insert({
      owner: profile.id, name, color: ZONE_COLORS[mine.length % ZONE_COLORS.length],
      geom: { type: "Polygon", coordinates: [[...pts, pts[0]]] },
    });
    if (error) { toast(niceError(error)); return; }
    toast(`Zone « ${name} » ajoutée à votre carte`);
    setDraw(false); setPts([]); setNewName("");
    load();
  }

  async function removeZone() {
    if (!confirm) { setConfirm(true); return; }
    const { error } = await supabase.from("zones").delete().eq("id", zone.id);
    if (error) { toast(niceError(error)); return; }
    toast("Zone supprimée");
    setSel(null); setConfirm(false);
    load();
  }

  const step = route?.steps?.[stepIdx];

  return (
    <>
      <div className="seg" role="group" aria-label="Carte affichée">
        <button aria-pressed={mode === "loyal"} onClick={() => switchMode("loyal")}>Carte Loyal</button>
        <button aria-pressed={mode === "mine"} onClick={() => switchMode("mine")}>Ma carte</button>
      </div>

      {nav && step && (
        <div className="navbar" role="status">
          <div className="big">{step.text}</div>
          <div className="small">{km(step.distance)} · arrivée dans {minutes(route.duration)}</div>
        </div>
      )}

      <div className="mapwrap">
        <MapView zones={shown} refZones={mode === "mine" ? loyal : []} me={me} route={route?.line}
          selected={sel} onZone={draw ? null : pick} drawPts={draw ? pts : null}
          onMapClick={draw ? (p) => setPts((a) => [...a, p]) : null}
          fitKey={zones ? mode : undefined} follow={nav} height={nav ? 420 : 340} />
        <div className="here">{me ? (here ? `Vous êtes dans : ${here.name}` : mode === "loyal" ? "Hors des zones Loyal" : "Hors de vos zones") : (gps.error || "Recherche de votre position…")}</div>
      </div>

      {zones === null && <div className="empty">Chargement des zones…</div>}

      {draw ? (
        <form className="zpanel" onSubmit={saveZone}>
          <b>Dessiner une zone</b>
          <div className="small muted">Touchez la carte pour placer les coins de la zone (au moins 3). Coins placés : {pts.length}</div>
          <div className="row">
            <button type="button" className="btn sm" disabled={!pts.length} onClick={() => setPts((a) => a.slice(0, -1))}>Retirer le dernier coin</button>
            <button type="button" className="btn sm ghost" onClick={() => { setDraw(false); setPts([]); }}>Annuler</button>
          </div>
          <div className="row">
            <input id="zone-name" className="grow" required maxLength={80} placeholder="Nom de la zone" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <button className="btn" disabled={pts.length < 3}>Enregistrer</button>
          </div>
        </form>
      ) : zone ? (
        <div className="zpanel">
          <div className="row"><span className="dot" style={{ background: zone.color }}></span><b className="grow">{zone.name}</b>
            <button className="btn sm ghost" onClick={() => pick(zone.id)}>Fermer</button></div>
          {me && inZone(me, zone) ? (
            <div className="small muted">Vous êtes déjà dans cette zone.</div>
          ) : route ? (
            <>
              <div><b>{km(route.distance)}</b> · environ <b>{minutes(route.duration)}</b> <span className="small muted">(sans le trafic en direct)</span></div>
              <div className="row">
                {nav ? (
                  <button className="btn" onClick={() => { setNav(false); window.speechSynthesis?.cancel(); }}>Arrêter le guidage</button>
                ) : (
                  <button className="btn primary grow" onClick={() => { setNav(true); lastStep.current = -1; }}>Démarrer le guidage</button>
                )}
                <button className="btn sm ghost" aria-pressed={voice} onClick={() => setVoice(!voice)}>{voice ? "🔊 Voix" : "🔇 Muet"}</button>
                <button className="btn sm ghost" onClick={go} disabled={busy}>Recalculer</button>
              </div>
              {!nav && (
                <ol className="steps">
                  {route.steps.map((s, i) => <li key={i}>{s.text} <span className="muted small">· {km(s.distance)}</span></li>)}
                </ol>
              )}
            </>
          ) : (
            <>
              <button className="btn primary" onClick={goGoogle}>Y aller avec Google Maps</button>
              <button className="btn sm ghost" disabled={busy} onClick={go}>{busy ? "Calcul du chemin…" : "Voir le trajet dans l'application"}</button>
            </>
          )}
          {routeErr && <p className="error small">{routeErr}</p>}
          {mode === "mine" && !nav && (
            <button className="btn sm ghost danger" onClick={removeZone}>{confirm ? "Confirmer la suppression" : "Supprimer cette zone"}</button>
          )}
        </div>
      ) : null}

      {!draw && !nav && (
        shown.length ? (
          <div className="zlist">
            {shown.map((z) => (
              <button key={z.id} aria-pressed={sel === z.id} onClick={() => pick(z.id)}>
                <span className="dot" style={{ background: z.color }}></span>{z.name}
              </button>
            ))}
          </div>
        ) : zones && (
          <div className="empty">{mode === "loyal" ? "La carte Loyal n'est pas encore importée par le gestionnaire." : "Votre carte est vide. Dessinez votre première zone."}</div>
        )
      )}
      {mode === "mine" && !draw && !nav && (
        <button className="btn amber" onClick={() => { setDraw(true); setSel(null); setRoute(null); setPts([]); }}>Dessiner une nouvelle zone</button>
      )}
      {!zone && !draw && shown.length > 0 && (
        <p className="small muted">Touchez une zone sur la carte ou dans la liste, puis « Y aller ». {mode === "mine" ? "Le gestionnaire peut voir votre carte." : ""}</p>
      )}
    </>
  );
}
