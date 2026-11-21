// Cadre commun : en-tête, contenu, onglets en bas, message bref (toast)
import { useEffect, useState } from "react";
import InstallHint from "./InstallHint.jsx";

const ICONS = {
  plus: <path d="M12 5v14M5 12h14" />,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  team: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .7 3.2 2.5 3.6 5.2" /></>,
  note: <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l2.5 2.5" /></>,
  msg: <path d="M4 5h16v11H8l-4 4z" />,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" /></>,
  send: <path d="M3 11l18-8-8 18-2-8z" />,
  map: <><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z" /><path d="M9 4v14M15 6v14" /></>,
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
};

// Onglet ouvert depuis l'adresse (#notes, #messages…) : utilisé par les notifications
export function useHashTab(tabs, fallback) {
  const read = () => {
    const h = window.location.hash.slice(1);
    return tabs.some(([id]) => id === h) ? h : fallback;
  };
  const [tab, setTabState] = useState(read);
  useEffect(() => {
    const on = () => setTabState(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const setTab = (id) => {
    setTabState(id);
    history.replaceState(null, "", id === fallback ? window.location.pathname : "#" + id);
  };
  return [tab, setTab];
}

export default function Shell({ who, title, right, tabs, tab, setTab, badges = {}, children }) {
  return (
    <div className="app">
      <header className="apphead">
        <div className="grow">
          <div className="who">{who}</div>
          <h2>{title}</h2>
        </div>
        {right}
      </header>
      <main className="screen"><InstallHint />{children}</main>
      <nav className="tabs" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
        {tabs.map(([id, label, icon]) => (
          <button key={id} aria-current={id === tab} onClick={() => setTab(id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[icon]}</svg>
            {label}
            {badges[id] > 0 && <span className="badge">{badges[id]}</span>}
          </button>
        ))}
      </nav>
    </div>
  );
}

let pushToast = () => {};
export const toast = (m) => pushToast(m);

export function Toast() {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let t;
    pushToast = (m) => { setMsg(m); clearTimeout(t); t = setTimeout(() => setMsg(""), 2600); };
    return () => clearTimeout(t);
  }, []);
  return <div className={"toast" + (msg ? " show" : "")} role="status" aria-live="polite">{msg}</div>;
}
