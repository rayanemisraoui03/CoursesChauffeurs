import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";
import Shell, { Toast, toast, useHashTab } from "./Shell.jsx";
import CourseScreen from "./CourseScreen.jsx";
import Summary from "./Summary.jsx";
import NotesScreen from "./NotesScreen.jsx";
import MessagesScreen, { countUnread } from "./MessagesScreen.jsx";
import SettingsScreen from "./SettingsScreen.jsx";
import { niceError } from "../lib/data.js";
import { useGps } from "../lib/location.js";

const DriverMap = lazy(() => import("./DriverMap.jsx"));

const TABS = [
  ["course", "Course", "plus"],
  ["semaine", "Semaine", "chart"],
  ["carte", "Carte", "map"],
  ["notes", "Notes", "note"],
  ["messages", "Messages", "msg"],
  ["reglages", "Réglages", "gear"],
];
const TITLES = { course: "Nouvelle course", semaine: "Mon sommaire", carte: "Carte des zones", notes: "Mes notes", messages: "Messages", reglages: "Réglages" };

export default function DriverApp({ profile, setProfile }) {
  const [tab, setTab] = useHashTab(TABS, "course");
  const [unread, setUnread] = useState(0);
  // GPS : actif en service (position partagée) ou sur l'onglet Carte (pour le trajet seulement)
  const gps = useGps(profile.on_duty || tab === "carte", profile.on_duty);

  const refreshUnread = useCallback(() => countUnread(profile.id).then(setUnread).catch(() => {}), [profile.id]);
  useEffect(() => {
    refreshUnread();
    const t = setInterval(refreshUnread, 60000);
    const onVis = () => document.visibilityState === "visible" && refreshUnread();
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [refreshUnread]);

  async function toggleDuty() {
    const next = !profile.on_duty;
    setProfile({ ...profile, on_duty: next });
    const { error } = await supabase.rpc("set_duty", { p_on: next });
    if (error) { setProfile({ ...profile }); toast(niceError(error)); }
    else toast(next ? "En service : votre position est partagée avec le gestionnaire" : "Hors service : votre position n'est plus partagée");
  }

  const duty = (
    <button className={"duty" + (profile.on_duty ? " on" : "")} role="switch" aria-checked={profile.on_duty} onClick={toggleDuty}>
      <span className="led" aria-hidden="true"></span>
      {profile.on_duty ? "En service" : "Hors service"}
    </button>
  );

  return (
    <>
      <Shell who={profile.name} title={TITLES[tab]} right={duty} tabs={TABS} tab={tab} setTab={setTab} badges={{ messages: unread }}>
        {profile.on_duty && gps.error && tab !== "carte" && <div className="editing"><span>{gps.error}</span></div>}
        {tab === "course" && (
          <CourseScreen profile={profile} onSaved={() => !profile.on_duty && setProfile({ ...profile, on_duty: true })} />
        )}
        {tab === "semaine" && <Summary driverId={profile.id} name={profile.name} showList />}
        {tab === "carte" && (
          <Suspense fallback={<div className="empty">Chargement de la carte…</div>}>
            <DriverMap profile={profile} gps={gps} />
          </Suspense>
        )}
        {tab === "notes" && <NotesScreen profile={profile} />}
        {tab === "messages" && <MessagesScreen profile={profile} onRead={() => setUnread(0)} />}
        {tab === "reglages" && <SettingsScreen profile={profile} setProfile={setProfile} />}
      </Shell>
      <Toast />
    </>
  );
}
