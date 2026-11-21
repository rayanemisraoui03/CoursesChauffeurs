import { useEffect, useState } from "react";
import { PAY_TYPES, ruleFor, ruleText } from "../lib/config.js";
import { money, summarize, weekLabel, weekName, weekRange } from "../lib/week.js";
import { fetchCourses, niceError } from "../lib/data.js";
import { toast } from "./Shell.jsx";
import CourseList from "./CourseList.jsx";

// Sommaire brut / net d'une semaine.
// driverId = un chauffeur, ou null pour tous (gestionnaire).
// drivers = liste des chauffeurs (gestionnaire seulement, pour le tableau par chauffeur)
export default function Summary({ driverId, name, drivers, onCourses, reloadKey, showList, nameOf }) {
  const [offset, setOffset] = useState(0);
  const [view, setView] = useState("brut");
  const [courses, setCourses] = useState(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    setCourses(null);
    const { start, end } = weekRange(offset);
    fetchCourses({ driverId, start, end })
      .then((list) => { if (live) { setCourses(list); onCourses?.(list, offset); } })
      .catch((e) => { if (live) { setCourses([]); toast(niceError(e)); } });
    return () => { live = false; };
  }, [driverId, offset, reloadKey, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const sum = summarize(courses || []);
  const perDriver = !driverId && drivers
    ? drivers.map((d) => ({ name: d.name, sum: summarize((courses || []).filter((c) => c.driver_id === d.id)) }))
    : null;
  const rows = PAY_TYPES.filter((t) => sum.by[t.id].n > 0);

  return (
    <>
      <div className="weekbar">
        <button className="btn sm" onClick={() => setOffset(offset + 1)} aria-label="Semaine précédente">‹</button>
        <div className="grow center-text">
          <b>{weekName(offset)}</b>
          <div className="small muted">{weekLabel(offset)}{offset === 0 ? " · en cours" : " · fermée"}</div>
        </div>
        <button className="btn sm" onClick={() => setOffset(Math.max(0, offset - 1))} disabled={offset === 0} aria-label="Semaine suivante">›</button>
      </div>

      <div className="seg" role="group" aria-label="Type de sommaire">
        <button aria-pressed={view === "brut"} onClick={() => setView("brut")}>Total brut</button>
        <button aria-pressed={view === "net"} onClick={() => setView("net")}>Total net</button>
      </div>

      <div className="total">
        <div>
          <div className="l">{view === "brut" ? "Total brut" : "Total net"}</div>
          <div className="v">{courses ? money(view === "brut" ? sum.brut : sum.net) : "…"}</div>
        </div>
        <div className="l right">{sum.n} courses{view === "net" && <><br />Déductions : −{money(sum.ded)}{sum.fee > 0 && <><br />dont frais : −{money(sum.fee)}</>}</>}</div>
      </div>

      {courses === null ? (
        <div className="empty">Chargement…</div>
      ) : !rows.length ? (
        <div className="empty">Aucune course cette semaine.</div>
      ) : (
        <div className="tablebox">
          {view === "brut" ? (
            <table>
              <thead><tr><th>Type</th><th>Courses</th><th>Total</th></tr></thead>
              <tbody>
                {rows.map((t) => <tr key={t.id}><td>{t.full}</td><td>{sum.by[t.id].n}</td><td>{money(sum.by[t.id].brut)}</td></tr>)}
                <tr className="foot"><td>Total brut</td><td>{sum.n}</td><td>{money(sum.brut)}</td></tr>
              </tbody>
            </table>
          ) : (
            <table>
              <thead><tr><th>Type</th><th>Brut</th><th>Déductions</th><th>Net</th></tr></thead>
              <tbody>
                {rows.map((t) => {
                  const r = sum.by[t.id];
                  return <tr key={t.id}><td>{t.full}</td><td>{money(r.brut)}</td><td className={r.ded ? "cut" : ""}>{r.ded ? "−" + money(r.ded) : "—"}</td><td>{money(r.net)}</td></tr>;
                })}
                <tr className="foot"><td>Total</td><td>{money(sum.brut)}</td><td className="cut">−{money(sum.ded)}</td><td>{money(sum.net)}</td></tr>
              </tbody>
            </table>
          )}
        </div>
      )}
      {view === "net" && (
        <p className="small muted">{ruleText(ruleFor(weekRange(offset).start))}{sum.fee > 0 ? ` Pourcentages : −${money(sum.pct)} · frais par course : −${money(sum.fee)}.` : ""}</p>
      )}

      {perDriver && courses && (
        <>
          <h3>Par chauffeur</h3>
          <div className="tablebox">
            <table>
              <thead><tr><th>Chauffeur</th><th>Brut</th><th>Déductions</th><th>Net</th></tr></thead>
              <tbody>
                {perDriver.map((d) => (
                  <tr key={d.name}><td>{d.name}</td><td>{money(d.sum.brut)}</td><td className="cut">−{money(d.sum.cut)}</td><td>{money(d.sum.net)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <button className="btn amber" disabled={!courses}
        onClick={() => import("../lib/pdf.js")
          .then((m) => m.exportSummaryPdf({ name, offset, sum, perDriver }))
          .catch((e) => toast(niceError(e)))}>
        Exporter le sommaire en PDF
      </button>

      {showList && courses && (
        <>
          <h3>Toutes les courses de la semaine</h3>
          <CourseList courses={courses} nameOf={nameOf} onChanged={() => setTick((t) => t + 1)} />
        </>
      )}
    </>
  );
}
