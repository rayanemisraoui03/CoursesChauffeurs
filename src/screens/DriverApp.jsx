import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";
import Shell, { Toast, toast, useHashTab } from "./Shell.jsx";
import CourseScreen from "./CourseScreen.jsx";
import Summary from "./Summary.jsx";
import NotesScreen from "./NotesScreen.jsx";
import MessagesScreen, { countUnread } from "./MessagesScreen.jsx";
import SettingsScreen from "./SettingsScreen.jsx";
import { niceError } from "../lib/data.js";

const TABS = [
  ["course", "Course", "plus"],
  ["semaine", "Semaine", "chart"],
  ["notes", "Notes", "note"],
  ["messages", "Messages", "msg"],
  ["reglages", "Réglages", "gear"],
];
const TITLES = { course: "Nouvelle course", semaine: "Mon sommaire", notes: "Mes notes", messages: "Messages", reglages: "Réglages" };

export default function DriverApp({ profile, setProfile }) {
  const [tab, setTab] = useHashTab(TABS, "course");
  const [unread, setUnread] = useState(0);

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
    else toast(next ? "En service" : "Hors service");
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
        {tab === "course" && (
          <CourseScreen profile={profile} onSaved={() => !profile.on_duty && setProfile({ ...profile, on_duty: true })} />
        )}
        {tab === "semaine" && <Summary driverId={profile.id} name={profile.name} />}
        {tab === "notes" && <NotesScreen profile={profile} />}
        {tab === "messages" && <MessagesScreen profile={profile} onRead={() => setUnread(0)} />}
        {tab === "reglages" && <SettingsScreen profile={profile} setProfile={setProfile} />}
      </Shell>
      <Toast />
    </>
  );
}
