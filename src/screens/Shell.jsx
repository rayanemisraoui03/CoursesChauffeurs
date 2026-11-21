// Cadre commun : en-tête, contenu, onglets en bas, message bref (toast)
import { useEffect, useState } from "react";

const ICONS = {
  plus: <path d="M12 5v14M5 12h14" />,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  team: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .7 3.2 2.5 3.6 5.2" /></>,
};

export default function Shell({ who, title, right, tabs, tab, setTab, children }) {
  return (
    <div className="app">
      <header className="apphead">
        <div className="grow">
          <div className="who">{who}</div>
          <h2>{title}</h2>
        </div>
        {right}
      </header>
      <main className="screen">{children}</main>
      <nav className="tabs" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
        {tabs.map(([id, label, icon]) => (
          <button key={id} aria-current={id === tab} onClick={() => setTab(id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[icon]}</svg>
            {label}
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
    pushToast = (m) => { setMsg(m); clearTimeout(t); t = setTimeout(() => setMsg(""), 2400); };
    return () => clearTimeout(t);
  }, []);
  return <div className={"toast" + (msg ? " show" : "")} role="status" aria-live="polite">{msg}</div>;
}
