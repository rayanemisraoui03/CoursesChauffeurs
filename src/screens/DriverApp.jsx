import { useState } from "react";
import { supabase } from "../lib/supabase.js";
import Shell, { Toast, toast } from "./Shell.jsx";
import CourseScreen from "./CourseScreen.jsx";
import Summary from "./Summary.jsx";
import { niceError } from "../lib/data.js";

const TABS = [["course", "Course", "plus"], ["semaine", "Semaine", "chart"]];
const TITLES = { course: "Nouvelle course", semaine: "Mon sommaire" };

export default function DriverApp({ profile, setProfile }) {
  const [tab, setTab] = useState("course");

  async function toggleDuty() {
    const next = !profile.on_duty;
    setProfile({ ...profile, on_duty: next });
    const { error } = await supabase.rpc("set_duty", { p_on: next });
    if (error) {
      setProfile({ ...profile });
      toast(niceError(error));
    } else {
      toast(next ? "En service" : "Hors service");
    }
  }

  const duty = (
    <button className={"duty" + (profile.on_duty ? " on" : "")} role="switch" aria-checked={profile.on_duty} onClick={toggleDuty}>
      <span className="led" aria-hidden="true"></span>
      {profile.on_duty ? "En service" : "Hors service"}
    </button>
  );

  return (
    <>
      <Shell who={profile.name} title={TITLES[tab]} right={duty} tabs={TABS} tab={tab} setTab={setTab}>
        {tab === "course" && (
          <CourseScreen profile={profile} onSaved={() => !profile.on_duty && setProfile({ ...profile, on_duty: true })} />
        )}
        {tab === "semaine" && (
          <>
            <Summary driverId={profile.id} name={profile.name} />
            <button className="btn ghost small-link" onClick={() => supabase.auth.signOut()}>Se déconnecter de ce téléphone</button>
          </>
        )}
      </Shell>
      <Toast />
    </>
  );
}
