import { useState } from "react";
import { supabase } from "../lib/supabase.js";
import { usernameToEmail } from "../lib/config.js";
import InstallHint from "./InstallHint.jsx";

export default function Login() {
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password: pin });
    setBusy(false);
    if (error) {
      setError(/invalid/i.test(error.message)
        ? "Nom d'utilisateur ou code incorrect."
        : "Connexion impossible. Vérifiez Internet et réessayez.");
    }
  }

  return (
    <div className="center">
      <InstallHint />
      <div className="logo" aria-hidden="true"></div>
      <h1>Courses Chauffeurs</h1>
      <p className="muted">Connectez-vous une seule fois. Vous resterez connecté sur ce téléphone.</p>
      <form className="stack login" onSubmit={submit}>
        <label className="field">
          <span>Nom d'utilisateur</span>
          <input id="login-user" autoCapitalize="none" autoCorrect="off" autoComplete="username"
            value={username} onChange={(e) => setUsername(e.target.value)} required />
        </label>
        <label className="field">
          <span>Code</span>
          <input id="login-pin" type="password" inputMode="numeric" autoComplete="current-password"
            value={pin} onChange={(e) => setPin(e.target.value)} required />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? "Connexion…" : "Se connecter"}</button>
      </form>
    </div>
  );
}
