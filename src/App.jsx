import { useEffect, useState } from "react";
import { supabase, isConfigured } from "./lib/supabase.js";
import Login from "./screens/Login.jsx";
import DriverApp from "./screens/DriverApp.jsx";
import ManagerApp from "./screens/ManagerApp.jsx";

export default function App() {
  const [session, setSession] = useState(undefined); // undefined = chargement
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isConfigured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) { setProfile(null); return; }
    setError("");
    supabase.from("profiles").select("*").eq("id", session.user.id).single()
      .then(({ data, error }) => {
        if (error || !data) setError("Votre compte n'a pas de profil. Demandez au gestionnaire de le vérifier.");
        else setProfile(data);
      });
  }, [session]);

  if (!isConfigured) {
    return (
      <Center>
        <h1>Configuration manquante</h1>
        <p className="muted">Créez le fichier <code>.env</code> avec l'adresse et la clé Supabase. Les étapes sont dans LISEZMOI.md.</p>
      </Center>
    );
  }
  if (session === undefined) return <Center><p className="muted">Chargement…</p></Center>;
  if (!session) return <Login />;
  if (error) return <Center><p>{error}</p><button className="btn" onClick={() => supabase.auth.signOut()}>Se déconnecter</button></Center>;
  if (!profile) return <Center><p className="muted">Chargement…</p></Center>;
  if (!profile.active) {
    return (
      <Center>
        <h1>Compte désactivé</h1>
        <p className="muted">Votre compte a été désactivé par le gestionnaire.</p>
        <button className="btn" onClick={() => supabase.auth.signOut()}>Se déconnecter</button>
      </Center>
    );
  }
  return profile.role === "manager"
    ? <ManagerApp profile={profile} />
    : <DriverApp profile={profile} setProfile={setProfile} />;
}

export function Center({ children }) {
  return <div className="center">{children}</div>;
}
